import { Inject, Injectable } from '@nestjs/common';
import { EventPublisher, PiiService } from '@kbuddy/service-kit';
import { AppError, ERROR_CODES } from '@kbuddy/utilities';
import type {
  Account,
  Budget,
  BudgetProgress,
  CreateTransactionInput,
  Goal,
  InsightItem,
  KakeiboMonth,
  KakeiboSummary,
  MonthSpending,
  RecurringRule,
  RecurrenceFrequency,
  WorkspaceInsights,
} from '@kbuddy/types';
import { KAKEIBO_PILLARS } from '@kbuddy/types';
import { AccessService, FinanceApi } from './access.service.js';
import { PrismaService } from '../prisma.service.js';
import type {
  Budget as BudgetRow,
  Goal as GoalRow,
  KakeiboMonth as KakeiboMonthRow,
  RecurringRule as RecurringRow,
} from '../generated/prisma/client.js';
import type {
  CreateGoalDto,
  CreateRecurringRuleDto,
  DeleteBudgetQueryDto,
  MonthQueryDto,
  UpdateGoalDto,
  UpdateKakeiboMonthDto,
  UpdateRecurringRuleDto,
  UpsertBudgetDto,
  UpsertKakeiboMonthDto,
} from './dto.js';

const emptyToNull = (value: string | null | undefined) =>
  typeof value === 'string' && value.trim() === '' ? null : (value ?? null);

const num = (value: bigint | number | null | undefined): number => Number(value ?? 0);
const day = (value: Date | null | undefined): string | null =>
  value ? value.toISOString().slice(0, 10) : null;

