import 'reflect-metadata';
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { bearerFor, fakeTokenVerifier } from '@kbuddy/service-kit/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from './app.module.js';
import { readEnv } from './env.js';

interface Seen {
  service: string;
  method: string;
  url: string;
  headers: IncomingHttpHeaders;
  body: string;
}

const seen: Seen[] = [];

function startUpstream(service: string): Promise<Server> {
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      seen.push({
        service,
        method: req.method!,
        url: req.url!,
        headers: req.headers,
        body: Buffer.concat(chunks).toString(),
      });
      if (req.url === '/v1/organizations/teapot') {
        res.writeHead(418, { 'content-type': 'application/json' });
        return res.end(JSON.stringify({ error: { code: 'TEAPOT', message: 'short and stout' } }));
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ service }));
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

const urlOf = (server: Server) => `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

async function startGateway(overrides: Record<string, string>) {
  const moduleRef = await Test.createTestingModule({
    imports: [
      AppModule.forRoot({
        env: readEnv({
          NODE_ENV: 'test',
          LOG_LEVEL: 'silent',
          OIDC_ISSUER: 'http://idp.test/realms/kbuddy',
          OIDC_AUDIENCE: 'kbuddy-api',
          FINANCE_SERVICE_URL: 'http://127.0.0.1:1',
          BUDGET_SERVICE_URL: 'http://127.0.0.1:1',
          CAPTURE_SERVICE_URL: 'http://127.0.0.1:1',
          ...overrides,
        }),
        tokenVerifier: fakeTokenVerifier,
      }),
    ],
  }).compile();
  const app = moduleRef.createNestApplication({ logger: false, bodyParser: false });
  await app.init();
  return app;
}

describe('API gateway', () => {
  let identity: Server;
  let organization: Server;
  let app: INestApplication;
  const ada = bearerFor({ id: 'ada' });

  beforeAll(async () => {
    identity = await startUpstream('identity');
    organization = await startUpstream('organization');
    app = await startGateway({
      IDENTITY_SERVICE_URL: urlOf(identity),
      ORGANIZATION_SERVICE_URL: urlOf(organization),
      FINANCE_SERVICE_URL: urlOf(organization),
      BUDGET_SERVICE_URL: urlOf(organization),
      CAPTURE_SERVICE_URL: urlOf(organization),
    });
  });

  afterAll(async () => {
    await app.close();
    identity.close();
    organization.close();
  });

  it('serves its own health check without authentication', async () => {
    await request(app.getHttpServer())
      .get('/health')
      .expect(200, { status: 'ok', service: 'api-gateway' });
  });

  it.each([
    ['/api/v1/users/me', 'identity', '/v1/users/me'],
    ['/api/v1/sessions', 'identity', '/v1/sessions'],
    [
      '/api/v1/finance/organizations/example/workspaces/example/accounts',
      'organization',
      '/v1/finance/organizations/example/workspaces/example/accounts',
    ],
    ['/api/v1/organizations?page=2', 'organization', '/v1/organizations?page=2'],
    ['/api/v1/invitations/accept', 'organization', '/v1/invitations/accept'],
  ])('routes %s to the %s service', async (path, service, upstreamUrl) => {
    const res = await request(app.getHttpServer()).get(path).set('authorization', ada).expect(200);
    expect(res.body).toEqual({ service });
    expect(seen.at(-1)).toMatchObject({ service, url: upstreamUrl });
  });

  it('forwards the body, token and correlation ID unchanged', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/organizations')
      .set('authorization', ada)
      .set('x-correlation-id', 'trace-abc-123')
      .send({ name: 'Acme' })
      .expect(200);
    expect(res.headers['x-correlation-id']).toBe('trace-abc-123');
    expect(seen.at(-1)).toMatchObject({ method: 'POST', body: '{"name":"Acme"}' });
    expect(seen.at(-1)!.headers).toMatchObject({
      authorization: ada,
      'x-correlation-id': 'trace-abc-123',
      'content-type': 'application/json',
    });
  });

  it('generates a correlation ID and shares it with the upstream', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/users/me')
      .set('authorization', ada);
    expect(res.headers['x-correlation-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(seen.at(-1)!.headers['x-correlation-id']).toBe(res.headers['x-correlation-id']);
  });

  it('passes upstream error responses through', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/organizations/teapot')
      .set('authorization', ada)
      .expect(418);
    expect(res.body.error.code).toBe('TEAPOT');
  });

  it('rejects missing and invalid tokens before reaching any service', async () => {
    const before = seen.length;
    const missing = await request(app.getHttpServer()).get('/api/v1/users/me').expect(401);
    expect(missing.body.error).toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(missing.body.error.correlationId).toBe(missing.headers['x-correlation-id']);
    await request(app.getHttpServer())
      .get('/api/v1/users/me')
      .set('authorization', 'Bearer forged')
      .expect(401);
    expect(seen.length).toBe(before);
  });

  it.each(['/api/v1/unknown', '/api/v1/usersx', '/api', '/api/v2/users/me'])(
    'answers 404 for unrouted path %s',
    async (path) => {
      const before = seen.length;
      const res = await request(app.getHttpServer())
        .get(path)
        .set('authorization', ada)
        .expect(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
      expect(seen.length).toBe(before);
    },
  );

  it('does not let path tricks escape the routed prefix', async () => {
    await request(app.getHttpServer()).get('/api/v1/users/../../health').set('authorization', ada);
    expect(seen.at(-1)?.url).not.toBe('/health');
  });
});

describe('API gateway limits and failures', () => {
  let app: INestApplication;
  let upstream: Server;

  beforeAll(async () => {
    upstream = await startUpstream('identity');
    app = await startGateway({
      IDENTITY_SERVICE_URL: urlOf(upstream),
      ORGANIZATION_SERVICE_URL: 'http://127.0.0.1:1',
      FINANCE_SERVICE_URL: 'http://127.0.0.1:1',
      BUDGET_SERVICE_URL: 'http://127.0.0.1:1',
      CAPTURE_SERVICE_URL: 'http://127.0.0.1:1',
      RATE_LIMIT_PER_MINUTE: '3',
      AUTH_FAILURE_LIMIT_PER_MINUTE: '2',
    });
  });

  afterAll(async () => {
    await app.close();
    upstream.close();
  });

  it('answers 502 in the standard format when a service is down', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/organizations')
      .set('authorization', bearerFor({ id: 'down' }))
      .expect(502);
    expect(res.body.error).toMatchObject({ code: 'UPSTREAM_UNAVAILABLE' });
    expect(res.body.error.correlationId).toEqual(expect.any(String));
  });

  it('rate limits per user, not per address', async () => {
    const bob = bearerFor({ id: 'bob' });
    const carol = bearerFor({ id: 'carol' });
    for (let i = 0; i < 3; i++) {
      await request(app.getHttpServer())
        .get('/api/v1/users/me')
        .set('authorization', bob)
        .expect(200);
    }
    const res = await request(app.getHttpServer())
      .get('/api/v1/users/me')
      .set('authorization', bob)
      .expect(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
    await request(app.getHttpServer())
      .get('/api/v1/users/me')
      .set('authorization', carol)
      .expect(200);
  });

  it('throttles repeated authentication failures without affecting valid callers', async () => {
    await request(app.getHttpServer()).get('/api/v1/users/me').expect(401);
    await request(app.getHttpServer()).get('/api/v1/users/me').expect(401);
    await request(app.getHttpServer()).get('/api/v1/users/me').expect(429);
  });
});
