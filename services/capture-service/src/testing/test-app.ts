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

export const TEST_ORG_ID = '11111111-1111-4111-8111-111111111111';
export const TEST_WORKSPACE_ID = '22222222-2222-4222-8222-222222222222';

export interface FinanceFixture {
  /** When set, the internal transaction endpoint returns this status/body. */
  failTransactions?: boolean;
  /** Text the stubbed OCR returns for receipt_image uploads. */
  ocrText?: string;
}

/** Boots the service against an in-process Postgres with the real migrations applied. */
export async function createTestApp(fixture: FinanceFixture = {}) {
  const db = new PGlite();
  for (const entry of readdirSync(migrationsDir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      await db.exec(readFileSync(join(migrationsDir, entry.name, 'migration.sql'), 'utf8'));
    }
  }

  const events = new RecordingEventPublisher();
  const createdTransactions: Record<string, unknown>[] = [];

  const organizationFetch = async (input: Parameters<typeof fetch>[0]) => {
    const url = String(input);
    if (url.endsWith(`/v1/organizations/${TEST_ORG_ID}/workspaces`)) {
      return Response.json([
        {
          id: TEST_WORKSPACE_ID,
          organizationId: TEST_ORG_ID,
          name: 'General',
          slug: 'general',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ]);
    }
    return Response.json({ error: { code: 'NOT_FOUND', message: 'Not found' } }, { status: 404 });
  };

  const financeFetch = async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const url = String(input);
    if (
      url ===
        `http://finance.test/v1/internal/finance/organizations/${TEST_ORG_ID}/workspaces/${TEST_WORKSPACE_ID}/transactions` &&
      (init?.method ?? 'GET') === 'POST'
    ) {
      if (fixture.failTransactions) {
        return Response.json(
          { error: { code: 'FINANCE_SERVICE_ERROR', message: 'boom' } },
          { status: 500 },
        );
      }
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      createdTransactions.push(body);
      return Response.json(
        {
          id: crypto.randomUUID(),
          workspaceId: TEST_WORKSPACE_ID,
          ...body,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        { status: 201 },
      );
    }
    return Response.json({ error: { code: 'NOT_FOUND', message: 'Not found' } }, { status: 404 });
  };

  const moduleRef = await Test.createTestingModule({
    imports: [
      AppModule.forRoot({
        env: readEnv({
          NODE_ENV: 'test',
          LOG_LEVEL: 'silent',
          DATABASE_URL: 'postgresql://unused/test',
          OIDC_ISSUER: 'http://idp.test/realms/kbuddy',
          OIDC_AUDIENCE: 'kbuddy-api',
          ORGANIZATION_SERVICE_URL: 'http://organization.test',
          FINANCE_SERVICE_URL: 'http://finance.test',
          INTERNAL_SERVICE_KEY: 'test-service-key',
        }),
        databaseAdapter: new PrismaPGlite(db),
        organizationApi: {
          baseUrl: 'http://organization.test',
          fetch: organizationFetch,
          serviceKey: 'test-service-key',
        },
        financeApi: {
          baseUrl: 'http://finance.test',
          fetch: financeFetch,
          serviceKey: 'test-service-key',
        },
        tokenVerifier: fakeTokenVerifier,
        receiptOcr: {
          extractText: async () =>
            fixture.ocrText ?? 'BIGBAZAAR\nGrocery Store\nTotal Rs 450.00\n21 Dec 2026',
        },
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
    createdTransactions,
    prisma: app.get(PrismaService),
    http: app.getHttpServer(),
    async close() {
      await app.close();
      await db.close();
    },
  };
}

export type TestApp = Awaited<ReturnType<typeof createTestApp>>;