const toBudget = (row: BudgetRow): Budget => ({
  id: row.id,
  workspaceId: row.workspaceId,
  month: row.month,
  scope: row.scope as Budget['scope'],
  name: row.name,
  categoryId: row.categoryId,
  kakeiboPillar: (row.kakeiboPillar as Budget['kakeiboPillar']) ?? null,
  limitMinor: num(row.limitMinor),
  currency: row.currency,
  color: row.color,
  alertThresholdPct: row.alertThresholdPct,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

const toGoal = (row: GoalRow): Goal => ({
  id: row.id,
  workspaceId: row.workspaceId,
  name: row.name,
  targetMinor: num(row.targetMinor),
  savedMinor: num(row.savedMinor),
  currency: row.currency,
  targetDate: day(row.targetDate),
  linkedAccountId: row.linkedAccountId,
  status: row.status as Goal['status'],
  color: row.color,
  icon: row.icon,
  notes: row.notes,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

const toKakeiboMonth = (row: KakeiboMonthRow, pii: PiiService | null): KakeiboMonth => ({
  id: row.id,
  workspaceId: row.workspaceId,
  month: row.month,
  incomeMinor: num(row.incomeMinor),
  fixedExpensesMinor: num(row.fixedExpensesMinor),
  savingsGoalMinor: num(row.savingsGoalMinor),
  reflectionNotes: pii ? pii.decryptOrNull(row.reflectionNotes) : row.reflectionNotes,
  isSetupComplete: row.isSetupComplete,
  isReflectionComplete: row.isReflectionComplete,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

const toRecurring = (row: RecurringRow, pii: PiiService | null): RecurringRule => ({
  id: row.id,
  workspaceId: row.workspaceId,
  name: row.name,
  accountId: row.accountId,
  transferAccountId: row.transferAccountId,
  categoryId: row.categoryId,
  type: row.type as RecurringRule['type'],
  amountMinor: num(row.amountMinor),
  currency: row.currency,
  payee: pii ? pii.decryptOrNull(row.payee) : row.payee,
  notes: pii ? pii.decryptOrNull(row.notes) : row.notes,
  frequency: row.frequency as RecurringRule['frequency'],
  nextRunOn: day(row.nextRunOn)!,
  endsOn: day(row.endsOn),
  isActive: row.isActive,
  autopay: row.autopay,
  weekdaysOnly: row.weekdaysOnly,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

const scopeKey = (input: {
  scope: string;
  categoryId?: string | null;
  kakeiboPillar?: string | null;
}) =>
  input.scope === 'category'
    ? `category:${input.categoryId}`
    : input.scope === 'pillar'
      ? `pillar:${input.kakeiboPillar}`
      : 'overall';

/** Advances an ISO date by one recurrence step. */
export function addFrequency(date: Date, frequency: RecurrenceFrequency): Date {
  const next = new Date(date.getTime());
  switch (frequency) {
    case 'daily':
      next.setUTCDate(next.getUTCDate() + 1);
      break;
    case 'weekly':
      next.setUTCDate(next.getUTCDate() + 7);
      break;
    case 'biweekly':
      next.setUTCDate(next.getUTCDate() + 14);
      break;
    case 'monthly':
      next.setUTCMonth(next.getUTCMonth() + 1);
      break;
    case 'quarterly':
      next.setUTCMonth(next.getUTCMonth() + 3);
      break;
    case 'yearly':
      next.setUTCFullYear(next.getUTCFullYear() + 1);
      break;
  }
  return next;
}

export const today = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
};

export const currentMonth = () => today().toISOString().slice(0, 7);

/** Adds n months to a YYYY-MM string. */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1 + n, 1)).toISOString().slice(0, 7);
}

export function previousMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const date = new Date(Date.UTC(y!, m! - 2, 1));
  return date.toISOString().slice(0, 7);
}

const PILLAR_LABELS: Record<string, string> = {
  needs: 'Needs',
  wants: 'Wants',
  cultural: 'Cultural',
  unexpected: 'Unexpected',
};

/** Category identity for month-over-month comparison (uncategorized uses its name). */
const spendingKey = (c: { categoryId: string | null; name: string | null }) =>
  c.categoryId ?? `name:${c.name ?? 'uncategorized'}`;

@Injectable()
export class BudgetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly finance: FinanceApi,
    private readonly events: EventPublisher,
    @Inject(PiiService) private readonly pii: PiiService | null,
  ) {}

  private async requireWorkspace(orgId: string, workspaceId: string, accessToken: string) {
    await this.access.requireWorkspace(orgId, workspaceId, accessToken);
  }

  private async spending(
    orgId: string,
    workspaceId: string,
    accessToken: string,
    month: string,
  ): Promise<MonthSpending> {
    return this.finance.spending(orgId, workspaceId, accessToken, month);
  }

  // ------------------------------------------------------------------ budgets

  async listBudgets(
    orgId: string,
    workspaceId: string,
    accessToken: string,
    query: MonthQueryDto,
  ): Promise<Budget[]> {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    const rows = await this.prisma.budget.findMany({
      where: { workspaceId, month: query.month },
      orderBy: [{ scope: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map(toBudget);
  }

  /** Mirrors the zod refinements on the budget input schemas. */
  private assertScopeFields(input: {
    scope: string;
    categoryId?: string | null;
    kakeiboPillar?: string | null;
  }) {
    const valid =
      (input.scope === 'category' && !!input.categoryId && !input.kakeiboPillar) ||
      (input.scope === 'pillar' && !!input.kakeiboPillar && !input.categoryId) ||
      (input.scope === 'overall' && !input.categoryId && !input.kakeiboPillar);
    if (!valid) {
      throw AppError.badRequest(
        ERROR_CODES.VALIDATION_FAILED,
        'Scope fields must match the budget scope',
      );
    }
  }

  async upsertBudget(
    orgId: string,
    workspaceId: string,
    accessToken: string,
    input: UpsertBudgetDto,
  ): Promise<Budget> {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    this.assertScopeFields(input);
    if (input.scope === 'category') {
      // Category ids live in finance-service; validate through its API.
      const categories = await this.finance.categories(orgId, workspaceId, accessToken);
      if (!categories.some((c) => c.id === input.categoryId)) {
        throw AppError.notFound('Category');
      }
    }
    const key = scopeKey(input);
    const row = await this.prisma.budget.upsert({
      where: {
        workspaceId_month_scopeKey: { workspaceId, month: input.month, scopeKey: key },
      },
      create: {
        workspaceId,
        month: input.month,
        scope: input.scope,
        name: emptyToNull(input.name),
        scopeKey: key,
        categoryId: input.scope === 'category' ? (input.categoryId ?? null) : null,
        kakeiboPillar: input.scope === 'pillar' ? (input.kakeiboPillar ?? null) : null,
        limitMinor: BigInt(input.limitMinor),
        currency: input.currency ?? 'USD',
        color: input.color ?? '#0f766e',
        alertThresholdPct: input.alertThresholdPct ?? null,
      },
      update: {
        limitMinor: BigInt(input.limitMinor),
        ...(input.currency !== undefined && { currency: input.currency }),
        ...(input.name !== undefined && { name: emptyToNull(input.name) }),
        ...(input.color !== undefined && { color: input.color }),
        ...(input.alertThresholdPct !== undefined && {
          alertThresholdPct: input.alertThresholdPct,
        }),
      },
    });
    return toBudget(row);
  }

  async deleteBudget(
    orgId: string,
    workspaceId: string,
    accessToken: string,
    input: DeleteBudgetQueryDto,
  ): Promise<void> {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    this.assertScopeFields(input);
    await this.prisma.budget.deleteMany({
      where: { workspaceId, month: input.month, scopeKey: scopeKey(input) },
    });
  }

  private spentForBudget(budget: Budget, spending: MonthSpending): number {
    if (budget.scope === 'overall') {
      return spending.categories.reduce((sum, c) => sum + c.spentMinor, 0);
    }
    if (budget.scope === 'pillar') {
      return spending.categories
        .filter((c) => c.kakeiboPillar === budget.kakeiboPillar)
        .reduce((sum, c) => sum + c.spentMinor, 0);
    }
    return spending.categories.find((c) => c.categoryId === budget.categoryId)?.spentMinor ?? 0;
  }

  async budgetProgress(
    orgId: string,
    workspaceId: string,
    accessToken: string,
    query: MonthQueryDto,
  ): Promise<BudgetProgress[]> {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    const [budgets, spending] = await Promise.all([
      this.prisma.budget.findMany({
        where: { workspaceId, month: query.month },
        orderBy: { createdAt: 'asc' },
      }),
      this.spending(orgId, workspaceId, accessToken, query.month),
    ]);
    return budgets.map((row) => {
      const budget = toBudget(row);
      const spentMinor = this.spentForBudget(budget, spending);
      const remainingMinor = budget.limitMinor - spentMinor;
      return {
        budget,
        spentMinor,
        remainingMinor,
        ratio: budget.limitMinor > 0 ? spentMinor / budget.limitMinor : 0,
      };
    });
  }

  async kakeiboSummary(
    orgId: string,
    workspaceId: string,
    accessToken: string,
    query: MonthQueryDto,
  ): Promise<KakeiboSummary> {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    const [spending, pillarBudgets] = await Promise.all([
      this.spending(orgId, workspaceId, accessToken, query.month),
      this.prisma.budget.findMany({
        where: { workspaceId, month: query.month, scope: 'pillar' },
      }),
    ]);
    const budgeted = new Map<string, number>();
    for (const row of pillarBudgets) {
      if (!row.kakeiboPillar) continue;
      budgeted.set(row.kakeiboPillar, (budgeted.get(row.kakeiboPillar) ?? 0) + num(row.limitMinor));
    }
    const pillars = Object.fromEntries(
      KAKEIBO_PILLARS.map((pillar) => [
        pillar,
        {
          spentMinor: spending.categories
            .filter((c) => c.kakeiboPillar === pillar)
            .reduce((sum, c) => sum + c.spentMinor, 0),
          budgetedMinor: budgeted.get(pillar) ?? null,
        },
      ]),
    ) as KakeiboSummary['pillars'];
    const totalSpent = spending.categories.reduce((sum, c) => sum + c.spentMinor, 0);
    return {
      workspaceId,
      month: query.month,
      currency: spending.currency,
      incomeMinor: spending.incomeMinor,
      pillars,
      savingsMinor: spending.incomeMinor - totalSpent,
    };
  }

  // ------------------------------------------------------------ kakeibo months

  async listKakeiboMonths(
    orgId: string,
    workspaceId: string,
    accessToken: string,
  ): Promise<KakeiboMonth[]> {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    const rows = await this.prisma.kakeiboMonth.findMany({
      where: { workspaceId },
      orderBy: { month: 'desc' },
    });
    return rows.map((row) => toKakeiboMonth(row, this.pii));
  }

  /**
   * The kakeibo pillar split from the legacy setup wizard: whatever is left after
   * fixed costs and the savings goal is divided evenly across the four pillars,
   * with rounding remainder going to 'unexpected'. Non-positive shares skip (and
   * clear) that pillar's budget since limits must be positive.
   */
  private pillarShares(incomeMinor: number, fixedMinor: number, savingsMinor: number) {
    const available = incomeMinor - fixedMinor - savingsMinor;
    const share = Math.floor(available / KAKEIBO_PILLARS.length);
    const shares = Object.fromEntries(
      KAKEIBO_PILLARS.map((pillar) => [pillar, Math.max(0, share)]),
    ) as Record<(typeof KAKEIBO_PILLARS)[number], number>;
    shares.unexpected = Math.max(0, available - share * (KAKEIBO_PILLARS.length - 1));
    return shares;
  }

  async upsertKakeiboMonth(
    orgId: string,
    workspaceId: string,
    accessToken: string,
    input: UpsertKakeiboMonthDto,
  ): Promise<KakeiboMonth> {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(input.month)) {
      throw AppError.badRequest(ERROR_CODES.VALIDATION_FAILED, 'month must be YYYY-MM');
    }
    const copyForward = input.copyForwardMonths ?? 12;
    const shares = this.pillarShares(
      input.incomeMinor,
      input.fixedExpensesMinor,
      input.savingsGoalMinor,
    );

    // Currency: explicit input, else inherit from an existing budget that month,
    // else USD.
    let currency = input.currency;
    if (!currency) {
      const existing = await this.prisma.budget.findFirst({
        where: { workspaceId, month: input.month },
        select: { currency: true },
      });
      currency = existing?.currency ?? 'USD';
    }

    const months = [input.month];
    for (let i = 1; i <= copyForward; i += 1) months.push(addMonths(input.month, i));

    await this.prisma.$transaction(async (tx) => {
      for (const target of months) {
        const isFirst = target === input.month;
        await tx.kakeiboMonth.upsert({
          where: { workspaceId_month: { workspaceId, month: target } },
          create: {
            workspaceId,
            month: target,
            incomeMinor: BigInt(input.incomeMinor),
            fixedExpensesMinor: BigInt(input.fixedExpensesMinor),
            savingsGoalMinor: BigInt(input.savingsGoalMinor),
          },
          update: {
            incomeMinor: BigInt(input.incomeMinor),
            fixedExpensesMinor: BigInt(input.fixedExpensesMinor),
            savingsGoalMinor: BigInt(input.savingsGoalMinor),
            isSetupComplete: true,
            // Copied months restart the reflection cycle; the source month keeps its own.
            ...(isFirst
              ? {}
              : {
                  reflectionNotes: null,
                  isReflectionComplete: false,
                }),
          },
        });
        for (const pillar of KAKEIBO_PILLARS) {
          const limit = shares[pillar];
          const key = `pillar:${pillar}`;
          if (limit > 0) {
            await tx.budget.upsert({
              where: { workspaceId_month_scopeKey: { workspaceId, month: target, scopeKey: key } },
              create: {
                workspaceId,
                month: target,
                scope: 'pillar',
                scopeKey: key,
                kakeiboPillar: pillar,
                limitMinor: BigInt(limit),
                currency,
              },
              update: { limitMinor: BigInt(limit), currency },
            });
          } else {
            // A re-setup with less available money must not leave stale pillar budgets.
            await tx.budget.deleteMany({
              where: { workspaceId, month: target, scopeKey: key },
            });
          }
        }
      }
    });
    const row = await this.prisma.kakeiboMonth.findUniqueOrThrow({
      where: { workspaceId_month: { workspaceId, month: input.month } },
    });
    return toKakeiboMonth(row, this.pii);
  }

  async updateKakeiboMonth(
    orgId: string,
    workspaceId: string,
    month: string,
    accessToken: string,
    input: UpdateKakeiboMonthDto,
  ): Promise<KakeiboMonth> {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      throw AppError.badRequest(ERROR_CODES.VALIDATION_FAILED, 'month must be YYYY-MM');
    }
    const existing = await this.prisma.kakeiboMonth.findUnique({
      where: { workspaceId_month: { workspaceId, month } },
    });
    if (!existing) throw AppError.notFound('Kakeibo month');

    const row = await this.prisma.kakeiboMonth.update({
      where: { id: existing.id },
      data: {
        ...(input.reflectionNotes !== undefined && {
          reflectionNotes: this.pii
            ? this.pii.encryptOrNull(emptyToNull(input.reflectionNotes) ?? undefined)
            : emptyToNull(input.reflectionNotes),
        }),
        ...(input.isReflectionComplete !== undefined && {
          isReflectionComplete: input.isReflectionComplete,
        }),
      },
    });
    return toKakeiboMonth(row, this.pii);
  }

  // ----------------------------------------------------------------- insights

  /**
   * Deterministic spending insights for a month: category spikes vs the previous
   * month, pillar/budget overspend, savings rate and the top category. Rule-based
   * for now — an LLM pass can rank/enrich these later behind the same contract.
   */
  async insights(
    orgId: string,
    workspaceId: string,
    accessToken: string,
    month: string,
  ): Promise<WorkspaceInsights> {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    const prevMonth = previousMonth(month);
    const [current, previous, pillarBudgets, overallBudgets] = await Promise.all([
      this.spending(orgId, workspaceId, accessToken, month),
      this.spending(orgId, workspaceId, accessToken, prevMonth),
      this.prisma.budget.findMany({
        where: { workspaceId, month, scope: 'pillar' },
      }),
      this.prisma.budget.findMany({
        where: { workspaceId, month, scope: 'overall' },
      }),
    ]);

    const items: InsightItem[] = [];
    const totalSpent = current.categories.reduce((sum, c) => sum + c.spentMinor, 0);
    const savings = current.incomeMinor - totalSpent;
    const savingsRateBps =
      current.incomeMinor > 0 ? Math.round((savings / current.incomeMinor) * 10_000) : null;

    // Savings rate.
    if (current.incomeMinor > 0 && savings < 0) {
      items.push({
        kind: 'savings_rate',
        severity: 'critical',
        title: 'Spending exceeds income',
        detail: `You spent ${totalSpent} against ${current.incomeMinor} of income this month.`,
        amountMinor: -savings,
      });
    } else if (savingsRateBps !== null && savingsRateBps < 1000) {
      items.push({
        kind: 'savings_rate',
        severity: 'info',
        title: 'Low savings rate',
        detail: `Only ${Math.round(savingsRateBps / 100)}% of income was saved this month.`,
      });
    }

    // Top category.
    const top = current.categories.reduce<(typeof current.categories)[number] | null>(
      (best, c) => (c.spentMinor > (best?.spentMinor ?? 0) ? c : best),
      null,
    );
    if (top && top.spentMinor > 0) {
      const share = totalSpent > 0 ? Math.round((top.spentMinor / totalSpent) * 100) : 0;
      items.push({
        kind: 'top_category',
        severity: 'info',
        title: `${top.name ?? 'Uncategorized'} is your biggest expense`,
        detail: `${share}% of this month's spending (${top.spentMinor} minor units).`,
        amountMinor: top.spentMinor,
      });
    }

    // Category spikes vs previous month.
    const prevByKey = new Map(previous.categories.map((c) => [spendingKey(c), c.spentMinor]));
    const spikes = current.categories
      .map((c) => {
        const prev = prevByKey.get(spendingKey(c)) ?? 0;
        const delta = c.spentMinor - prev;
        return { c, prev, delta };
      })
      .filter(({ c, prev, delta }) => prev > 0 && c.spentMinor >= prev * 1.5 && delta >= 5000)
      .sort((a, b) => b.delta - a.delta)
      .slice(0, 3);
    for (const { c, prev, delta } of spikes) {
      const pct = Math.round(((c.spentMinor - prev) / prev) * 100);
      items.push({
        kind: 'category_spike',
        severity: 'warning',
        title: `${c.name ?? 'Uncategorized'} is up ${pct}%`,
        detail: `Spent ${c.spentMinor} this month vs ${prev} last month.`,
        amountMinor: delta,
      });
    }

    // Pillar + overall budget overspend.
    const pillarSpent = new Map<string, number>();
    for (const c of current.categories) {
      if (!c.kakeiboPillar) continue;
      pillarSpent.set(c.kakeiboPillar, (pillarSpent.get(c.kakeiboPillar) ?? 0) + c.spentMinor);
    }
    const pillarBudgeted = new Map<string, number>();
    for (const row of pillarBudgets) {
      if (!row.kakeiboPillar) continue;
      pillarBudgeted.set(
        row.kakeiboPillar,
        (pillarBudgeted.get(row.kakeiboPillar) ?? 0) + num(row.limitMinor),
      );
    }
    for (const [pillar, budgeted] of pillarBudgeted) {
      const spent = pillarSpent.get(pillar) ?? 0;
      if (spent > budgeted) {
        items.push({
          kind: 'pillar_overspend',
          severity: 'warning',
          title: `${PILLAR_LABELS[pillar] ?? pillar} pillar is over budget`,
          detail: `Spent ${spent} against a budget of ${budgeted}.`,
          amountMinor: spent - budgeted,
        });
      }
    }
    for (const row of overallBudgets) {
      const limit = num(row.limitMinor);
      if (limit > 0 && totalSpent > limit) {
        items.push({
          kind: 'budget_overspend',
          severity: 'critical',
          title: 'Overall budget exceeded',
          detail: `Spent ${totalSpent} against an overall budget of ${limit}.`,
          amountMinor: totalSpent - limit,
        });
      }
    }

    const rank = { critical: 0, warning: 1, info: 2 } as const;
    items.sort((a, b) => rank[a.severity] - rank[b.severity]);

    return {
      workspaceId,
      month,
      currency: current.currency,
      incomeMinor: current.incomeMinor,
      totalSpentMinor: totalSpent,
      savingsRateBps,
      items,
    };
  }

  // -------------------------------------------------------------------- goals

  async listGoals(orgId: string, workspaceId: string, accessToken: string): Promise<Goal[]> {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    const rows = await this.prisma.goal.findMany({
      where: { workspaceId, status: { not: 'archived' } },
      orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map(toGoal);
  }

  async createGoal(
    orgId: string,
    workspaceId: string,
    accessToken: string,
    input: CreateGoalDto,
  ): Promise<Goal> {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    const row = await this.prisma.goal.create({
      data: {
        workspaceId,
        name: input.name,
        targetMinor: BigInt(input.targetMinor),
        currency: input.currency ?? 'USD',
        targetDate: input.targetDate ? new Date(`${input.targetDate}T00:00:00.000Z`) : null,
        linkedAccountId: input.linkedAccountId ?? null,
        color: input.color ?? '#0f766e',
        icon: input.icon ?? 'target',
        notes: emptyToNull(input.notes),
      },
    });
    return toGoal(row);
  }

  async updateGoal(
    orgId: string,
    workspaceId: string,
    goalId: string,
    accessToken: string,
    correlationId: string | undefined,
    input: UpdateGoalDto,
  ): Promise<Goal> {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    const existing = await this.prisma.goal.findFirst({ where: { id: goalId, workspaceId } });
    if (!existing) throw AppError.notFound('Goal');

    const savedMinor =
      input.savedMinor !== undefined ? BigInt(input.savedMinor) : existing.savedMinor;
    const targetMinor =
      input.targetMinor !== undefined ? BigInt(input.targetMinor) : existing.targetMinor;
    // Reaching the target marks the goal reached unless the caller overrides status.
    const status =
      input.status ??
      (savedMinor >= targetMinor && targetMinor > 0n
        ? 'reached'
        : existing.status === 'reached' && savedMinor < targetMinor
          ? 'active'
          : existing.status);

    const row = await this.prisma.goal.update({
      where: { id: goalId },
      data: {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.targetMinor !== undefined && { targetMinor }),
        ...(input.savedMinor !== undefined && { savedMinor }),
        ...(input.targetDate !== undefined && {
          targetDate: input.targetDate ? new Date(`${input.targetDate}T00:00:00.000Z`) : null,
        }),
        ...(input.linkedAccountId !== undefined && {
          linkedAccountId: input.linkedAccountId,
        }),
        ...(input.color !== undefined && { color: input.color }),
        ...(input.icon !== undefined && { icon: input.icon }),
        ...(input.notes !== undefined && { notes: emptyToNull(input.notes) }),
        ...(input.currency !== undefined && { currency: input.currency }),
        status: status as GoalRow['status'],
      },
    });

    if (status === 'reached' && existing.status !== 'reached') {
      await this.events.publish(
        'budget.goal_reached',
        {
          organizationId: orgId,
          workspaceId,
          goalId: row.id,
          targetMinor: num(row.targetMinor),
          currency: row.currency,
        },
        correlationId,
      );
    }
    return toGoal(row);
  }

  async deleteGoal(orgId: string, workspaceId: string, goalId: string, accessToken: string) {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    const existing = await this.prisma.goal.findFirst({ where: { id: goalId, workspaceId } });
    if (!existing) throw AppError.notFound('Goal');
    await this.prisma.goal.update({
      where: { id: goalId },
      data: { status: 'archived' },
    });
  }

  // --------------------------------------------------------------- recurring

  async listRecurring(
    orgId: string,
    workspaceId: string,
    accessToken: string,
  ): Promise<RecurringRule[]> {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    const rows = await this.prisma.recurringRule.findMany({
      where: { workspaceId },
      orderBy: [{ isActive: 'desc' }, { nextRunOn: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map((row) => toRecurring(row, this.pii));
  }

  /** Validates the account against finance-service and resolves the currency default. */
  private async validateRecurringAccount(
    orgId: string,
    workspaceId: string,
    accessToken: string,
    input: { accountId: string; currency?: string },
  ): Promise<Account> {
    const accounts = await this.finance.accounts(orgId, workspaceId, accessToken);
    const account = accounts.find((a) => a.id === input.accountId && a.isActive);
    if (!account) throw AppError.notFound('Account');
    if (input.currency && input.currency !== account.currency) {
      throw AppError.badRequest(
        ERROR_CODES.VALIDATION_FAILED,
        'Currency must match the account currency',
      );
    }
    return account;
  }

  /** Category must exist and its type must fit the recurring direction. */
  private async requireRecurringCategory(
    orgId: string,
    workspaceId: string,
    accessToken: string,
    categoryId: string | null | undefined,
    type: 'expense' | 'income' | 'transfer',
  ) {
    if (!categoryId) return;
    const categories = await this.finance.categories(orgId, workspaceId, accessToken);
    const category = categories.find((c) => c.id === categoryId && c.isActive);
    if (!category) throw AppError.notFound('Category');
    if (category.type !== type) {
      throw AppError.badRequest(
        ERROR_CODES.VALIDATION_FAILED,
        `Category "${category.name}" is a ${category.type} category`,
      );
    }
  }

  /** Validates a transfer counterpart: exists, differs from source, same currency. */
  private async requireTransferAccount(
    orgId: string,
    workspaceId: string,
    accessToken: string,
    source: Account,
    transferAccountId: string,
  ): Promise<Account> {
    const accounts = await this.finance.accounts(orgId, workspaceId, accessToken);
    const target = accounts.find((a) => a.id === transferAccountId && a.isActive);
    if (!target) throw AppError.notFound('Transfer account');
    if (target.id === source.id) {
      throw AppError.badRequest(
        ERROR_CODES.VALIDATION_FAILED,
        'Transfer destination must differ from the source account',
      );
    }
    if (target.currency !== source.currency) {
      throw AppError.badRequest(
        ERROR_CODES.VALIDATION_FAILED,
        'Transfer accounts must share a currency',
      );
    }
    return target;
  }

  async createRecurring(
    orgId: string,
    workspaceId: string,
    accessToken: string,
    createdBy: string,
    input: CreateRecurringRuleDto,
  ): Promise<RecurringRule> {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    const account = await this.validateRecurringAccount(orgId, workspaceId, accessToken, input);
    if (input.type === 'transfer') {
      if (!input.transferAccountId) {
        throw AppError.badRequest(
          ERROR_CODES.VALIDATION_FAILED,
          'Transfer rules require a destination account',
        );
      }
      await this.requireTransferAccount(
        orgId,
        workspaceId,
        accessToken,
        account,
        input.transferAccountId,
      );
    }
    await this.requireRecurringCategory(
      orgId,
      workspaceId,
      accessToken,
      input.type === 'transfer' ? null : input.categoryId,
      input.type,
    );
    const row = await this.prisma.recurringRule.create({
      data: {
        workspaceId,
        createdBy,
        name: emptyToNull(input.name),
        accountId: input.accountId,
        transferAccountId: input.type === 'transfer' ? (input.transferAccountId ?? null) : null,
        categoryId: input.type === 'transfer' ? null : (input.categoryId ?? null),
        type: input.type,
        amountMinor: BigInt(input.amountMinor),
        currency: input.currency ?? account.currency,
        payee: this.pii?.encryptOrNull(emptyToNull(input.payee)) ?? emptyToNull(input.payee),
        notes: this.pii?.encryptOrNull(emptyToNull(input.notes)) ?? emptyToNull(input.notes),
        frequency: input.frequency,
        nextRunOn: new Date(`${input.nextRunOn}T00:00:00.000Z`),
        endsOn: input.endsOn ? new Date(`${input.endsOn}T00:00:00.000Z`) : null,
        autopay: input.autopay ?? false,
        weekdaysOnly: input.weekdaysOnly ?? false,
      },
    });
    return toRecurring(row, this.pii);
  }

  async updateRecurring(
    orgId: string,
    workspaceId: string,
    ruleId: string,
    accessToken: string,
    input: UpdateRecurringRuleDto,
  ): Promise<RecurringRule> {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    const existing = await this.prisma.recurringRule.findFirst({
      where: { id: ruleId, workspaceId },
    });
    if (!existing) throw AppError.notFound('Recurring rule');

    const accountId = input.accountId ?? existing.accountId;
    const type = input.type ?? (existing.type as RecurringRule['type']);
    const categoryId = input.categoryId !== undefined ? input.categoryId : existing.categoryId;
    const account = await this.validateRecurringAccount(orgId, workspaceId, accessToken, {
      accountId,
      currency: input.currency,
    });
    const transferAccountId =
      input.transferAccountId !== undefined ? input.transferAccountId : existing.transferAccountId;
    if (type === 'transfer') {
      if (!transferAccountId) {
        throw AppError.badRequest(
          ERROR_CODES.VALIDATION_FAILED,
          'Transfer rules require a destination account',
        );
      }
      await this.requireTransferAccount(
        orgId,
        workspaceId,
        accessToken,
        account,
        transferAccountId,
      );
    }
    await this.requireRecurringCategory(
      orgId,
      workspaceId,
      accessToken,
      type === 'transfer' ? null : categoryId,
      type,
    );

    const row = await this.prisma.recurringRule.update({
      where: { id: ruleId },
      data: {
        ...(input.name !== undefined && { name: emptyToNull(input.name) }),
        ...(input.accountId !== undefined && { accountId }),
        ...(input.transferAccountId !== undefined || input.type !== undefined
          ? { transferAccountId: type === 'transfer' ? transferAccountId : null }
          : {}),
        ...(input.categoryId !== undefined || type === 'transfer'
          ? { categoryId: type === 'transfer' ? null : input.categoryId }
          : {}),
        ...(input.type !== undefined && { type: input.type }),
        ...(input.amountMinor !== undefined && { amountMinor: BigInt(input.amountMinor) }),
        currency: input.currency ?? account.currency,
        ...(input.payee !== undefined && {
          payee: this.pii?.encryptOrNull(emptyToNull(input.payee)) ?? emptyToNull(input.payee),
        }),
        ...(input.notes !== undefined && {
          notes: this.pii?.encryptOrNull(emptyToNull(input.notes)) ?? emptyToNull(input.notes),
        }),
        ...(input.frequency !== undefined && { frequency: input.frequency }),
        ...(input.nextRunOn !== undefined && {
          nextRunOn: new Date(`${input.nextRunOn}T00:00:00.000Z`),
        }),
        ...(input.endsOn !== undefined && {
          endsOn: input.endsOn ? new Date(`${input.endsOn}T00:00:00.000Z`) : null,
        }),
        ...(input.isActive !== undefined && { isActive: input.isActive }),
        ...(input.autopay !== undefined && { autopay: input.autopay }),
        ...(input.weekdaysOnly !== undefined && { weekdaysOnly: input.weekdaysOnly }),
      },
    });
    return toRecurring(row, this.pii);
  }

  async deleteRecurring(orgId: string, workspaceId: string, ruleId: string, accessToken: string) {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    const existing = await this.prisma.recurringRule.findFirst({
      where: { id: ruleId, workspaceId },
    });
    if (!existing) throw AppError.notFound('Recurring rule');
    await this.prisma.recurringRule.update({
      where: { id: ruleId },
      data: { isActive: false },
    });
  }

  /**
   * Materializes every due occurrence of active rules through finance-service.
   * Manual/scheduler trigger — rules advance `nextRunOn` past today (or `endsOn`).
   */
  async runRecurring(
    orgId: string,
    workspaceId: string,
    accessToken: string,
  ): Promise<{ generated: number }> {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    return this.materializeDue(orgId, workspaceId, (input) =>
      this.finance.createTransaction(orgId, workspaceId, accessToken, input),
    );
  }

  /**
   * Scheduler variant — no user token; transactions are created through finance-service's
   * internal endpoint and attributed to the rule's creator.
   */
  async runRecurringService(orgId: string, workspaceId: string): Promise<{ generated: number }> {
    return this.materializeDue(orgId, workspaceId, (input, rule) =>
      this.finance.createTransactionService(orgId, workspaceId, input, rule.createdBy ?? 'service'),
    );
  }

  private async materializeDue(
    orgId: string,
    workspaceId: string,
    createTransaction: (input: CreateTransactionInput, rule: RecurringRow) => Promise<unknown>,
  ): Promise<{ generated: number }> {
    const rules = await this.prisma.recurringRule.findMany({
      where: { workspaceId, isActive: true, nextRunOn: { lte: today() } },
      orderBy: { nextRunOn: 'asc' },
    });
    let generated = 0;
    for (const rule of rules) {
      let nextRunOn = rule.nextRunOn;
      // Safety cap: never materialize more than 100 occurrences per rule per run.
      for (let i = 0; i < 100; i++) {
        if (nextRunOn.getTime() > today().getTime()) break;
        if (rule.endsOn && nextRunOn.getTime() > rule.endsOn.getTime()) {
          nextRunOn = rule.endsOn;
          break;
        }
        // weekdaysOnly: defer weekend occurrences to the following Monday so a
        // daily rule posts once on Monday rather than three times.
        if (rule.weekdaysOnly) {
          const dow = nextRunOn.getUTCDay();
          if (dow === 0 || dow === 6) {
            const shifted = new Date(nextRunOn);
            shifted.setUTCDate(shifted.getUTCDate() + (dow === 0 ? 1 : 2));
            nextRunOn = shifted;
            continue;
          }
        }
        const occurredOn = nextRunOn.toISOString().slice(0, 10);
        const input: CreateTransactionInput = {
          accountId: rule.accountId,
          transferAccountId: rule.type === 'transfer' ? rule.transferAccountId : null,
          categoryId: rule.type === 'transfer' ? null : rule.categoryId,
          type: rule.type as CreateTransactionInput['type'],
          amountMinor: num(rule.amountMinor),
          currency: rule.currency,
          occurredOn,
          payee: this.pii ? this.pii.decryptOrNull(rule.payee) : rule.payee,
          notes: this.pii ? this.pii.decryptOrNull(rule.notes) : rule.notes,
          origin: 'recurring',
        };
        await createTransaction(input, rule);
        generated += 1;
        nextRunOn = addFrequency(nextRunOn, rule.frequency as RecurrenceFrequency);
      }
      await this.prisma.recurringRule.update({
        where: { id: rule.id },
        data: { nextRunOn },
      });
    }
    return { generated };
  }
}
