import { bearerFor } from '@kbuddy/service-kit/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from '../testing/test-app.js';

describe('users API', () => {
  let t: TestApp;
  const ada = bearerFor({ id: 'ada', email: 'ada@example.com', name: 'Ada Lovelace' });

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  it('reports health without authentication', async () => {
    await request(t.http).get('/health').expect(200, { status: 'ok', service: 'identity-service' });
  });

  it('requires a token', async () => {
    await request(t.http).get('/v1/users/me').expect(401);
  });

  it('provisions the profile from token claims exactly once', async () => {
    const first = await request(t.http)
      .get('/v1/users/me')
      .set('authorization', ada)
      .set('x-correlation-id', 'corr-12345678')
      .expect(200);
    expect(first.body).toMatchObject({
      id: 'ada',
      email: 'ada@example.com',
      displayName: 'Ada Lovelace',
      avatarUrl: null,
      locale: 'en',
    });

    const second = await request(t.http).get('/v1/users/me').set('authorization', ada).expect(200);
    expect(second.body.createdAt).toBe(first.body.createdAt);

    expect(t.events.ofType('identity.user_registered')).toEqual([
      {
        type: 'identity.user_registered',
        payload: { userId: 'ada', email: 'ada@example.com', displayName: 'Ada Lovelace' },
        correlationId: 'corr-12345678',
      },
    ]);
  });

  it('provisions once under concurrent first requests', async () => {
    const grace = bearerFor({ id: 'grace', name: 'Grace Hopper' });
    const responses = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(t.http).get('/v1/users/me').set('authorization', grace),
      ),
    );
    expect(responses.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
    expect(await t.prisma.user.count({ where: { id: 'grace' } })).toBe(1);
  });

  it('follows an email change made at the identity provider', async () => {
    const res = await request(t.http)
      .get('/v1/users/me')
      .set('authorization', bearerFor({ id: 'ada', email: 'ada@new.example.com' }))
      .expect(200);
    expect(res.body.email).toBe('ada@new.example.com');
    expect(res.body.displayName).toBe('Ada Lovelace');
  });

  it('updates only the supplied profile fields and publishes an event', async () => {
    const res = await request(t.http)
      .patch('/v1/users/me')
      .set('authorization', ada)
      .send({ displayName: '  Countess Ada ', locale: 'en-GB' })
      .expect(200);
    expect(res.body).toMatchObject({
      displayName: 'Countess Ada',
      locale: 'en-GB',
      avatarUrl: null,
    });
    expect(t.events.ofType('identity.user_profile_updated').at(-1)?.payload).toMatchObject({
      userId: 'ada',
      displayName: 'Countess Ada',
    });
  });

  it('sets and clears the avatar', async () => {
    const url = 'https://cdn.example.com/a.png';
    const set = await request(t.http)
      .patch('/v1/users/me')
      .set('authorization', ada)
      .send({ avatarUrl: url })
      .expect(200);
    expect(set.body.avatarUrl).toBe(url);
    const cleared = await request(t.http)
      .patch('/v1/users/me')
      .set('authorization', ada)
      .send({ avatarUrl: null })
      .expect(200);
    expect(cleared.body.avatarUrl).toBeNull();
  });

  it.each([
    ['unknown field', { email: 'evil@example.com' }],
    ['empty display name', { displayName: '' }],
    ['malformed locale', { locale: 'english' }],
    ['non-https avatar', { avatarUrl: 'javascript:alert(1)' }],
  ])('rejects %s', async (_name, body) => {
    const res = await request(t.http)
      .patch('/v1/users/me')
      .set('authorization', ada)
      .send(body)
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });

  it("never exposes another user's profile", async () => {
    const res = await request(t.http)
      .get('/v1/users/me')
      .set('authorization', bearerFor({ id: 'mallory' }))
      .expect(200);
    expect(res.body.id).toBe('mallory');
    expect(res.body.email).not.toContain('ada');
  });
});
