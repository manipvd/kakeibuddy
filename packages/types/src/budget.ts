import { z } from 'zod';
import { KAKEIBO_PILLARS } from './finance.js';

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM');

export const BUDGET_SCOPES = ['overall', 'pillar', 'category'] as const;
export type BudgetScope = (typeof BUDGET_SCOPES)[number];

export interface Budget {
  id: string;
  workspaceId: string;
  /** YYYY-MM the budget applies to. */
  month: string;
  scope: BudgetScope;
  /** Set when scope = 'category'. */
  categoryId: string | null;
  /** Set when scope = 'pillar'. */
  kakeiboPillar: (typeof KAKEIBO_PILLARS)[number] | null;
  limitMinor: number;
  currency: string;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetProgress {
  budget: Budget;
  spentMinor: number;
  remainingMinor: number;
  /** 0–1+, values over 1 mean overspent. */
  ratio: number;
}

export interface KakeiboSummary {
  workspaceId: string;
  month: string;
  currency: string;
  incomeMinor: number;
  pillars: Record<
    (typeof KAKEIBO_PILLARS)[number],
    { spentMinor: number; budgetedMinor: number | null }
  >;
  /** income − all expenses; negative means overspent. */
  savingsMinor: number;
}

export const GOAL_STATUSES = ['active', 'reached', 'archived'] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];

export interface Goal {
  id: string;
  workspaceId: string;
  name: string;
  targetMinor: number;
  savedMinor: number;
  currency: string;
  targetDate: string | null;
  linkedAccountId: string | null;
  status: GoalStatus;
  color: string;
  icon: string;
  createdAt: string;
  updatedAt: string;
}

export const RECURRENCE_FREQUENCIES = [
  'daily',
  'weekly',
  'biweekly',
  'monthly',
  'quarterly',
  'yearly',
] as const;
export type RecurrenceFrequency = (typeof RECURRENCE_FREQUENCIES)[number];

