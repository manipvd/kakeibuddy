import { z } from 'zod';

export const ACCOUNT_TYPES = [
  'cash',
  'wallet',
  'checking',
  'savings',
  'credit_card',
  'debit_card',
  'prepaid_card',
  'digital_wallet',
  'investment',
  'fixed_deposit',
  'recurring_deposit',
  'retirement',
  'crypto',
  'loan',
  'credit_line',
  'mortgage',
  'real_estate',
  'provident_fund',
  'bnpl',
  'foreign_currency',
  'joint',
  'business',
  'other',
] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const CATEGORY_TYPES = ['expense', 'income', 'transfer'] as const;
export type CategoryType = (typeof CATEGORY_TYPES)[number];

export const KAKEIBO_PILLARS = ['needs', 'wants', 'cultural', 'unexpected'] as const;
export type KakeiboPillar = (typeof KAKEIBO_PILLARS)[number];

export const TRANSACTION_TYPES = [
  'expense',
  'income',
  'transfer',
  'refund',
  'savings',
  'investment',
] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

/** How a transaction ended up on a trip: date-matched, picked by the user, or deliberately excluded. */
export const TRIP_ASSIGNMENTS = ['auto', 'manual', 'exempted'] as const;
export type TripAssignment = (typeof TRIP_ASSIGNMENTS)[number];

/** A person travelling with the user — used for bill-split context on the trip. */
export interface TripPerson {
  id: string;
  name: string;
  avatarColor?: string;
  contactPhone?: string;
}

export interface Trip {
  id: string;
  workspaceId: string;
  name: string;
  /** Emoji or short label shown on the trip badge. */
  icon: string | null;
  /** ISO dates (YYYY-MM-DD), server-local calendar days. */
  startDate: string;
  endDate: string;
  budgetMinor: number | null;
  currency: string | null;
  color: string;
  notes: string | null;
  people: TripPerson[];
  createdAt: string;
  updatedAt: string;
}

/** Derived lifecycle state — computed from dates, never stored. */
export type TripStatus = 'upcoming' | 'active' | 'completed';

export function tripStatus(trip: Pick<Trip, 'startDate' | 'endDate'>, today: string): TripStatus {
  if (today < trip.startDate) return 'upcoming';
  if (today > trip.endDate) return 'completed';
  return 'active';
}

/** Spend rollup for one trip — powers the trip detail screen. */
export interface TripSummary {
  tripId: string;
  /** Net spend (expenses − refunds) per currency; exempted/excluded transactions are skipped. */
  spentByCurrency: { currency: string; spentMinor: number }[];
  transactionCount: number;
  /** Expense totals per category, split-aware, sorted desc. */
  categories: { categoryId: string | null; name: string | null; spentMinor: number }[];
}

