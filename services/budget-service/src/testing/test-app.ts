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
export const TEST_ACCOUNT_ID = '44444444-4444-4444-8444-444444444444';
export const TEST_CATEGORY_ID = '55555555-5555-4555-8555-555555555555';
export const TEST_LOAN_ACCOUNT_ID = '99999999-9999-4999-8999-999999999999';

export interface FinanceFixture {
  accounts?: unknown[];
  categories?: unknown[];
  spending?: unknown;
  /** Per-month spending overrides keyed by 'YYYY-MM' (insights compares months). */
  spendingByMonth?: Record<string, unknown>;
}

const defaultAccounts = [
  {
    id: TEST_ACCOUNT_ID,
    workspaceId: TEST_WORKSPACE_ID,
    name: 'Checking',
    type: 'checking',
    institution: null,
    balanceMinor: 0,
    currency: 'USD',
    creditLimitMinor: null,
    interestRateBps: null,
    color: '#64748b',
    icon: 'wallet',
    notes: null,
    includeInNetWorth: true,
    excludeFromStats: false,
    isActive: true,
    sortOrder: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: TEST_LOAN_ACCOUNT_ID,
    workspaceId: TEST_WORKSPACE_ID,
    name: 'Car loan',
    type: 'loan',
    institution: null,
    balanceMinor: -250_000,
    currency: 'USD',
    creditLimitMinor: null,
    interestRateBps: 1200,
    color: '#64748b',
    icon: 'landmark',
    notes: null,
    includeInNetWorth: true,
    excludeFromStats: false,
    isActive: true,
    sortOrder: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

const defaultCategories = [
  {
    id: TEST_CATEGORY_ID,
    workspaceId: null,
    name: 'Groceries',
    type: 'expense',
    parentId: null,
    icon: 'tag',
    color: '#64748b',
    kakeiboPillar: 'needs',
    isSystem: true,
    isActive: true,
    sortOrder: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

const defaultSpending = {
  workspaceId: TEST_WORKSPACE_ID,
  month: '2026-12',
  currency: 'USD',
  incomeMinor: 300_000,
  categories: [
    {
      categoryId: TEST_CATEGORY_ID,
      name: 'Groceries',
      kakeiboPillar: 'needs',
      spentMinor: 45_000,
    },
    { categoryId: null, name: null, kakeiboPillar: null, spentMinor: 5_000 },
  ],
};

/** Boots the service against an in-process Postgres with the real migrations applied. */
export async function createTestApp(fixture: FinanceFixture = {}) {
  const db = new PGlite();
  for (const entry of readdirSync(migrationsDir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      await db.exec(readFileSync(join(migrationsDir, entry.name, 'migration.sql'), 'utf8'));
    }
  }

  const events = new RecordingEventPublisher();
  const createdTransactions: unknown[] = [];
  const deletedTransactions: string[] = [];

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
    if (url === `http://organization.test/v1/internal/workspaces/${TEST_WORKSPACE_ID}`) {
      return Response.json({ organizationId: TEST_ORG_ID });
    }
    return Response.json({ error: { code: 'NOT_FOUND', message: 'Not found' } }, { status: 404 });
  };

  const financeFetch = async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url.includes('/spending')) {
      const month = new URL(url).searchParams.get('month') ?? '';
      return Response.json(fixture.spendingByMonth?.[month] ?? fixture.spending ?? defaultSpending);
    }
    if (url.endsWith('/accounts')) {
      return Response.json(fixture.accounts ?? defaultAccounts);
    }
    if (url.endsWith('/categories')) {
      return Response.json(fixture.categories ?? defaultCategories);
    }
    if (url.endsWith('/transactions') && method === 'POST') {
      const body = JSON.parse(String(init?.body ?? '{}'));
      createdTransactions.push(body);
      return Response.json(
        {
          id: crypto.randomUUID(),
          workspaceId: TEST_WORKSPACE_ID,
          ...body,
          createdBy: 'user-1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        { status: 201 },
      );
    }
    const txDelete = url.match(/\/transactions\/([0-9a-f-]{36})$/);
    if (txDelete && method === 'DELETE') {
      deletedTransactions.push(txDelete[1]!);
      return new Response(null, { status: 204 });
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
    deletedTransactions,
    prisma: app.get(PrismaService),
    http: app.getHttpServer(),
    async close() {
      await app.close();
      await db.close();
    },
  };
}

export type TestApp = Awaited<ReturnType<typeof createTestApp>>;
