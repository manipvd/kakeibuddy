import { bearerFor } from '@kbuddy/service-kit/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from '../testing/test-app.js';

/** In-memory Keycloak Admin API fake covering the endpoints verification uses. */
function fakeKeycloak() {
  const state = {
    users: new Map<string, { email: string; password?: string }>(),
    loggedOut: [] as string[],
  };
  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url.includes('/protocol/openid-connect/token')) {
      return Response.json({ access_token: 'admin-token', expires_in: 300 });
    }
    const admin = url.replace(/^.*\/admin\/realms\/kbuddy/, '');
    if (method === 'GET' && admin.startsWith('/users?email=')) {
      const email = decodeURIComponent(new URL(url).searchParams.get('email') ?? '');
      const found = [...state.users.entries()].find(([, u]) => u.email === email);
      return Response.json(found ? [{ id: found[0] }] : []);
    }
    const userMatch = /^\/users\/([^/]+)(\/reset-password)?$/.exec(admin);
    if (userMatch) {
      const [, userId, reset] = userMatch;
      const body = JSON.parse(String(init?.body ?? '{}')) as {
        email?: string;
        username?: string;
        value?: string;
      };
      if (method === 'PUT' && reset) {
        const user = state.users.get(userId!) ?? { email: '' };
        user.password = body.value;
        state.users.set(userId!, user);
        return new Response(null, { status: 204 });
      }
      if (method === 'PUT') {
        const user = state.users.get(userId!) ?? { email: '' };
        user.email = body.email ?? user.email;
        state.users.set(userId!, user);
        return new Response(null, { status: 204 });
      }
    }
    if (method === 'POST' && admin.startsWith('/users/') && admin.endsWith('/logout')) {
      state.loggedOut.push(admin.split('/')[2]!);
      return new Response(null, { status: 204 });
    }
    return Response.json({ error: 'no route' }, { status: 404 });
  };
  return { fetcher, state };
}

describe('verification API', () => {
  let t: TestApp;
  const keycloak = fakeKeycloak();
  const ada = bearerFor({ id: 'ada', email: 'ada@example.com', name: 'Ada Lovelace' });
  const auth = { authorization: ada };

  beforeAll(async () => {
    keycloak.state.users.set('ada', { email: 'ada@example.com' });
    keycloak.state.users.set('grace', { email: 'taken@example.com' });
    t = await createTestApp({ fetch: keycloak.fetcher, codeGenerator: () => '424242' });
    // Provision the profile.
    await request(t.http).get('/v1/users/me').set(auth).expect(200);
  });
  afterAll(() => t.close());

  it('requires a token', async () => {
    await request(t.http)
      .post('/v1/users/me/email-change')
      .send({ email: 'x@example.com' })
      .expect(401);
  });

  it('rejects an email already registered at the identity provider', async () => {
    const res = await request(t.http)
      .post('/v1/users/me/email-change')
      .set(auth)
      .send({ email: 'taken@example.com' })
      .expect(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('verifies an email change with the correct code only', async () => {
    const challenge = await request(t.http)
      .post('/v1/users/me/email-change')
      .set(auth)
      .send({ email: 'ada2@example.com' })
      .expect(201);
    expect(challenge.body).toMatchObject({
      type: 'email',
      destination: 'ada2@example.com',
      sent: false,
    });

    // Wrong code — 400 and attempts counted.
    const wrong = await request(t.http)
      .post('/v1/users/me/verification/confirm')
      .set(auth)
      .send({ type: 'email', code: '000000' })
      .expect(400);
    expect(wrong.body.error.code).toBe('VERIFICATION_CODE_INVALID');

    await request(t.http)
      .post('/v1/users/me/verification/confirm')
      .set(auth)
      .send({ type: 'email', code: '424242' })
      .expect(201, { confirmed: true });

    expect(keycloak.state.users.get('ada')?.email).toBe('ada2@example.com');
    // The mirror follows the token — after re-signing-in the new email is the one carried.
    const renamed = bearerFor({ id: 'ada', email: 'ada2@example.com', name: 'Ada Lovelace' });
    const me = await request(t.http).get('/v1/users/me').set('authorization', renamed).expect(200);
    expect(me.body.email).toBe('ada2@example.com');
    expect(t.events.ofType('identity.user_email_changed')).toHaveLength(1);

    // The challenge is single-use.
    await request(t.http)
      .post('/v1/users/me/verification/confirm')
      .set(auth)
      .send({ type: 'email', code: '424242' })
      .expect(404);
  });

  it('locks out after too many wrong attempts', async () => {
    await request(t.http)
      .post('/v1/users/me/phone-change')
      .set(auth)
      .send({ phone: '+1 555 010 2233' })
      .expect(201);
    for (let i = 0; i < 5; i++) {
      await request(t.http)
        .post('/v1/users/me/verification/confirm')
        .set(auth)
        .send({ type: 'phone', code: '000000' });
    }
    const res = await request(t.http)
      .post('/v1/users/me/verification/confirm')
      .set(auth)
      .send({ type: 'phone', code: '424242' })
      .expect(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
  });

  it('verifies a phone change and exposes it on the profile', async () => {
    await request(t.http)
      .post('/v1/users/me/phone-change')
      .set(auth)
      .send({ phone: '+1 555 010 2233' })
      .expect(201);
    await request(t.http)
      .post('/v1/users/me/verification/confirm')
      .set(auth)
      .send({ type: 'phone', code: '424242' })
      .expect(201);
    const me = await request(t.http).get('/v1/users/me').set(auth).expect(200);
    expect(me.body.phone).toBe('+1 555 010 2233');
  });

  it('resets the password and ends all sessions after verification', async () => {
    await request(t.http)
      .post('/v1/users/me/password-change')
      .set(auth)
      .send({ password: 'new-secret-123' })
      .expect(201);
    await request(t.http)
      .post('/v1/users/me/verification/confirm')
      .set(auth)
      .send({ type: 'password', code: '424242' })
      .expect(201);
    expect(keycloak.state.users.get('ada')?.password).toBe('new-secret-123');
    expect(keycloak.state.loggedOut).toContain('ada');
    expect(t.events.ofType('identity.user_password_changed')).toHaveLength(1);
  });

  it('validates input shapes', async () => {
    await request(t.http)
      .post('/v1/users/me/password-change')
      .set(auth)
      .send({ password: 'short' })
      .expect(400);
    await request(t.http)
      .post('/v1/users/me/verification/confirm')
      .set(auth)
      .send({ type: 'email', code: 'abc' })
      .expect(400);
  });
});