export interface Account {
  id: string;
  workspaceId: string;
  name: string;
  type: AccountType;
  institution: string | null;
  /** Minor units (cents). Current cached balance; the ledger is the source of truth. */
  balanceMinor: number;
  /** ISO 4217 currency code. */
  currency: string;
  creditLimitMinor: number | null;
  interestRateBps: number | null;
  color: string;
  icon: string;
  notes: string | null;
  includeInNetWorth: boolean;
  excludeFromStats: boolean;
  isActive: boolean;
  sortOrder: number;
  /** Account number; stored encrypted at rest, decrypted on read. */
  accountNumber: string | null;
  isJoint: boolean;
  /** Loan accounts: total sanctioned/borrowed amount in minor units. */
  totalLoanAmountMinor: number | null;
  /** Day of month (1-31) a card/loan payment is due. */
  paymentDueDay: number | null;
  /** FD/RD maturity date (ISO YYYY-MM-DD). */
  maturityDate: string | null;
  /** RD/recurring-investment monthly contribution in minor units. */
  monthlyContributionMinor: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  /** Null for system-seeded categories shared by all workspaces. */
  workspaceId: string | null;
  name: string;
  type: CategoryType;
  parentId: string | null;
  icon: string;
  color: string;
  kakeiboPillar: KakeiboPillar | null;
  isSystem: boolean;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface Transaction {
  id: string;
  workspaceId: string;
  accountId: string;
  /** For transfers: the counterpart account. Null otherwise. */
  transferAccountId: string | null;
  categoryId: string | null;
  type: TransactionType;
  /** Minor units, always positive; direction comes from `type`. */
  amountMinor: number;
  currency: string;
  /** ISO date (server-local calendar day the transaction belongs to). */
  occurredOn: string;
  payee: string | null;
  notes: string | null;
  /** Set when created by capture (OCR/SMS import) rather than a user. */
  origin: 'manual' | 'capture' | 'recurring' | 'import';
  /** Free-form labels for filtering/grouping (e.g. "reimbursable", "business"). */
  labels: string[];
  /** Budget-service goal this transaction contributes to, when set. */
  goalId: string | null;
  /** Trip this transaction is counted toward, when set. */
  tripId: string | null;
  /** How the trip link was made — 'exempted' rows keep tripId but don't count toward the trip. */
  tripAssignment: TripAssignment | null;
  /** Category-level breakdown for split transactions; empty otherwise. */
  splits: TransactionSplit[];
  /** Itemized receipt lines for expense/refund transactions. */
  expenseItems: ExpenseItem[];
  /** Receipt image metadata (no image data — see the receipts endpoint). */
  receipts: ReceiptRef[];
  /** Manually marked as reviewed (e.g. after reconciling against a statement). */
  isReviewed: boolean;
  /** Excluded from spending stats, budgets and insights; balance still applies. */
  excludeFromStats: boolean;
  /** True when a bill split exists for this transaction. */
  hasBillSplit: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionSplit {
  id: string;
  transactionId: string;
  categoryId: string;
  amountMinor: number;
  notes: string | null;
}

/** Receipt line item (e.g. "Coffee ×2") — informational, does not drive balances. */
export interface ExpenseItem {
  name: string;
  priceMinor: number;
  quantity: number;
}

/** A receipt image uploaded with a transaction. `dataUrl` is write-only input. */
export interface ReceiptImage {
  fileName: string;
  mimeType: string;
  dataUrl: string;
}

/** Receipt metadata returned on transactions — fetch bytes via the receipts endpoint. */
export interface ReceiptRef {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface Attachment {
  id: string;
  transactionId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface WorkspaceBalances {
  workspaceId: string;
  currency: string;
  netWorthMinor: number;
  accounts: { accountId: string; balanceMinor: number }[];
}

/** Aggregated spending for one calendar month — the input budget-service plans against. */
export interface CategorySpending {
  /** Null for uncategorized spend. */
  categoryId: string | null;
  name: string | null;
  kakeiboPillar: KakeiboPillar | null;
  spentMinor: number;
}

export interface MonthSpending {
  workspaceId: string;
  /** YYYY-MM. */
  month: string;
  currency: string;
  incomeMinor: number;
  /** Expense totals per category (split-aware); sorted by spentMinor desc. */
  categories: CategorySpending[];
}

export const createAccountSchema = z.object({
  name: z.string().trim().min(1).max(120),
  type: z.enum(ACCOUNT_TYPES),
  institution: z.string().trim().max(120).nullish(),
  balanceMinor: z.number().int().default(0),
  currency: z.string().regex(/^[A-Z]{3}$/),
  creditLimitMinor: z.number().int().nonnegative().nullish(),
  interestRateBps: z.number().int().nonnegative().nullish(),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default('#64748b'),
  icon: z.string().trim().min(1).max(60).default('wallet'),
  notes: z.string().max(2000).nullish(),
  includeInNetWorth: z.boolean().default(true),
  excludeFromStats: z.boolean().default(false),
  sortOrder: z.number().int().default(0),
  accountNumber: z.string().trim().max(60).nullish(),
  isJoint: z.boolean().default(false),
  totalLoanAmountMinor: z.number().int().nonnegative().nullish(),
  paymentDueDay: z.number().int().min(1).max(31).nullish(),
  maturityDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullish(),
  monthlyContributionMinor: z.number().int().nonnegative().nullish(),
});
export type CreateAccountInput = z.infer<typeof createAccountSchema>;

export const updateAccountSchema = createAccountSchema
  .partial()
  .extend({ isActive: z.boolean().optional() });
export type UpdateAccountInput = z.infer<typeof updateAccountSchema>;

export const createCategorySchema = z.object({
  name: z.string().trim().min(1).max(120),
  type: z.enum(CATEGORY_TYPES),
  parentId: z.string().uuid().nullish(),
  icon: z.string().trim().min(1).max(60).default('tag'),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default('#64748b'),
  kakeiboPillar: z.enum(KAKEIBO_PILLARS).nullish(),
  sortOrder: z.number().int().default(0),
});
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;

export const updateCategorySchema = createCategorySchema.partial().extend({
  isActive: z.boolean().optional(),
});
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

const transactionFields = z.object({
  accountId: z.string().uuid(),
  transferAccountId: z.string().uuid().nullish(),
  categoryId: z.string().uuid().nullish(),
  type: z.enum(TRANSACTION_TYPES),
  amountMinor: z.number().int().positive(),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .optional(),
  occurredOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  payee: z.string().trim().max(200).nullish(),
  notes: z.string().max(4000).nullish(),
  /** Defaults to 'manual'; 'capture'/'recurring'/'import' mark pipeline-created rows. */
  origin: z.enum(['manual', 'recurring', 'import', 'capture']).optional(),
  labels: z.array(z.string().trim().min(1).max(50)).max(20).optional(),
  goalId: z.string().uuid().nullish(),
  expenseItems: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(200),
        priceMinor: z.number().int().nonnegative(),
        quantity: z.number().int().min(1).max(10000).default(1),
      }),
    )
    .max(100)
    .optional(),
  receiptImages: z
    .array(
      z.object({
        fileName: z.string().trim().min(1).max(200),
        mimeType: z.string().regex(/^image\//),
        dataUrl: z.string().min(12).max(4_500_000),
      }),
    )
    .max(5)
    .optional(),
  isReviewed: z.boolean().optional(),
  excludeFromStats: z.boolean().optional(),
  tripId: z.string().uuid().nullish(),
  tripAssignment: z.enum(TRIP_ASSIGNMENTS).nullish(),
  splits: z
    .array(
      z.object({
        categoryId: z.string().uuid(),
        amountMinor: z.number().int().positive(),
        notes: z.string().max(1000).nullish(),
      }),
    )
    .max(50)
    .optional(),
});

export const createTransactionSchema = transactionFields
  .refine((t) => (t.type === 'transfer' ? !!t.transferAccountId : !t.transferAccountId), {
    message: 'transferAccountId is required for transfers and forbidden otherwise',
  })
  .refine((t) => t.type !== 'savings' || !!t.goalId, {
    message: 'Savings transactions must link to a goal',
  });
export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;

export const updateTransactionSchema = transactionFields
  .omit({ accountId: true, transferAccountId: true, type: true })
  .partial();
export type UpdateTransactionInput = z.infer<typeof updateTransactionSchema>;

const tripPersonSchema = z.object({
  id: z.string().trim().min(1).max(60),
  name: z.string().trim().min(1).max(120),
  avatarColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  contactPhone: z.string().trim().max(30).nullish(),
});

const tripFields = z.object({
  name: z.string().trim().min(1).max(120),
  icon: z.string().trim().max(16).nullish(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  budgetMinor: z.number().int().nonnegative().nullish(),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .nullish(),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default('#0f766e'),
  notes: z.string().max(4000).nullish(),
  people: z.array(tripPersonSchema).max(30).optional(),
});

export const createTripSchema = tripFields.refine((t) => t.endDate >= t.startDate, {
  message: 'End date must be on or after the start date',
});
export type CreateTripInput = z.infer<typeof createTripSchema>;

export const updateTripSchema = tripFields
  .omit({ name: true, startDate: true, endDate: true })
  .partial()
  .extend({
    name: z.string().trim().min(1).max(120).optional(),
    startDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    endDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
  });
// Date-order validation happens in the service against the merged row.
export type UpdateTripInput = z.infer<typeof updateTripSchema>;

// --------------------------------------------------------------- bill split

/** Pseudo item id for the un-itemized remainder (amount − Σ expenseItems). */
export const MISC_SPLIT_ITEM_ID = '__misc__';
/** Reserved person id for "me" — that share is always marked settled. */
export const SELF_SPLIT_PERSON_ID = '__self__';

export const SPLIT_MODES = ['equal', 'share'] as const;
export type SplitMode = (typeof SPLIT_MODES)[number];

export interface SplitPerson {
  id: string;
  name: string;
  avatarColor?: string;
  contactPhone?: string;
}

/** Per-item assignment inside a bill split. `receiptItemId` is the expense-item
 * index as a string, or '__misc__' for the un-itemized remainder. */
export interface SplitItemAssignment {
  receiptItemId: string;
  personIds: string[];
  splitMode: SplitMode;
  /** personId → amountMinor, used when splitMode is 'share'. */
  customAmounts?: Record<string, number>;
}

export interface SplitShare {
  personId: string;
  amountMinor: number;
  settled: boolean;
  settledAt: string | null;
  settlementTransactionId: string | null;
}

export interface BillSplit {
  id: string;
  transactionId: string;
  people: SplitPerson[];
  assignments: SplitItemAssignment[];
  shares: SplitShare[];
  /** Item ids excluded from the split ('__misc__' excludes the remainder). */
  excludedItemIds: string[];
  totalAmountMinor: number;
  currency: string;
  createdAt: string;
  updatedAt: string;
}

const splitPersonSchema = z.object({
  /** Client-supplied id keeps assignments stable across edits; omitted → generated. */
  id: z.string().trim().min(1).max(60).optional(),
  name: z.string().trim().min(1).max(120),
  avatarColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  contactPhone: z.string().trim().max(30).nullish(),
  /** Marks this person as "me" — their share is always settled. */
  isSelf: z.boolean().optional(),
});
export type SplitPersonInput = z.infer<typeof splitPersonSchema>;

export const createBillSplitSchema = z.object({
  people: z.array(splitPersonSchema).min(1).max(30),
});
export type CreateBillSplitInput = z.infer<typeof createBillSplitSchema>;

export const updateBillSplitSchema = z.object({
  people: z.array(splitPersonSchema).min(1).max(30).optional(),
  assignments: z
    .array(
      z.object({
        receiptItemId: z.string().trim().min(1).max(60),
        personIds: z.array(z.string().trim().min(1).max(60)).max(30),
        splitMode: z.enum(SPLIT_MODES).default('equal'),
        customAmounts: z.record(z.string(), z.number().int().nonnegative()).optional(),
      }),
    )
    .max(200)
    .optional(),
  excludedItemIds: z.array(z.string().trim().min(1).max(60)).max(200).optional(),
});
export type UpdateBillSplitInput = z.infer<typeof updateBillSplitSchema>;

export const setBillSplitShareSchema = z.object({
  settled: z.boolean(),
  /** Optional transaction recording the repayment (e.g. an income transfer). */
  settlementTransactionId: z.string().uuid().nullish(),
});
export type SetBillSplitShareInput = z.infer<typeof setBillSplitShareSchema>;
