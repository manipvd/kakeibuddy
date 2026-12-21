import 'reflect-metadata';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { Test } from '@nestjs/testing';
import { configureApp, EventPublisher } from '@kbuddy/service-kit';
import { fakeTokenVerifier, RecordingEventPublisher } from '@kbuddy/service-kit/testing';
import { PrismaPGlite } from 'pglite-prisma-adapter';
import { AppModule } from '../app.module.js';
import { readEnv } from '../env.js';
import { PrismaService } from '../prisma.service.js';

const migrationsDir = join(import.meta.dirname, '../../prisma/migrations');

/** Boots the service against an in-process Postgres with the real migrations applied. */
export async function createTestApp(
  options: { fetch?: typeof fetch; codeGenerator?: () => string } = {},
) {
  const db = new PGlite();
  for (const entry of readdirSync(migrationsDir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      await db.exec(readFileSync(join(migrationsDir, entry.name, 'migration.sql'), 'utf8'));
    }
  }

  const events = new RecordingEventPublisher();
  const moduleRef = await Test.createTestingModule({
    imports: [
      AppModule.forRoot({
        env: readEnv({
          NODE_ENV: 'test',
          LOG_LEVEL: 'silent',
          DATABASE_URL: 'postgresql://unused/test',
          OIDC_ISSUER: 'http://idp.test/realms/kbuddy',
          OIDC_AUDIENCE: 'kbuddy-api',
          KEYCLOAK_BASE_URL: 'http://idp.test',
          KEYCLOAK_REALM: 'kbuddy',
          KEYCLOAK_CLIENT_ID: 'identity-service',
          KEYCLOAK_CLIENT_SECRET: 'test-secret',
        }),
        databaseAdapter: new PrismaPGlite(db),
        tokenVerifier: fakeTokenVerifier,
        fetch: options.fetch,
        codeGenerator: options.codeGenerator,
      }),
    ],
  })
    .overrideProvider(EventPublisher)
    .useValue(events)
    .compile();

  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.init();

  return {
    app,
    events,
    prisma: app.get(PrismaService),
    http: app.getHttpServer(),
    async close() {
      await app.close();
      await db.close();
    },
  };
}

export type TestApp = Awaited<ReturnType<typeof createTestApp>>;
