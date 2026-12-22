import { bearerFor } from '@kbuddy/service-kit/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BudgetService } from './budget.service.js';
import {
  createTestApp,
  TEST_ACCOUNT_ID,
  TEST_CATEGORY_ID,
  TEST_LOAN_ACCOUNT_ID,
  TEST_ORG_ID,
  TEST_WORKSPACE_ID,
  type TestApp,
} from '../testing/test-app.js';

const user = bearerFor({ id: 'user-1', email: 'user@example.com', name: 'User One' });

const base = `/v1/budget/organizations/${TEST_ORG_ID}/workspaces/${TEST_WORKSPACE_ID}`;

const yesterday = () => new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);

describe('budget service', () => {
  let t: TestApp;

  const api = (method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string) =>
    request(t.http)[method](`${base}${path}`).set('authorization', user);

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  it('requires authentication', async () => {
    await request(t.http).get(`${base}/budgets?month=2026-12`).expect(401);
  });

  it('upserts budgets per scope and reports progress', async () => {
    // Pillar budget: needs spent 45_000 of fixture spending.
    const pillar = await api('put', '/budgets')
      .send({ month: '2026-12', scope: 'pillar', kakeiboPillar: 'needs', limitMinor: 50_000 })
      .expect(200);
    expect(pillar.body).toMatchObject({
      month: '2026-12',
      scope: 'pillar',
      kakeiboPillar: 'needs',
      limitMinor: 50_000,
    });

    // Overall budget.
    await api('put', '/budgets')
      .send({ month: '2026-12', scope: 'overall', limitMinor: 60_000 })
      .expect(200);

    // Category budget — validated against finance-service categories.
    const cat = await api('put', '/budgets')
      .send({
        month: '2026-12',
        scope: 'category',
        categoryId: TEST_CATEGORY_ID,
        limitMinor: 40_000,
      })
      .expect(200);
    expect(cat.body.categoryId).toBe(TEST_CATEGORY_ID);

    // Upsert same scope again updates rather than duplicating.
    await api('put', '/budgets')
      .send({ month: '2026-12', scope: 'overall', limitMinor: 70_000 })
      .expect(200);

    const progress = await api('get', '/budgets/progress?month=2026-12').expect(200);
    expect(progress.body).toHaveLength(3);
    const byScope = new Map<string, Record<string, unknown>>(
      progress.body.map((p: { budget: { scope: string } }) => [
        p.budget.scope,
        p as Record<string, unknown>,
      ]),
    );
    // Overall: 45_000 + 5_000 uncategorized = 50_000 spent of 70_000.
    expect(byScope.get('overall')).toMatchObject({ spentMinor: 50_000, remainingMinor: 20_000 });
    // Pillar needs: 45_000 of 50_000.
    expect(byScope.get('pillar')).toMatchObject({ spentMinor: 45_000, remainingMinor: 5_000 });
    // Category Groceries: 45_000 of 40_000 → overspent.
    expect(byScope.get('category')).toMatchObject({
      spentMinor: 45_000,
      remainingMinor: -5_000,
    });

    // Scope fields must match the scope.
    await api('put', '/budgets')
      .send({ month: '2026-12', scope: 'overall', kakeiboPillar: 'needs', limitMinor: 1 })
      .expect(400);
  });

  it('rejects a category budget for an unknown category', async () => {
    await api('put', '/budgets')
      .send({
        month: '2026-12',
        scope: 'category',
        categoryId: '66666666-6666-4666-8666-666666666666',
        limitMinor: 10_000,
      })
      .expect(404);
  });

  it('returns the kakeibo summary for the month', async () => {
    const res = await api('get', '/kakeibo?month=2026-12').expect(200);
    expect(res.body).toMatchObject({
      workspaceId: TEST_WORKSPACE_ID,
      month: '2026-12',
      currency: 'USD',
      incomeMinor: 300_000,
      savingsMinor: 250_000,
    });
    expect(res.body.pillars.needs).toEqual({ spentMinor: 45_000, budgetedMinor: 50_000 });
    expect(res.body.pillars.wants).toEqual({ spentMinor: 0, budgetedMinor: null });
  });

  it('deletes a budget by month and scope', async () => {
    await api('delete', '/budgets?month=2026-12&scope=overall').expect(200);
    const progress = await api('get', '/budgets/progress?month=2026-12').expect(200);
    expect(progress.body).toHaveLength(2);
    expect(progress.body.map((p: { budget: { scope: string } }) => p.budget.scope)).not.toContain(
      'overall',
    );
  });

  it('sets up a kakeibo month, copies pillar budgets forward and saves a reflection', async () => {
    // income 300_000 − fixed 120_000 − savings 60_000 = 120_000 available →
    // 30_000 per pillar, unexpected takes the remainder.
    const saved = await api('put', '/kakeibo/months')
      .send({
        month: '2027-03',
        incomeMinor: 300_000,
        fixedExpensesMinor: 120_000,
        savingsGoalMinor: 60_000,
        currency: 'USD',
        copyForwardMonths: 2,
      })
      .expect(200);
    expect(saved.body).toMatchObject({
      month: '2027-03',
      incomeMinor: 300_000,
      fixedExpensesMinor: 120_000,
      savingsGoalMinor: 60_000,
      isSetupComplete: true,
      isReflectionComplete: false,
    });

    // Pillar budgets written for the source month.
    const budgets = await api('get', '/budgets?month=2027-03').expect(200);
    const byPillar = new Map(
      budgets.body.map((b: { kakeiboPillar: string; limitMinor: number }) => [
        b.kakeiboPillar,
        b.limitMinor,
      ]),
    );
    expect(byPillar.get('needs')).toBe(30_000);
    expect(byPillar.get('unexpected')).toBe(30_000);

    // Copied forward to the next two months.
    const months = await api('get', '/kakeibo/months').expect(200);
    const copied = months.body.filter((m: { month: string }) =>
      ['2027-03', '2027-04', '2027-05'].includes(m.month),
    );
    expect(copied).toHaveLength(3);
    const future = await api('get', '/budgets?month=2027-05').expect(200);
    expect(future.body.filter((b: { scope: string }) => b.scope === 'pillar')).toHaveLength(4);

    // Reflection requires an existing setup row.
    await api('patch', '/kakeibo/months/2027-06').send({ reflectionNotes: 'x' }).expect(404);
    const reflected = await api('patch', '/kakeibo/months/2027-03')
      .send({ reflectionNotes: 'Cooked at home more', isReflectionComplete: true })
      .expect(200);
    expect(reflected.body).toMatchObject({
      reflectionNotes: 'Cooked at home more',
      isReflectionComplete: true,
    });

    // Re-running setup preserves the source month's reflection but resets copies.
    await api('put', '/kakeibo/months')
      .send({
        month: '2027-03',
        incomeMinor: 300_000,
        fixedExpensesMinor: 120_000,
        savingsGoalMinor: 60_000,
        copyForwardMonths: 0,
      })
      .expect(200);
    const after = await api('get', '/kakeibo/months').expect(200);
    expect(after.body.find((m: { month: string }) => m.month === '2027-03')).toMatchObject({
      reflectionNotes: 'Cooked at home more',
      isReflectionComplete: true,
    });
  });

  it('manages goals and emits goal_reached', async () => {
    const created = await api('post', '/goals')
      .send({ name: 'Emergency fund', targetMinor: 100_000, currency: 'USD' })
      .expect(201);
    expect(created.body).toMatchObject({
      name: 'Emergency fund',
      targetMinor: 100_000,
      savedMinor: 0,
      status: 'active',
    });
    const goalId = created.body.id as string;

    const funded = await api('patch', `/goals/${goalId}`).send({ savedMinor: 60_000 }).expect(200);
    expect(funded.body.status).toBe('active');

    const reached = await api('patch', `/goals/${goalId}`)
      .send({ savedMinor: 100_000 })
      .expect(200);
    expect(reached.body.status).toBe('reached');

    const done = t.events.ofType('budget.goal_reached');
    expect(done).toHaveLength(1);
    expect(done[0]!.payload).toMatchObject({
      organizationId: TEST_ORG_ID,
      workspaceId: TEST_WORKSPACE_ID,
      goalId,
      targetMinor: 100_000,
      currency: 'USD',
    });

    // Dropping below target reactivates the goal without a second event.
    await api('patch', `/goals/${goalId}`).send({ savedMinor: 50_000 }).expect(200);
    expect(t.events.ofType('budget.goal_reached')).toHaveLength(1);

    await api('delete', `/goals/${goalId}`).expect(200);
    const list = await api('get', '/goals').expect(200);
    expect(list.body.find((g: { id: string }) => g.id === goalId)).toBeUndefined();
  });

  it('validates recurring rules against finance accounts and categories', async () => {
    // Unknown account → 404.
    await api('post', '/recurring')
      .send({
        accountId: '77777777-7777-4777-8777-777777777777',
        type: 'expense',
        amountMinor: 1_000,
        frequency: 'monthly',
        nextRunOn: '2099-01-01',
      })
      .expect(404);

    // Unknown category → 404.
    await api('post', '/recurring')
      .send({
        accountId: TEST_ACCOUNT_ID,
        categoryId: '66666666-6666-4666-8666-666666666666',
        type: 'expense',
        amountMinor: 1_000,
        frequency: 'monthly',
        nextRunOn: '2099-01-01',
      })
      .expect(404);

    // Currency must match the account currency (USD).
    await api('post', '/recurring')
      .send({
        accountId: TEST_ACCOUNT_ID,
        type: 'expense',
        amountMinor: 1_000,
        currency: 'EUR',
        frequency: 'monthly',
        nextRunOn: '2099-01-01',
      })
      .expect(400);

    // Valid rule inherits the account currency and stores payee/notes.
    const created = await api('post', '/recurring')
      .send({
        accountId: TEST_ACCOUNT_ID,
        categoryId: TEST_CATEGORY_ID,
        type: 'expense',
        amountMinor: 4_999,
        payee: 'Landlord',
        notes: 'Monthly rent',
        frequency: 'monthly',
        nextRunOn: '2099-01-01',
      })
      .expect(201);
    expect(created.body).toMatchObject({
      accountId: TEST_ACCOUNT_ID,
      categoryId: TEST_CATEGORY_ID,
      type: 'expense',
      amountMinor: 4_999,
      currency: 'USD',
      frequency: 'monthly',
      nextRunOn: '2099-01-01',
      isActive: true,
    });
    expect(created.body.payee).toBe('Landlord');

    const list = await api('get', '/recurring').expect(200);
    expect(list.body).toHaveLength(1);

    // Pause deactivates; a second pause is idempotent via delete.
    const paused = await api('patch', `/recurring/${created.body.id}`)
      .send({ isActive: false })
      .expect(200);
    expect(paused.body.isActive).toBe(false);
    await api('delete', `/recurring/${created.body.id}`).expect(200);
  });

  it('materializes due recurring occurrences through finance-service', async () => {
    const created = await api('post', '/recurring')
      .send({
        accountId: TEST_ACCOUNT_ID,
        categoryId: TEST_CATEGORY_ID,
        type: 'expense',
        amountMinor: 2_500,
        payee: 'Gym',
        frequency: 'daily',
        nextRunOn: yesterday(),
      })
      .expect(201);

    const run = await api('post', '/recurring/run').expect(201);
    // Daily rule due yesterday also covers today → two occurrences.
    expect(run.body.generated).toBe(2);

    expect(t.createdTransactions).toHaveLength(2);
    const todayIso = new Date().toISOString().slice(0, 10);
    expect(t.createdTransactions[0]).toMatchObject({
      accountId: TEST_ACCOUNT_ID,
      categoryId: TEST_CATEGORY_ID,
      type: 'expense',
      amountMinor: 2_500,
      occurredOn: yesterday(),
      origin: 'recurring',
      payee: 'Gym',
    });
    expect(t.createdTransactions[1]).toMatchObject({ occurredOn: todayIso });

    // nextRunOn advanced past today → a second run generates nothing.
    const again = await api('post', '/recurring/run').expect(201);
    expect(again.body.generated).toBe(0);
    expect(t.createdTransactions).toHaveLength(2);

    await api('delete', `/recurring/${created.body.id}`).expect(200);
  });

  it('runs recurring rules for the scheduler via the service key', async () => {
    const created = await api('post', '/recurring')
      .send({
        accountId: TEST_ACCOUNT_ID,
        type: 'income',
        amountMinor: 10_000,
        frequency: 'daily',
        nextRunOn: yesterday(),
      })
      .expect(201);

    // The scheduler path has no user token — it resolves the workspace's org
    // internally and attributes transactions to the rule's creator.
    const service = t.app.get(BudgetService);
    const result = await service.runRecurringService(TEST_ORG_ID, TEST_WORKSPACE_ID);
    expect(result.generated).toBe(2);
    expect(t.createdTransactions).toHaveLength(4);
    expect(t.createdTransactions[2]).toMatchObject({
      type: 'income',
      amountMinor: 10_000,
      origin: 'recurring',
      createdBy: 'user-1',
    });

    await api('delete', `/recurring/${created.body.id}`).expect(200);
  });

  it('supports transfer rules and weekdays-only scheduling', async () => {
    // Transfer rules require a distinct destination account.
    await api('post', '/recurring')
      .send({
        accountId: TEST_ACCOUNT_ID,
        type: 'transfer',
        amountMinor: 1_000,
        frequency: 'monthly',
        nextRunOn: '2099-01-01',
      })
      .expect(400);
    await api('post', '/recurring')
      .send({
        accountId: TEST_ACCOUNT_ID,
        transferAccountId: TEST_ACCOUNT_ID,
        type: 'transfer',
        amountMinor: 1_000,
        frequency: 'monthly',
        nextRunOn: '2099-01-01',
      })
      .expect(400);

    const transfer = await api('post', '/recurring')
      .send({
        name: 'Sweep to loan',
        accountId: TEST_ACCOUNT_ID,
        transferAccountId: TEST_LOAN_ACCOUNT_ID,
        type: 'transfer',
        amountMinor: 5_000,
        frequency: 'daily',
        nextRunOn: yesterday(),
      })
      .expect(201);
    expect(transfer.body).toMatchObject({
      name: 'Sweep to loan',
      type: 'transfer',
      transferAccountId: TEST_LOAN_ACCOUNT_ID,
      categoryId: null,
    });

    const before = t.createdTransactions.length;
    const run = await api('post', '/recurring/run').expect(201);
    expect(run.body.generated).toBe(2);
    expect(t.createdTransactions.slice(before)).toEqual([
      expect.objectContaining({
        type: 'transfer',
        transferAccountId: TEST_LOAN_ACCOUNT_ID,
        categoryId: null,
        amountMinor: 5_000,
        origin: 'recurring',
      }),
      expect.objectContaining({
        type: 'transfer',
        occurredOn: new Date().toISOString().slice(0, 10),
      }),
    ]);
    await api('delete', `/recurring/${transfer.body.id}`).expect(200);

    // weekdaysOnly: a daily rule anchored on a past Saturday collapses the
    // weekend occurrences into weekday posts — no Saturday/Sunday dates and
    // no duplicate Mondays.
    const sat = new Date();
    let daysBack = (sat.getUTCDay() + 1) % 7; // days since Saturday (Sat → 0)
    if (daysBack === 0) daysBack = 7; // keep the anchor strictly in the past
    sat.setUTCDate(sat.getUTCDate() - daysBack);
    const saturday = sat.toISOString().slice(0, 10);
    const rule = await api('post', '/recurring')
      .send({
        accountId: TEST_ACCOUNT_ID,
        categoryId: TEST_CATEGORY_ID,
        type: 'expense',
        amountMinor: 700,
        frequency: 'daily',
        nextRunOn: saturday,
        weekdaysOnly: true,
      })
      .expect(201);

    const mark = t.createdTransactions.length;
    await api('post', '/recurring/run').expect(201);
    const posted = (
      t.createdTransactions.slice(mark) as { amountMinor: number; occurredOn: string }[]
    ).filter((tx) => tx.amountMinor === 700);
    expect(posted.length).toBeGreaterThan(0);
    const dates = posted.map((tx) => tx.occurredOn);
    expect(new Set(dates).size).toBe(dates.length);
    for (const date of dates) {
      const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
      expect(dow).toBeGreaterThanOrEqual(1);
      expect(dow).toBeLessThanOrEqual(5);
    }

    await api('delete', `/recurring/${rule.body.id}`).expect(200);
  });

  it('builds an amortizing loan schedule', async () => {
    // Rejects a non-loan account.
    await api('post', '/loans')
      .send({
        accountId: TEST_ACCOUNT_ID,
        name: 'Not a loan',
        principalMinor: 100_000,
        interestRateBps: 1_200,
        termMonths: 12,
        startDate: '2026-01-01',
      })
      .expect(400);

    const created = await api('post', '/loans')
      .send({
        accountId: TEST_LOAN_ACCOUNT_ID,
        name: 'Car loan',
        principalMinor: 120_000,
        interestRateBps: 1_200,
        termMonths: 12,
        startDate: '2026-01-01',
      })
      .expect(201);
    const loan = created.body;
    expect(loan).toMatchObject({
      accountId: TEST_LOAN_ACCOUNT_ID,
      name: 'Car loan',
      principalMinor: 120_000,
      interestRateBps: 1_200,
      termMonths: 12,
      currency: 'USD',
    });
    expect(loan.schedule).toHaveLength(12);
    // EMI > principal/term because interest is included.
    expect(loan.emiMinor).toBeGreaterThan(Math.round(120_000 / 12));
    // Installments are monthly from the start date.
    expect(loan.schedule[0].dueOn).toBe('2026-01-01');
    expect(loan.schedule[11].dueOn).toBe('2026-12-01');
    // Principal + interest components sum to the installment total.
    const first = loan.schedule[0];
    expect(first.principalMinor + first.interestMinor).toBe(first.totalMinor);
    expect(first.interestMinor).toBeGreaterThan(0);
    // Principal portions sum back to the loan amount.
    const principalSum = loan.schedule.reduce(
      (sum: number, e: { principalMinor: number }) => sum + e.principalMinor,
      0,
    );
    expect(principalSum).toBe(120_000);

    // One loan per account.
    await api('post', '/loans')
      .send({
        accountId: TEST_LOAN_ACCOUNT_ID,
        name: 'Duplicate',
        principalMinor: 1_000,
        interestRateBps: 0,
        termMonths: 1,
        startDate: '2026-01-01',
      })
      .expect(409);
  });

  it('marks installments paid and preserves them on schedule rebuild', async () => {
    const list = await api('get', '/loans').expect(200);
    const loan = list.body[0];
    expect(loan.schedule).toHaveLength(12);

    // Paying requires a funding account.
    await api('patch', `/loans/${loan.id}/installments/1`).send({ paid: true }).expect(400);

    const txCount = t.createdTransactions.length;
    const paid = await api('patch', `/loans/${loan.id}/installments/1`)
      .send({ paid: true, paidFromAccountId: TEST_ACCOUNT_ID, paidOn: '2026-01-05' })
      .expect(200);
    const entry = paid.body.schedule[0];
    expect(entry.paidAt).not.toBeNull();
    expect(entry.paidFromAccountId).toBe(TEST_ACCOUNT_ID);
    expect(entry.transactionId).not.toBeNull();

    // A transfer moved totalMinor from the funding account into the loan account.
    expect(t.createdTransactions).toHaveLength(txCount + 1);
    expect(t.createdTransactions[txCount]).toMatchObject({
      type: 'transfer',
      accountId: TEST_ACCOUNT_ID,
      transferAccountId: TEST_LOAN_ACCOUNT_ID,
      amountMinor: entry.totalMinor,
      occurredOn: '2026-01-05',
      origin: 'manual',
    });

    // Re-paying is idempotent — no second transaction.
    await api('patch', `/loans/${loan.id}/installments/1`)
      .send({ paid: true, paidFromAccountId: TEST_ACCOUNT_ID })
      .expect(200);
    expect(t.createdTransactions).toHaveLength(txCount + 1);

    // Unpaying deletes the ledger transaction and clears the payment fields.
    const unpaid = await api('patch', `/loans/${loan.id}/installments/1`)
      .send({ paid: false })
      .expect(200);
    expect(unpaid.body.schedule[0].paidAt).toBeNull();
    expect(unpaid.body.schedule[0].transactionId).toBeNull();
    expect(t.deletedTransactions).toEqual([entry.transactionId]);

    // Pay again for the rebuild check below.
    await api('patch', `/loans/${loan.id}/installments/1`)
      .send({ paid: true, paidFromAccountId: TEST_ACCOUNT_ID })
      .expect(200);

    // Doubling the term regenerates entries; installment 1 stays paid.
    const longer = await api('patch', `/loans/${loan.id}`).send({ termMonths: 24 }).expect(200);
    expect(longer.body.schedule).toHaveLength(24);
    expect(longer.body.schedule[0].paidAt).not.toBeNull();
    expect(longer.body.schedule[0].transactionId).not.toBeNull();
    expect(longer.body.schedule[23].paidAt).toBeNull();

    // Name-only updates keep the schedule untouched.
    const renamed = await api('patch', `/loans/${loan.id}`)
      .send({ name: 'Car loan refinanced' })
      .expect(200);
    expect(renamed.body.name).toBe('Car loan refinanced');
    expect(renamed.body.schedule).toHaveLength(24);

    await api('delete', `/loans/${loan.id}`).expect(200);
    await api('get', '/loans')
      .expect(200)
      .then((res) => expect(res.body).toHaveLength(0));
  });
});

