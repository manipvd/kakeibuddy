import { bearerFor } from '@kbuddy/service-kit/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTestApp,
  TEST_ORG_ID,
  TEST_WORKSPACE_ID,
  type TestApp,
} from '../testing/test-app.js';

const user = bearerFor({ id: 'user-1', email: 'user@example.com', name: 'User One' });

const base = `/v1/finance/organizations/${TEST_ORG_ID}/workspaces/${TEST_WORKSPACE_ID}`;

describe('finance service', () => {
  let t: TestApp;
  let cashId: string;
  let bankId: string;

  const api = (method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string) =>
    request(t.http)[method](`${base}${path}`).set('authorization', user);

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  it('requires authentication', async () => {
    await request(t.http).get(`${base}/accounts`).expect(401);
  });

  it('returns 404 for a workspace outside the organization', async () => {
    const otherWorkspace = '33333333-3333-4333-8333-333333333333';
    await request(t.http)
      .get(`/v1/finance/organizations/${TEST_ORG_ID}/workspaces/${otherWorkspace}/accounts`)
      .set('authorization', user)
      .expect(404);
  });

  it('creates and lists accounts', async () => {
    const cash = await api('post', '/accounts')
      .send({ name: 'Cash', type: 'cash', currency: 'USD', balanceMinor: 10_000 })
      .expect(201);
    cashId = cash.body.id;
    expect(cash.body).toMatchObject({
      name: 'Cash',
      type: 'cash',
      balanceMinor: 10_000,
      currency: 'USD',
      workspaceId: TEST_WORKSPACE_ID,
    });

    const bank = await api('post', '/accounts')
      .send({ name: 'Bank', type: 'checking', institution: 'Test Bank', currency: 'USD' })
      .expect(201);
    bankId = bank.body.id;

    const list = await api('get', '/accounts').expect(200);
    expect(list.body).toHaveLength(2);
  });

  it('seeds system kakeibo categories', async () => {
    const res = await api('get', '/categories').expect(200);
    const groceries = res.body.find((c: { name: string }) => c.name === 'Groceries');
    expect(groceries).toMatchObject({
      type: 'expense',
      kakeiboPillar: 'needs',
      isSystem: true,
      workspaceId: null,
    });
    expect(res.body.some((c: { name: string }) => c.name === 'Salary')).toBe(true);
  });

  it('creates a workspace category with a kakeibo pillar', async () => {
    const res = await api('post', '/categories')
      .send({ name: 'Hobbies', type: 'expense', kakeiboPillar: 'wants', color: '#123456' })
      .expect(201);
    expect(res.body).toMatchObject({
      name: 'Hobbies',
      kakeiboPillar: 'wants',
      workspaceId: TEST_WORKSPACE_ID,
      isSystem: false,
    });
  });

  it('rejects modifying a system category', async () => {
    const categories = await api('get', '/categories').expect(200);
    const groceries = categories.body.find((c: { name: string }) => c.name === 'Groceries');
    const res = await api('patch', `/categories/${groceries.id}`)
      .send({ name: 'Food' })
      .expect(409);
    expect(res.body.error.code).toBe('CATEGORY_SYSTEM');
  });

  it('records an expense and reduces the account balance', async () => {
    const categories = await api('get', '/categories').expect(200);
    const groceries = categories.body.find((c: { name: string }) => c.name === 'Groceries');

    const tx = await api('post', '/transactions')
      .set('x-correlation-id', 'corr-tx-1')
      .send({
        accountId: cashId,
        categoryId: groceries.id,
        type: 'expense',
        amountMinor: 2_500,
        currency: 'USD',
        occurredOn: '2026-12-01',
        payee: 'Corner Store',
      })
      .expect(201);
    expect(tx.body).toMatchObject({
      accountId: cashId,
      categoryId: groceries.id,
      type: 'expense',
      amountMinor: 2_500,
      payee: 'Corner Store',
      createdBy: 'user-1',
    });

    const balances = await api('get', '/balances').expect(200);
    expect(balances.body).toMatchObject({ workspaceId: TEST_WORKSPACE_ID, currency: 'USD' });
    const cashBalance = balances.body.accounts.find(
      (a: { accountId: string }) => a.accountId === cashId,
    );
    expect(cashBalance.balanceMinor).toBe(7_500);

    expect(t.events.ofType('finance.transaction_created')).toHaveLength(1);
  });

  it('records income and increases the balance', async () => {
    const categories = await api('get', '/categories').expect(200);
    const salary = categories.body.find((c: { name: string }) => c.name === 'Salary');
    await api('post', '/transactions')
      .send({
        accountId: bankId,
        categoryId: salary.id,
        type: 'income',
        amountMinor: 100_000,
        occurredOn: '2026-12-05',
      })
      .expect(201);

    const balances = await api('get', '/balances').expect(200);
    const bankBalance = balances.body.accounts.find(
      (a: { accountId: string }) => a.accountId === bankId,
    );
    expect(bankBalance.balanceMinor).toBe(100_000);
    expect(balances.body.netWorthMinor).toBe(107_500);
  });

  it('transfers between accounts atomically', async () => {
    await api('post', '/transactions')
      .send({
        accountId: bankId,
        transferAccountId: cashId,
        type: 'transfer',
        amountMinor: 5_000,
        occurredOn: '2026-12-10',
      })
      .expect(201);

    const balances = await api('get', '/balances').expect(200);
    const byId = new Map(
      balances.body.accounts.map((a: { accountId: string; balanceMinor: number }) => [
        a.accountId,
        a.balanceMinor,
      ]),
    );
    expect(byId.get(bankId)).toBe(95_000);
    expect(byId.get(cashId)).toBe(12_500);
  });

  it('rejects transfers with mismatched or same accounts', async () => {
    const res = await api('post', '/transactions')
      .send({
        accountId: bankId,
        transferAccountId: bankId,
        type: 'transfer',
        amountMinor: 100,
        occurredOn: '2026-12-10',
      })
      .expect(400);
    expect(res.body.error.code).toBe('TRANSFER_ACCOUNT_MISMATCH');
  });

  it('filters transactions by date range', async () => {
    const res = await api('get', '/transactions?from=2026-12-04&to=2026-12-06').expect(200);
    expect(res.body.total).toBe(1);
    expect(res.body.items[0].type).toBe('income');
  });

  it('restores balances when a transaction is deleted', async () => {
    const list = await api('get', '/transactions?type=transfer').expect(200);
    const tx = list.body.items[0];
    await api('delete', `/transactions/${tx.id}`).expect(200);

    const balances = await api('get', '/balances').expect(200);
    const byId = new Map(
      balances.body.accounts.map((a: { accountId: string; balanceMinor: number }) => [
        a.accountId,
        a.balanceMinor,
      ]),
    );
    expect(byId.get(bankId)).toBe(100_000);
    expect(byId.get(cashId)).toBe(7_500);
  });

  it('splits an expense across categories and enforces the sum', async () => {
    const categories = await api('get', '/categories').expect(200);
    const groceries = categories.body.find((c: { name: string }) => c.name === 'Groceries');
    const hobbies = categories.body.find((c: { name: string }) => c.name === 'Hobbies');

    // Split amounts must add up to the transaction total.
    const mismatch = await api('post', '/transactions')
      .send({
        accountId: cashId,
        type: 'expense',
        amountMinor: 10_000,
        occurredOn: '2026-12-15',
        splits: [
          { categoryId: groceries.id, amountMinor: 6_000 },
          { categoryId: hobbies.id, amountMinor: 3_000 },
        ],
      })
      .expect(400);
    expect(mismatch.body.error.code).toBe('VALIDATION_FAILED');

    const tx = await api('post', '/transactions')
      .send({
        accountId: cashId,
        type: 'expense',
        amountMinor: 10_000,
        occurredOn: '2026-12-15',
        payee: 'Market run',
        splits: [
          { categoryId: groceries.id, amountMinor: 6_000 },
          { categoryId: hobbies.id, amountMinor: 4_000 },
        ],
      })
      .expect(201);
    expect(tx.body.splits).toHaveLength(2);
    expect(tx.body.splits.map((s: { amountMinor: number }) => s.amountMinor).sort()).toEqual([
      4_000, 6_000,
    ]);

    // Changing the amount without resubmitting splits is rejected.
    await api('patch', `/transactions/${tx.body.id}`).send({ amountMinor: 12_000 }).expect(400);

    // Resubmitting splits with the new total works; an empty array clears them.
    await api('patch', `/transactions/${tx.body.id}`)
      .send({
        amountMinor: 12_000,
        splits: [
          { categoryId: groceries.id, amountMinor: 8_000 },
          { categoryId: hobbies.id, amountMinor: 4_000 },
        ],
      })
      .expect(200);
    await api('patch', `/transactions/${tx.body.id}`).send({ splits: [] }).expect(200);

    const list = await api('get', `/transactions?accountId=${cashId}`).expect(200);
    const updated = list.body.items.find((i: { id: string }) => i.id === tx.body.id);
    expect(updated.splits).toHaveLength(0);
  });

  it('records a refund that credits the balance and reduces category spend', async () => {
    const categories = await api('get', '/categories').expect(200);
    const groceries = categories.body.find((c: { name: string }) => c.name === 'Groceries');
    const before = await api('get', '/balances').expect(200);
    const cashBefore = before.body.accounts.find(
      (a: { accountId: string }) => a.accountId === cashId,
    ).balanceMinor;

    const tx = await api('post', '/transactions')
      .send({
        accountId: cashId,
        categoryId: groceries.id,
        type: 'refund',
        amountMinor: 1_000,
        occurredOn: '2026-12-05',
      })
      .expect(201);
    expect(tx.body.type).toBe('refund');

    const after = await api('get', '/balances').expect(200);
    const cashAfter = after.body.accounts.find(
      (a: { accountId: string }) => a.accountId === cashId,
    ).balanceMinor;
    expect(cashAfter).toBe(cashBefore + 1_000);

    const spending = await api('get', '/spending?month=2026-12').expect(200);
    const groceriesSpend = spending.body.categories.find(
      (c: { categoryId: string }) => c.categoryId === groceries.id,
    );
    // Groceries: 2_500 expense − 1_000 refund = 1_500 (the split tx ended
    // uncategorized after its splits were cleared, so it lands elsewhere).
    expect(groceriesSpend.spentMinor).toBe(1_500);
  });

  it('requires a goal for savings and keeps it out of spending stats', async () => {
    await api('post', '/transactions')
      .send({
        accountId: cashId,
        type: 'savings',
        amountMinor: 500,
        occurredOn: '2026-12-06',
      })
      .expect(400);

    const goalId = '44444444-4444-4444-8444-444444444444';
    const before = await api('get', '/balances').expect(200);
    const cashBefore = before.body.accounts.find(
      (a: { accountId: string }) => a.accountId === cashId,
    ).balanceMinor;
    const tx = await api('post', '/transactions')
      .send({
        accountId: cashId,
        type: 'savings',
        amountMinor: 500,
        occurredOn: '2026-12-06',
        goalId,
      })
      .expect(201);
    expect(tx.body.goalId).toBe(goalId);

    const balances = await api('get', '/balances').expect(200);
    const cash = balances.body.accounts.find((a: { accountId: string }) => a.accountId === cashId);
    expect(cash.balanceMinor).toBe(cashBefore - 500);

    // Savings moves money but is not spending — groceries + hobbies remain.
    const spending = await api('get', '/spending?month=2026-12').expect(200);
    expect(spending.body.categories).toHaveLength(2);
  });

  it('stores expense items and receipt images; receipts endpoint returns data URLs', async () => {
    const dataUrl = `data:image/png;base64,${'a'.repeat(100)}`;
    const tx = await api('post', '/transactions')
      .send({
        accountId: cashId,
        type: 'expense',
        amountMinor: 1_200,
        occurredOn: '2026-12-07',
        expenseItems: [
          { name: 'Coffee', priceMinor: 400, quantity: 2 },
          { name: 'Muffin', priceMinor: 400, quantity: 1 },
        ],
        receiptImages: [{ fileName: 'receipt.png', mimeType: 'image/png', dataUrl }],
        excludeFromStats: true,
      })
      .expect(201);
    expect(tx.body.expenseItems).toHaveLength(2);
    expect(tx.body.expenseItems[0]).toMatchObject({ name: 'Coffee', quantity: 2 });
    expect(tx.body.receipts).toEqual([
      { fileName: 'receipt.png', mimeType: 'image/png', sizeBytes: dataUrl.length },
    ]);
    expect(tx.body.excludeFromStats).toBe(true);

    const receipts = await api('get', `/transactions/${tx.body.id}/receipts`).expect(200);
    expect(receipts.body[0].dataUrl).toBe(dataUrl);

    // Excluded from stats: spending categories are unchanged (groceries + hobbies).
    const spending = await api('get', '/spending?month=2026-12').expect(200);
    expect(spending.body.categories).toHaveLength(2);
  });

  it('auto-assigns trip spend by date, backfills, and summarizes', async () => {
    const categories = await api('get', '/categories').expect(200);
    const groceries = categories.body.find((c: { name: string }) => c.name === 'Groceries');
    const salary = categories.body.find((c: { name: string }) => c.name === 'Salary');

    // Trip covering Dec 10–31. Creating it backfills the Dec-15 split expense.
    const trip = await api('post', '/trips')
      .send({
        name: 'Goa trip',
        icon: '🏖️',
        startDate: '2026-12-10',
        endDate: '2026-12-31',
        budgetMinor: 50_000,
        currency: 'USD',
        people: [{ id: 'p1', name: 'Alex', avatarColor: '#123456' }],
      })
      .expect(201);
    expect(trip.body).toMatchObject({ name: 'Goa trip', budgetMinor: 50_000 });
    expect(trip.body.people[0].name).toBe('Alex');

    const backfilled = await api('get', `/transactions?tripId=${trip.body.id}`).expect(200);
    expect(backfilled.body.items.length).toBeGreaterThanOrEqual(1);
    expect(
      backfilled.body.items.every((i: { tripAssignment: string }) => i.tripAssignment === 'auto'),
    ).toBe(true);

    // New expense inside the range auto-attaches; income never does.
    const auto = await api('post', '/transactions')
      .send({
        accountId: cashId,
        categoryId: groceries.id,
        type: 'expense',
        amountMinor: 3_000,
        occurredOn: '2026-12-20',
      })
      .expect(201);
    expect(auto.body).toMatchObject({ tripId: trip.body.id, tripAssignment: 'auto' });

    const income = await api('post', '/transactions')
      .send({
        accountId: cashId,
        categoryId: salary.id,
        type: 'income',
        amountMinor: 9_999,
        occurredOn: '2026-12-21',
      })
      .expect(201);
    expect(income.body.tripId).toBeNull();

    // Manual link counts even outside the date range; exempted is stored but skipped.
    const manual = await api('post', '/transactions')
      .send({
        accountId: cashId,
        type: 'expense',
        amountMinor: 500,
        occurredOn: '2026-12-05',
        tripId: trip.body.id,
      })
      .expect(201);
    expect(manual.body.tripAssignment).toBe('manual');

    const exempt = await api('post', '/transactions')
      .send({
        accountId: cashId,
        type: 'expense',
        amountMinor: 1_000,
        occurredOn: '2026-12-20',
        tripId: trip.body.id,
        tripAssignment: 'exempted',
      })
      .expect(201);
    expect(exempt.body.tripAssignment).toBe('exempted');

    const summary = await api('get', `/trips/${trip.body.id}/summary`).expect(200);
    // Backfilled 12_000 (uncategorized) + 3_000 groceries + 500 manual; exempted 1_000 skipped.
    expect(summary.body.spentByCurrency).toEqual([{ currency: 'USD', spentMinor: 15_500 }]);
    expect(summary.body.transactionCount).toBe(3);
    expect(summary.body.categories[0]).toMatchObject({ spentMinor: 12_500, categoryId: null });

    // Moving an auto-linked expense out of range detaches it; manual survives.
    await api('patch', `/transactions/${auto.body.id}`)
      .send({ occurredOn: '2027-01-15' })
      .expect(200);
    const moved = await api('get', `/transactions?tripId=${trip.body.id}`).expect(200);
    expect(moved.body.items.find((i: { id: string }) => i.id === auto.body.id)).toBeUndefined();

    // Deleting the trip clears links on every transaction.
    await api('delete', `/trips/${trip.body.id}`).expect(200);
    const cleared = await api('get', `/transactions?from=2026-12-01&to=2026-12-31`).expect(200);
    expect(cleared.body.items.every((i: { tripId: string | null }) => i.tripId === null)).toBe(
      true,
    );
  });

  it('splits an expense across people with item assignments and settlement', async () => {
    const tx = await api('post', '/transactions')
      .send({
        accountId: cashId,
        type: 'expense',
        amountMinor: 3_000,
        occurredOn: '2026-12-18',
        payee: 'Pizza place',
        expenseItems: [
          { name: 'Pizza', priceMinor: 2_000, quantity: 1 },
          { name: 'Salad', priceMinor: 500, quantity: 1 },
        ],
      })
      .expect(201);
    const txId = tx.body.id;
    expect(tx.body.hasBillSplit).toBe(false);

    // Only expenses can be split.
    const income = await api('post', '/transactions')
      .send({ accountId: cashId, type: 'income', amountMinor: 100, occurredOn: '2026-12-18' })
      .expect(201);
    await api('put', `/transactions/${income.body.id}/split`)
      .send({ people: [{ name: 'A' }] })
      .expect(400);

    // Create: me + two friends → everything splits evenly (misc 500 too).
    const split = await api('put', `/transactions/${txId}/split`)
      .send({
        people: [{ name: 'Me', isSelf: true }, { name: 'Alex' }, { name: 'Sam' }],
      })
      .expect(200);
    const self = split.body.people.find((p: { isSelf?: boolean }) => p.isSelf);
    expect(self).toBeUndefined(); // isSelf is input-only; id is '__self__'
    const ids = split.body.people.map((p: { id: string }) => p.id);
    expect(ids).toContain('__self__');
    // 3000 across 3 people; rounding remainder lands on the last person.
    expect(
      split.body.shares.reduce((sum: number, s: { amountMinor: number }) => sum + s.amountMinor, 0),
    ).toBe(3_000);
    expect(
      split.body.shares.find((s: { personId: string }) => s.personId === '__self__').settled,
    ).toBe(true);

    const txAfter = await api('get', `/transactions/${txId}`).expect(200);
    expect(txAfter.body.hasBillSplit).toBe(true);

    // Assign the pizza to Alex+Sam only; salad + misc stay equal across all three.
    const [selfId, ...rest] = ids;
    const pizzaAssignment = {
      receiptItemId: '0',
      personIds: ids.filter((id: string) => id !== selfId),
      splitMode: 'equal',
    };
    const updated = await api('patch', `/transactions/${txId}/split`)
      .send({ assignments: [pizzaAssignment] })
      .expect(200);
    const shareOf = (personId: string) =>
      updated.body.shares.find((s: { personId: string }) => s.personId === personId);
    // Pizza 2000 → Alex 1000 + Sam 1000; salad 500 + misc 500 → 166/166/168 each.
    expect(shareOf(rest[0]).amountMinor).toBe(1_332);
    expect(shareOf(rest[1]).amountMinor).toBe(1_336);
    expect(shareOf(selfId).amountMinor).toBe(332);
    expect(
      updated.body.shares.reduce(
        (sum: number, s: { amountMinor: number }) => sum + s.amountMinor,
        0,
      ),
    ).toBe(3_000);
    // Recalc preserves settlement.
    expect(shareOf(selfId).settled).toBe(true);

    // Settle Sam's share.
    const settled = await api('patch', `/transactions/${txId}/split/shares/${rest[1]}`)
      .send({ settled: true })
      .expect(200);
    expect(
      settled.body.shares.find((s: { personId: string }) => s.personId === rest[1]).settled,
    ).toBe(true);

    // Share summary text for Alex.
    const summary = await api(
      'get',
      `/transactions/${txId}/split/share-summary?personId=${rest[0]}`,
    ).expect(200);
    expect(summary.body.text).toContain('Pizza');
    expect(summary.body.text).toContain('Total:');

    // Excluding the misc remainder drops it from everyone's share.
    const noMisc = await api('patch', `/transactions/${txId}/split`)
      .send({ excludedItemIds: ['__misc__'], assignments: [] })
      .expect(200);
    expect(
      noMisc.body.shares.reduce(
        (sum: number, s: { amountMinor: number }) => sum + s.amountMinor,
        0,
      ),
    ).toBe(2_500);

    await api('delete', `/transactions/${txId}/split`).expect(200);
    await api('get', `/transactions/${txId}/split`).expect(404);
    const txGone = await api('get', `/transactions/${txId}`).expect(200);
    expect(txGone.body.hasBillSplit).toBe(false);
  });

  it('rejects trips with inverted dates and unknown trip links', async () => {
    await api('post', '/trips')
      .send({ name: 'Bad', startDate: '2026-12-31', endDate: '2026-12-01' })
      .expect(400);

    await api('post', '/transactions')
      .send({
        accountId: cashId,
        type: 'expense',
        amountMinor: 100,
        occurredOn: '2026-12-20',
        tripId: '55555555-5555-4555-8555-555555555555',
      })
      .expect(404);
  });

  it('refuses to delete an account that has transactions', async () => {
    const res = await api('delete', `/accounts/${cashId}`).expect(409);
    expect(res.body.error.code).toBe('ACCOUNT_IN_USE');
  });

  it('creates transactions via the internal service-key endpoint', async () => {
    const categories = await api('get', '/categories').expect(200);
    const groceries = categories.body.find((c: { name: string }) => c.name === 'Groceries');
    const internalBase = `/v1/internal/finance/organizations/${TEST_ORG_ID}/workspaces/${TEST_WORKSPACE_ID}`;
    const payload = {
      accountId: cashId,
      categoryId: groceries.id,
      type: 'expense',
      amountMinor: 100,
      occurredOn: '2026-12-20',
      origin: 'recurring',
      createdBy: 'service:budget',
    };

    // No key and wrong key are both rejected; no bearer token is needed with the right key.
    await request(t.http).post(`${internalBase}/transactions`).send(payload).expect(401);
    await request(t.http)
      .post(`${internalBase}/transactions`)
      .set('x-service-key', 'wrong-key')
      .send(payload)
      .expect(401);

    const res = await request(t.http)
      .post(`${internalBase}/transactions`)
      .set('x-service-key', 'test-service-key')
      .send(payload)
      .expect(201);
    expect(res.body).toMatchObject({
      accountId: cashId,
      amountMinor: 100,
      origin: 'recurring',
      createdBy: 'service:budget',
    });
  });
});