export interface RecurringRule {
  id: string;
  workspaceId: string;
  accountId: string;
  categoryId: string | null;
  type: 'expense' | 'income';
  amountMinor: number;
  currency: string;
  payee: string | null;
  notes: string | null;
  frequency: RecurrenceFrequency;
  /** ISO date of the next occurrence. */
  nextRunOn: string;
  endsOn: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LoanScheduleEntry {
  installmentNo: number;
  dueOn: string;
  principalMinor: number;
  interestMinor: number;
  totalMinor: number;
  paidAt: string | null;
  /** Account the payment was transferred from, when paid through the ledger. */
  paidFromAccountId: string | null;
  /** Finance transaction that recorded the payment, when paid through the ledger. */
  transactionId: string | null;
}

/** Account types that can carry a loan schedule. */
export const LOAN_ACCOUNT_TYPES = ['loan', 'credit_line', 'mortgage'] as const;
export type LoanAccountType = (typeof LOAN_ACCOUNT_TYPES)[number];

export interface Loan {
  id: string;
  workspaceId: string;
  accountId: string;
  name: string;
  principalMinor: number;
  /** Annual rate in basis points (1299 = 12.99%). */
  interestRateBps: number;
  termMonths: number;
  emiMinor: number;
  /** ISO date of the first installment. */
  startDate: string;
  currency: string;
  schedule: LoanScheduleEntry[];
  createdAt: string;
  updatedAt: string;
}

export const createLoanSchema = z.object({
  accountId: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  principalMinor: z.number().int().positive(),
  interestRateBps: z.number().int().nonnegative().max(100_000),
  termMonths: z.number().int().min(1).max(600),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export type CreateLoanInput = z.infer<typeof createLoanSchema>;

export const updateLoanSchema = createLoanSchema.partial();
export type UpdateLoanInput = z.infer<typeof updateLoanSchema>;

export const setInstallmentPaidSchema = z.object({
  paid: z.boolean(),
  /** Funding account for the payment transfer; required when marking an installment paid. */
  paidFromAccountId: z.string().uuid().optional(),
  /** ISO date the payment is recorded on; defaults to today. */
  paidOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});
export type SetInstallmentPaidInput = z.infer<typeof setInstallmentPaidSchema>;

export const upsertBudgetSchema = z
  .object({
    month,
    scope: z.enum(BUDGET_SCOPES),
    categoryId: z.string().uuid().nullish(),
    kakeiboPillar: z.enum(KAKEIBO_PILLARS).nullish(),
    limitMinor: z.number().int().positive(),
    currency: z
      .string()
      .regex(/^[A-Z]{3}$/)
      .optional(),
  })
  .refine((b) => (b.scope === 'category') === !!b.categoryId, {
    message: 'categoryId is required exactly when scope is category',
  })
  .refine((b) => (b.scope === 'pillar') === !!b.kakeiboPillar, {
    message: 'kakeiboPillar is required exactly when scope is pillar',
  });
export type UpsertBudgetInput = z.infer<typeof upsertBudgetSchema>;

export const deleteBudgetSchema = z
  .object({
    month,
    scope: z.enum(BUDGET_SCOPES),
    categoryId: z.string().uuid().nullish(),
    kakeiboPillar: z.enum(KAKEIBO_PILLARS).nullish(),
  })
  .refine((b) => (b.scope === 'category') === !!b.categoryId, {
    message: 'categoryId is required exactly when scope is category',
  })
  .refine((b) => (b.scope === 'pillar') === !!b.kakeiboPillar, {
    message: 'kakeiboPillar is required exactly when scope is pillar',
  });
export type DeleteBudgetInput = z.infer<typeof deleteBudgetSchema>;

export const createGoalSchema = z.object({
  name: z.string().trim().min(1).max(120),
  targetMinor: z.number().int().positive(),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .optional(),
  targetDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullish(),
  linkedAccountId: z.string().uuid().nullish(),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default('#0ea5e9'),
  icon: z.string().trim().min(1).max(60).default('target'),
});
export type CreateGoalInput = z.infer<typeof createGoalSchema>;

export const updateGoalSchema = createGoalSchema.partial().extend({
  /** Manual progress tracking in minor units; reaching target flips status to 'reached'. */
  savedMinor: z.number().int().nonnegative().optional(),
  status: z.enum(GOAL_STATUSES).optional(),
});
export type UpdateGoalInput = z.infer<typeof updateGoalSchema>;

export const createRecurringRuleSchema = z.object({
  accountId: z.string().uuid(),
  categoryId: z.string().uuid().nullish(),
  type: z.enum(['expense', 'income']),
  amountMinor: z.number().int().positive(),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .optional(),
  payee: z.string().trim().max(200).nullish(),
  notes: z.string().max(4000).nullish(),
  frequency: z.enum(RECURRENCE_FREQUENCIES),
  nextRunOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endsOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullish(),
});
export type CreateRecurringRuleInput = z.infer<typeof createRecurringRuleSchema>;

export const updateRecurringRuleSchema = createRecurringRuleSchema.partial().extend({
  isActive: z.boolean().optional(),
});
export type UpdateRecurringRuleInput = z.infer<typeof updateRecurringRuleSchema>;

export interface RunRecurringResult {
  generated: number;
}

// ------------------------------------------------------------------ insights

export const INSIGHT_KINDS = [
  'category_spike',
  'pillar_overspend',
  'budget_overspend',
  'savings_rate',
  'top_category',
] as const;
export type InsightKind = (typeof INSIGHT_KINDS)[number];

export const INSIGHT_SEVERITIES = ['info', 'warning', 'critical'] as const;
export type InsightSeverity = (typeof INSIGHT_SEVERITIES)[number];

/** A single deterministic spending insight for a workspace month. */
export interface InsightItem {
  kind: InsightKind;
  severity: InsightSeverity;
  /** Short headline, e.g. "Dining is up 64% vs last month". */
  title: string;
  /** One-line supporting detail. */
  detail: string;
  /** Relevant amount in minor units when applicable (overspend delta, spend total…). */
  amountMinor?: number;
}

export interface WorkspaceInsights {
  workspaceId: string;
  month: string;
  currency: string;
  incomeMinor: number;
  totalSpentMinor: number;
  /** Savings rate in basis points (10000 = 100%); null when there is no income. */
  savingsRateBps: number | null;
  items: InsightItem[];
}
