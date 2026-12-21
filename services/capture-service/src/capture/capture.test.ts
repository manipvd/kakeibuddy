import { bearerFor } from '@kbuddy/service-kit/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTestApp,
  TEST_ORG_ID,
  TEST_WORKSPACE_ID,
  type TestApp,
} from '../testing/test-app.js';
import { parseCaptureText } from './parser.js';

const user = bearerFor({ id: 'user-1', email: 'user@example.com', name: 'User One' });
const ACCOUNT_ID = '44444444-4444-4444-8444-444444444444';
const CATEGORY_ID = '55555555-5555-4555-8555-555555555555';

const base = `/v1/capture/organizations/${TEST_ORG_ID}/workspaces/${TEST_WORKSPACE_ID}`;

const SMS = 'debited Rs 1,250.00 from A/c XX1234 on 21-12-2026 to BIGBAZaar. Avl bal Rs 5,000.00';

describe('capture parser', () => {
  it('extracts amount, type, date and payee from bank SMS', () => {
    const [draft] = parseCaptureText('sms', SMS);
    expect(draft).toMatchObject({
      amountMinor: 125_000,
      currency: 'INR',
      type: 'expense',
      occurredOn: '2026-12-21',
    });
    expect(draft!.payee).toBeTruthy();
  });

  it('detects income keywords', () => {
    const [draft] = parseCaptureText(
      'sms',
      'Rs 25,000 credited to your account on 05-01-2026. Ref UTR123',
    );
    expect(draft).toMatchObject({ type: 'income', amountMinor: 2_500_000 });
  });

  it('splits blank-line-separated messages into drafts', () => {
    const drafts = parseCaptureText(
      'sms',
      `${SMS}\n\ncredited $40.00 refund from STORE on 2026-12-22`,
    );
    expect(drafts).toHaveLength(2);
    expect(drafts[1]).toMatchObject({ type: 'income', amountMinor: 4_000, currency: 'USD' });
  });

  it('returns no drafts when no amount is present', () => {
    expect(parseCaptureText('sms', 'Your OTP is 123456. Do not share.')).toEqual([]);
  });
});

describe('capture service', () => {
  let t: TestApp;

  const api = (method: 'get' | 'post', path: string) =>
    request(t.http)[method](`${base}${path}`).set('authorization', user);

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  it('requires authentication', async () => {
    await request(t.http).get(`${base}/jobs`).expect(401);
  });

  it('returns 404 for a workspace outside the organization', async () => {
    const other = '33333333-3333-4333-8333-333333333333';
    await request(t.http)
      .get(`/v1/capture/organizations/${TEST_ORG_ID}/workspaces/${other}/jobs`)
      .set('authorization', user)
      .expect(404);
  });

  it('creates a job with parsed drafts', async () => {
    const res = await api('post', '/jobs').send({ kind: 'sms', text: SMS }).expect(201);
    expect(res.body).toMatchObject({
      workspaceId: TEST_WORKSPACE_ID,
      kind: 'sms',
      status: 'pending',
      createdBy: 'user-1',
      transactionIds: [],
      confirmedAt: null,
    });
    expect(res.body.drafts).toHaveLength(1);
    expect(res.body.drafts[0]).toMatchObject({
      amountMinor: 125_000,
      type: 'expense',
      occurredOn: '2026-12-21',
    });
  });

  it('confirms drafts into finance transactions', async () => {
    const jobs = await api('get', '/jobs').expect(200);
    const job = jobs.body.find((j: { status: string }) => j.status === 'pending');
    expect(job).toBeTruthy();

    const res = await api('post', `/jobs/${job.id}/confirm`)
      .send({
        entries: [{ draftIndex: 0, accountId: ACCOUNT_ID, categoryId: CATEGORY_ID }],
      })
      .expect(201);
    expect(res.body.jobId).toBe(job.id);
    expect(res.body.transactionIds).toHaveLength(1);

    // The finance call went through the internal endpoint with capture origin.
    expect(t.createdTransactions).toHaveLength(1);
    expect(t.createdTransactions[0]).toMatchObject({
      accountId: ACCOUNT_ID,
      categoryId: CATEGORY_ID,
      type: 'expense',
      amountMinor: 125_000,
      currency: 'INR',
      occurredOn: '2026-12-21',
      origin: 'capture',
      createdBy: 'user-1',
    });

    // Job is confirmed; a second confirm is rejected.
    const after = await api('get', `/jobs/${job.id}`).expect(200);
    expect(after.body.status).toBe('confirmed');
    expect(after.body.transactionIds).toHaveLength(1);
    await api('post', `/jobs/${job.id}/confirm`)
      .send({ entries: [{ draftIndex: 0, accountId: ACCOUNT_ID }] })
      .expect(400);

    // Event published.
    const done = t.events.ofType('capture.job_completed');
    expect(done).toHaveLength(1);
    expect(done[0]!.payload).toMatchObject({
      organizationId: TEST_ORG_ID,
      workspaceId: TEST_WORKSPACE_ID,
      jobId: job.id,
      kind: 'sms',
    });
  });

  it('rejects confirm entries pointing outside the drafts', async () => {
    const created = await api('post', '/jobs')
      .send({ kind: 'receipt_text', text: 'TOTAL Rs 500.00\nThank you' })
      .expect(201);
    await api('post', `/jobs/${created.body.id}/confirm`)
      .send({ entries: [{ draftIndex: 5, accountId: ACCOUNT_ID }] })
      .expect(400);
  });

  it('creates a job from an uploaded receipt image via OCR', async () => {
    const res = await request(t.http)
      .post(`${base}/jobs/image`)
      .set('authorization', user)
      .attach('image', Buffer.from('fake-png-bytes'), {
        filename: 'receipt.png',
        contentType: 'image/png',
      })
      .expect(201);
    expect(res.body).toMatchObject({
      kind: 'receipt_image',
      status: 'pending',
      workspaceId: TEST_WORKSPACE_ID,
    });
    // The stubbed OCR text ('BIGBAZAAR … Total Rs 450.00 …') parses into drafts.
    expect(res.body.drafts.length).toBeGreaterThan(0);
    expect(res.body.drafts[0].amountMinor).toBe(45_000);
  });

  it('rejects non-image uploads and missing files', async () => {
    await request(t.http)
      .post(`${base}/jobs/image`)
      .set('authorization', user)
      .attach('image', Buffer.from('hello'), {
        filename: 'x.txt',
        contentType: 'text/plain',
      })
      .expect(400);
    await request(t.http).post(`${base}/jobs/image`).set('authorization', user).expect(400);
  });
});
