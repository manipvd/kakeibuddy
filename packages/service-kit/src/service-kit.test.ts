import 'reflect-metadata';
import { Body, Controller, Get, Module, Post, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { InvalidTokenError, type AuthUser, type TokenVerifier } from '@kbuddy/auth';
import { AppError, ERROR_CODES } from '@kbuddy/utilities';
import { IsString } from 'class-validator';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { configureApp, CurrentUser, Public, ServiceKitModule } from './index.js';

const user: AuthUser = {
  id: 'user-1',
  email: 'ada@example.com',
  emailVerified: true,
  name: 'Ada',
  realmRoles: [],
};

const tokenVerifier: TokenVerifier = {
  async verify(token) {
    if (token !== 'good') throw new InvalidTokenError('Access token is invalid or expired');
    return user;
  },
};

class EchoDto {
  @IsString()
  text!: string;
}

@Controller({ path: 'things', version: '1' })
class ThingsController {
  @Get('me')
  me(@CurrentUser() current: AuthUser) {
    return current;
  }

  @Public()
  @Get('open')
  open() {
    return { ok: true };
  }

  @Get('conflict')
  conflict() {
    throw AppError.conflict(ERROR_CODES.WORKSPACE_SLUG_TAKEN, 'Thing already exists');
  }

  @Get('boom')
  boom() {
    throw new Error('secret internal detail');
  }

  @Post('echo')
  echo(@Body() body: EchoDto) {
    return body;
  }
}

@Module({
  imports: [
    ServiceKitModule.forRoot({
      serviceName: 'test-service',
      oidc: { issuer: 'http://idp.test', audience: 'kbuddy-api' },
      logLevel: 'silent',
      tokenVerifier,
    }),
  ],
  controllers: [ThingsController],
})
class TestModule {}

describe('ServiceKitModule', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [TestModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(() => app.close());

  const auth = { authorization: 'Bearer good' };

  it('rejects requests without a token using the standard error body', async () => {
    const res = await request(app.getHttpServer()).get('/v1/things/me').expect(401);
    expect(res.body.error).toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(res.body.error.correlationId).toBe(res.headers['x-correlation-id']);
  });

  it('rejects invalid tokens', async () => {
    await request(app.getHttpServer())
      .get('/v1/things/me')
      .set('authorization', 'Bearer bad')
      .expect(401);
  });

  it('exposes the verified user to handlers', async () => {
    const res = await request(app.getHttpServer()).get('/v1/things/me').set(auth).expect(200);
    expect(res.body).toEqual(user);
  });

  it('lets @Public routes through without a token', async () => {
    await request(app.getHttpServer()).get('/v1/things/open').expect(200, { ok: true });
  });

  it('propagates an incoming correlation ID', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/things/open')
      .set('x-correlation-id', 'trace-abc-123');
    expect(res.headers['x-correlation-id']).toBe('trace-abc-123');
  });

  it('maps AppError to its status and code', async () => {
    const res = await request(app.getHttpServer()).get('/v1/things/conflict').set(auth).expect(409);
    expect(res.body.error).toMatchObject({
      code: 'WORKSPACE_SLUG_TAKEN',
      message: 'Thing already exists',
    });
  });

  it('hides internal error details', async () => {
    const res = await request(app.getHttpServer()).get('/v1/things/boom').set(auth).expect(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(res.body)).not.toContain('secret internal detail');
  });

  it('reports validation failures and rejects unknown properties', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/things/echo')
      .set(auth)
      .send({ text: 1, extra: true })
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.stringContaining('extra'), expect.stringContaining('text')]),
    );
  });

  it('returns the standard body for unknown routes', async () => {
    const res = await request(app.getHttpServer()).get('/v1/nope').set(auth).expect(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
