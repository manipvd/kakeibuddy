import { bearerFor } from '@kbuddy/service-kit/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from '../testing/test-app.js';

interface Call {
  method: string;
  url: string;
  authorization: string | null;
}

describe('sessions API', () => {
  let t: TestApp;
  let calls: Call[];
  let tokensIssued = 0;
  let providerDown: boolean;
  const sessionsByUser: Record<string, object[]> = {
    ada: [
      {
        id: 's-current',
        userId: 'ada',
        ipAddress: '10.0.0.1',
        start: 1_700_000_000_000,
        lastAccess: 1_700_000_100_000,
        clients: { uuid1: 'web' },
      },
      { id: 's-other', userId: 'ada', start: 1_700_000_200_000, lastAccess: 1_700_000_300_000 },
    ],
    bob: [{ id: 's-bob', userId: 'bob', start: 1, lastAccess: 2 }],
  };

  const fakeKeycloak: typeof fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    calls.push({ method, url, authorization: new Headers(init?.headers).get('authorization') });
    if (providerDown) return new Response('down', { status: 500 });
    if (url.endsWith('/realms/kbuddy/protocol/openid-connect/token')) {
      tokensIssued += 1;
      return Response.json({ access_token: `svc-token-${tokensIssued}`, expires_in: 300 });
    }
    const userSessions = url.match(/\/admin\/realms\/kbuddy\/users\/([^/]+)\/sessions$/);
    if (userSessions) return Response.json(sessionsByUser[userSessions[1]!] ?? []);
    if (method === 'DELETE' && url.includes('/admin/realms/kbuddy/sessions/')) {
      return new Response(null, { status: 204 });
    }
    return new Response('unexpected', { status: 500 });
  };

  const ada = bearerFor({ id: 'ada', sessionId: 's-current' });

  beforeAll(async () => {
    t = await createTestApp({ fetch: fakeKeycloak });
  });
  afterAll(() => t.close());
  beforeEach(() => {
    calls = [];
    providerDown = false;
  });

  it("lists the caller's sessions and flags the current one", async () => {
    const res = await request(t.http).get('/v1/sessions').set('authorization', ada).expect(200);
    expect(res.body).toEqual([
      {
        id: 's-current',
        ipAddress: '10.0.0.1',
        startedAt: '2023-11-14T22:13:20.000Z',
        lastAccessAt: '2023-11-14T22:15:00.000Z',
        clients: ['web'],
        current: true,
      },
      {
        id: 's-other',
        ipAddress: null,
        startedAt: '2023-11-14T22:16:40.000Z',
        lastAccessAt: '2023-11-14T22:18:20.000Z',
        clients: [],
        current: false,
      },
    ]);
    const adminCall = calls.find((c) => c.url.includes('/admin/'));
    expect(adminCall?.authorization).toMatch(/^Bearer svc-token-\d+$/);
  });

  it('reuses the service token across requests', async () => {
    await request(t.http).get('/v1/sessions').set('authorization', ada).expect(200);
    await request(t.http).get('/v1/sessions').set('authorization', ada).expect(200);
    expect(tokensIssued).toBe(1);
  });

  it('revokes a session the caller owns', async () => {
    await request(t.http).delete('/v1/sessions/s-other').set('authorization', ada).expect(204);
    expect(calls.some((c) => c.method === 'DELETE' && c.url.endsWith('/sessions/s-other'))).toBe(
      true,
    );
  });

  it("refuses to revoke another user's session", async () => {
    const res = await request(t.http)
      .delete('/v1/sessions/s-bob')
      .set('authorization', ada)
      .expect(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
  });

  it('answers 503 when the identity provider fails', async () => {
    providerDown = true;
    const res = await request(t.http).get('/v1/sessions').set('authorization', ada).expect(503);
    expect(res.body.error.code).toBe('IDENTITY_PROVIDER_UNAVAILABLE');
  });
});