describe('insights', () => {
  let t: TestApp;

  const api = (method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string) =>
    request(t.http)[method](`${base}${path}`).set('authorization', user);

  const spending = (month: string, incomeMinor: number, categories: unknown[]) => ({
    workspaceId: TEST_WORKSPACE_ID,
    month,
    currency: 'USD',
    incomeMinor,
    categories,
  });

  beforeAll(async () => {
    t = await createTestApp({
      spendingByMonth: {
        '2026-12': spending('2026-12', 300_000, [
          {
            categoryId: TEST_CATEGORY_ID,
            name: 'Groceries',
            kakeiboPillar: 'needs',
            spentMinor: 80_000,
          },
          { categoryId: null, name: 'Dining', kakeiboPillar: 'wants', spentMinor: 20_000 },
        ]),
        '2026-11': spending('2026-11', 300_000, [
          {
            categoryId: TEST_CATEGORY_ID,
            name: 'Groceries',
            kakeiboPillar: 'needs',
            spentMinor: 40_000,
          },
          { categoryId: null, name: 'Dining', kakeiboPillar: 'wants', spentMinor: 20_000 },
        ]),
      },
    });
    // Needs pillar budget below actual spend → pillar_overspend insight.
    await api('put', '/budgets')
      .send({ month: '2026-12', scope: 'pillar', kakeiboPillar: 'needs', limitMinor: 70_000 })
      .expect(200);
  });
  afterAll(() => t.close());

  it('returns deterministic month-over-month insights', async () => {
    const res = await api('get', '/insights?month=2026-12').expect(200);
    expect(res.body).toMatchObject({
      workspaceId: TEST_WORKSPACE_ID,
      month: '2026-12',
      currency: 'USD',
      incomeMinor: 300_000,
      totalSpentMinor: 100_000,
      savingsRateBps: 6667,
    });

    const kinds = res.body.items.map((i: { kind: string }) => i.kind);
    expect(kinds).toContain('top_category');
    expect(kinds).toContain('category_spike');
    expect(kinds).toContain('pillar_overspend');
    // Savings are positive and the rate is healthy → no savings_rate insight.
    expect(kinds).not.toContain('savings_rate');

    const spike = res.body.items.find((i: { kind: string }) => i.kind === 'category_spike');
    expect(spike).toMatchObject({ severity: 'warning', amountMinor: 40_000 });
    expect(spike.title).toContain('Groceries');

    const overspend = res.body.items.find((i: { kind: string }) => i.kind === 'pillar_overspend');
    expect(overspend).toMatchObject({ severity: 'warning', amountMinor: 10_000 });

    // Sorted by severity: warnings before info.
    const severities = res.body.items.map((i: { severity: string }) => i.severity);
    expect(severities.indexOf('info')).toBeGreaterThan(severities.lastIndexOf('warning'));
  });

  it('defaults to the current month when none is given', async () => {
    const res = await api('get', '/insights').expect(200);
    expect(res.body.month).toMatch(/^\d{4}-\d{2}$/);
    expect(Array.isArray(res.body.items)).toBe(true);
  });
});
