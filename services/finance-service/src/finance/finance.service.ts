import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { EventPublisher, PiiService } from '@kbuddy/service-kit';
import { AppError, ERROR_CODES, pageParams, paginated } from '@kbuddy/utilities';
import {
  MISC_SPLIT_ITEM_ID,
  SELF_SPLIT_PERSON_ID,
  type BillSplit,
  type SplitItemAssignment,
  type SplitPerson,
  type SplitShare,
} from '@kbuddy/types';
import type {
  Account,
  Category,
  CategorySpending,
  MonthSpending,
  Paginated,
  ReceiptImage,
  Transaction,
  Trip,
  TripPerson,
  TripSummary,
  WorkspaceBalances,
} from '@kbuddy/types';
import type { AuthUser } from '@kbuddy/auth';
import { AccessService } from './access.service.js';
import { PrismaService } from '../prisma.service.js';
import type {
  Account as AccountRow,
  BillSplit as BillSplitRow,
  Category as CategoryRow,
  Transaction as TransactionRow,
  TransactionSplit as TransactionSplitRow,
  Trip as TripRow,
} from '../generated/prisma/client.js';
import type {
  CreateAccountDto,
  CreateBillSplitDto,
  CreateCategoryDto,
  CreateTransactionDto,
  CreateTripDto,
  ListTransactionsQueryDto,
  SetBillSplitShareDto,
  UpdateAccountDto,
  UpdateBillSplitDto,
  UpdateCategoryDto,
  UpdateTransactionDto,
  UpdateTripDto,
} from './dto.js';

const emptyToNull = (value: string | null | undefined) =>
  typeof value === 'string' && value.trim() === '' ? null : (value ?? null);

const minor = (value: bigint | number | null | undefined): number | null =>
  value == null ? null : Number(value);

const toAccount = (row: AccountRow, pii: PiiService | null): Account => ({
  id: row.id,
  workspaceId: row.workspaceId,
  name: row.name,
  type: row.type as Account['type'],
  institution: row.institution,
  balanceMinor: Number(row.balanceMinor),
  currency: row.currency,
  creditLimitMinor: minor(row.creditLimitMinor),
  interestRateBps: row.interestRateBps,
  color: row.color,
  icon: row.icon,
  notes: row.notes,
  includeInNetWorth: row.includeInNetWorth,
  excludeFromStats: row.excludeFromStats,
  isActive: row.isActive,
  sortOrder: row.sortOrder,
  accountNumber: pii ? pii.decryptOrNull(row.accountNumber) : row.accountNumber,
  isJoint: row.isJoint,
  totalLoanAmountMinor: minor(row.totalLoanAmountMinor),
  paymentDueDay: row.paymentDueDay,
  maturityDate: row.maturityDate ? row.maturityDate.toISOString().slice(0, 10) : null,
  monthlyContributionMinor: minor(row.monthlyContributionMinor),
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

const toCategory = (row: CategoryRow): Category => ({
  id: row.id,
  workspaceId: row.workspaceId,
  name: row.name,
  type: row.type as Category['type'],
  parentId: row.parentId,
  icon: row.icon,
  color: row.color,
  kakeiboPillar: (row.kakeiboPillar as Category['kakeiboPillar']) ?? null,
  isSystem: row.isSystem,
  isActive: row.isActive,
  sortOrder: row.sortOrder,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

type TransactionWithSplits = TransactionRow & {
  splits?: TransactionSplitRow[];
  billSplit?: { id: string } | null;
};

/** Receipt image as stored — `dataUrl` never leaves the service except via the receipts endpoint. */
interface StoredReceipt {
  fileName: string;
  mimeType: string;
  dataUrl: string;
  sizeBytes: number;
}

const toTransaction = (row: TransactionWithSplits, pii: PiiService | null): Transaction => ({
  id: row.id,
  workspaceId: row.workspaceId,
  accountId: row.accountId,
  transferAccountId: row.transferAccountId,
  categoryId: row.categoryId,
  type: row.type as Transaction['type'],
  amountMinor: Number(row.amountMinor),
  currency: row.currency,
  occurredOn: row.occurredOn.toISOString().slice(0, 10),
  payee: pii ? pii.decryptOrNull(row.payee) : row.payee,
  notes: pii ? pii.decryptOrNull(row.notes) : row.notes,
  origin: row.origin as Transaction['origin'],
  labels: row.labels ?? [],
  goalId: row.goalId,
  tripId: row.tripId,
  tripAssignment: (row.tripAssignment as Transaction['tripAssignment']) ?? null,
  expenseItems: (row.expenseItems as unknown as Transaction['expenseItems'] | null) ?? [],
  receipts: ((row.receiptImages as unknown as StoredReceipt[] | null) ?? []).map((r) => ({
    fileName: r.fileName,
    mimeType: r.mimeType,
    sizeBytes: r.sizeBytes,
  })),
  isReviewed: row.isReviewed,
  excludeFromStats: row.excludeFromStats,
  hasBillSplit: !!row.billSplit,
  splits: (row.splits ?? []).map((split) => ({
    id: split.id,
    transactionId: split.transactionId,
    categoryId: split.categoryId,
    amountMinor: Number(split.amountMinor),
    notes: pii ? pii.decryptOrNull(split.notes) : split.notes,
  })),
  createdBy: row.createdBy,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

/** Trip `people`/`notes` are PII — stored encrypted (people as a JSON blob, notes as text). */
const toTrip = (row: TripRow, pii: PiiService | null): Trip => {
  let people: TripPerson[] = [];
  const raw = pii ? pii.decryptOrNull(row.people) : row.people;
  if (raw) {
    try {
      people = JSON.parse(raw) as TripPerson[];
    } catch {
      people = [];
    }
  }
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    name: row.name,
    icon: row.icon,
    startDate: row.startDate.toISOString().slice(0, 10),
    endDate: row.endDate.toISOString().slice(0, 10),
    budgetMinor: row.budgetMinor == null ? null : Number(row.budgetMinor),
    currency: row.currency,
    color: row.color,
    notes: pii ? pii.decryptOrNull(row.notes) : row.notes,
    people,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
};

const TRIP_SPEND_TYPES = ['expense', 'refund'] as const;
const dayString = (d: Date) => d.toISOString().slice(0, 10);

/** BillSplit row → contract. `people` is a PII-encrypted JSON blob. */
const toBillSplit = (
  row: BillSplitRow,
  pii: PiiService | null,
  tx: Pick<TransactionRow, 'amountMinor' | 'currency'>,
): BillSplit => {
  const parse = <T>(raw: string | null, fallback: T): T => {
    if (!raw) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  };
  const peopleRaw = pii ? pii.decryptOrNull(row.people) : row.people;
  return {
    id: row.id,
    transactionId: row.transactionId,
    people: parse<SplitPerson[]>(peopleRaw, []),
    assignments: parse<SplitItemAssignment[]>(row.assignments, []),
    shares: parse<SplitShare[]>(row.shares, []),
    excludedItemIds: row.excludedItemIds ?? [],
    totalAmountMinor: Number(tx.amountMinor),
    currency: tx.currency,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
};

interface SplitEntry {
  /** Expense-item index as string, or '__misc__' for the un-itemized remainder. */
  id: string;
  name: string;
  totalMinor: number;
}

/** Splittable lines: receipt items plus the un-itemized remainder when positive. */
function splitEntries(tx: Pick<TransactionRow, 'amountMinor' | 'expenseItems'>): SplitEntry[] {
  const items = (tx.expenseItems as unknown as Transaction['expenseItems'] | null) ?? [];
  const entries: SplitEntry[] = items.map((item, index) => ({
    id: String(index),
    name: item.name,
    totalMinor: item.priceMinor * item.quantity,
  }));
  const itemsTotal = entries.reduce((sum, e) => sum + e.totalMinor, 0);
  const misc = Number(tx.amountMinor) - itemsTotal;
  if (misc > 0) entries.push({ id: MISC_SPLIT_ITEM_ID, name: 'Misc', totalMinor: misc });
  return entries;
}

/** Distributes `total` across `personIds`; rounding remainder lands on the last person. */
function spreadAmount(total: number, personIds: string[], totals: Map<string, number>) {
  if (personIds.length === 0 || total <= 0) return;
  const base = Math.floor(total / personIds.length);
  personIds.forEach((personId, index) => {
    const share = index === personIds.length - 1 ? total - base * (personIds.length - 1) : base;
    totals.set(personId, (totals.get(personId) ?? 0) + share);
  });
}

/**
 * Recomputes per-person shares. Ported from the legacy BillSplitService: each item
 * splits equally among its assigned people unless a 'share' assignment pins custom
 * amounts (the remainder still splits equally). Settled flags are preserved by the
 * caller; the 'self' person is always settled.
 */
function calculateSplitShares(
  tx: Pick<TransactionRow, 'amountMinor' | 'expenseItems'>,
  people: SplitPerson[],
  assignments: SplitItemAssignment[],
  excludedItemIds: string[],
): SplitShare[] {
  const totals = new Map<string, number>(people.map((p) => [p.id, 0]));
  const allIds = people.map((p) => p.id);
  const excluded = new Set(excludedItemIds);
  const byItem = new Map(assignments.map((a) => [a.receiptItemId, a]));

  const applyEntry = (entry: SplitEntry) => {
    if (excluded.has(entry.id)) return;
    const assignment = byItem.get(entry.id);
    const valid = (ids: string[]) => ids.filter((id) => totals.has(id));
    const assigned = assignment ? valid(assignment.personIds) : allIds;
    const members = assigned.length > 0 ? assigned : allIds;

    if (assignment?.splitMode === 'share' && assignment.customAmounts) {
      let pinned = 0;
      for (const personId of members) {
        const amount = assignment.customAmounts[personId] ?? 0;
        if (amount > 0) {
          totals.set(personId, (totals.get(personId) ?? 0) + amount);
          pinned += amount;
        }
      }
      spreadAmount(Math.max(0, entry.totalMinor - pinned), members, totals);
      return;
    }
    spreadAmount(entry.totalMinor, members, totals);
  };

  for (const entry of splitEntries(tx)) applyEntry(entry);

  const now = new Date().toISOString();
  return people.map((person) => {
    const isSelf = person.id === SELF_SPLIT_PERSON_ID;
    return {
      personId: person.id,
      amountMinor: totals.get(person.id) ?? 0,
      settled: isSelf,
      settledAt: isSelf ? now : null,
      settlementTransactionId: null,
    };
  });
}

/** Signed balance delta a transaction applies to its primary account. */
function balanceDelta(row: Pick<TransactionRow, 'type' | 'amountMinor'>): bigint {
  const amount = BigInt(row.amountMinor);
  // Money-in types credit the account; everything else debits it.
  return row.type === 'income' || row.type === 'refund' ? amount : -amount;
}

/** Split lines must be expense/income only and add up to the transaction amount. */
function assertSplits(
  type: string,
  amountMinor: bigint,
  splits: { amountMinor: number }[] | undefined,
) {
  if (!splits?.length) return;
  if (type === 'transfer') {
    throw AppError.badRequest(
      ERROR_CODES.VALIDATION_FAILED,
      'Transfers cannot be split across categories',
    );
  }
  const sum = splits.reduce((total, split) => total + BigInt(split.amountMinor), 0n);
  if (sum !== amountMinor) {
    throw AppError.badRequest(
      ERROR_CODES.VALIDATION_FAILED,
      'Split amounts must add up to the transaction amount',
    );
  }
}

const SYSTEM_CATEGORIES: {
  name: string;
  type: 'expense' | 'income';
  pillar: 'needs' | 'wants' | 'cultural' | 'unexpected' | null;
}[] = [
  // Needs
  { name: 'Groceries', type: 'expense', pillar: 'needs' },
  { name: 'Housing', type: 'expense', pillar: 'needs' },
  { name: 'Utilities', type: 'expense', pillar: 'needs' },
  { name: 'Transport', type: 'expense', pillar: 'needs' },
  { name: 'Healthcare', type: 'expense', pillar: 'needs' },
  { name: 'Insurance', type: 'expense', pillar: 'needs' },
  // Wants
  { name: 'Dining out', type: 'expense', pillar: 'wants' },
  { name: 'Entertainment', type: 'expense', pillar: 'wants' },
  { name: 'Shopping', type: 'expense', pillar: 'wants' },
  { name: 'Subscriptions', type: 'expense', pillar: 'wants' },
  { name: 'Travel', type: 'expense', pillar: 'wants' },
  // Cultural
  { name: 'Gifts', type: 'expense', pillar: 'cultural' },
  { name: 'Festivals & celebrations', type: 'expense', pillar: 'cultural' },
  { name: 'Education', type: 'expense', pillar: 'cultural' },
  // Unexpected
  { name: 'Emergencies', type: 'expense', pillar: 'unexpected' },
  { name: 'Repairs', type: 'expense', pillar: 'unexpected' },
  { name: 'Unplanned expenses', type: 'expense', pillar: 'unexpected' },
  // Income
  { name: 'Salary', type: 'income', pillar: null },
  { name: 'Freelance', type: 'income', pillar: null },
  { name: 'Investments', type: 'income', pillar: null },
  { name: 'Gifts received', type: 'income', pillar: null },
  { name: 'Other income', type: 'income', pillar: null },
];

@Injectable()
export class FinanceService implements OnApplicationBootstrap {
  private readonly logger = new Logger(FinanceService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly events: EventPublisher,
    @Inject(PiiService) private readonly pii: PiiService | null,
  ) {}

  /** Seeds the shared system categories once per database. */
  async onApplicationBootstrap() {
    const existing = await this.prisma.category.count({ where: { isSystem: true } });
    if (existing > 0) return;
    await this.prisma.category.createMany({
      data: SYSTEM_CATEGORIES.map((c, index) => ({
        workspaceId: null,
        name: c.name,
        type: c.type,
        kakeiboPillar: c.pillar,
        isSystem: true,
        sortOrder: index,
      })),
    });
    this.logger.log(`Seeded ${SYSTEM_CATEGORIES.length} system categories`);
  }

  // ------------------------------------------------------------------ accounts

  async listAccounts(orgId: string, workspaceId: string, accessToken: string) {
    await this.access.requireWorkspace(orgId, workspaceId, accessToken);
    const rows = await this.prisma.account.findMany({
      where: { workspaceId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map((row) => toAccount(row, this.pii));
  }

  async createAccount(
    orgId: string,
    workspaceId: string,
    accessToken: string,
    input: CreateAccountDto,
  ): Promise<Account> {
    await this.access.requireWorkspace(orgId, workspaceId, accessToken);
    const row = await this.prisma.account.create({
      data: {
        workspaceId,
        name: input.name,
        type: input.type,
        institution: emptyToNull(input.institution),
        balanceMinor: BigInt(input.balanceMinor ?? 0),
        currency: input.currency,
        creditLimitMinor: input.creditLimitMinor == null ? null : BigInt(input.creditLimitMinor),
        interestRateBps: input.interestRateBps ?? null,
        color: input.color ?? '#64748b',
        icon: input.icon ?? 'wallet',
        notes: emptyToNull(input.notes),
        includeInNetWorth: input.includeInNetWorth ?? true,
        excludeFromStats: input.excludeFromStats ?? false,
        sortOrder: input.sortOrder ?? 0,
        accountNumber: this.pii?.encryptOrNull(emptyToNull(input.accountNumber)) ?? null,
        isJoint: input.isJoint ?? false,
        totalLoanAmountMinor:
          input.totalLoanAmountMinor == null ? null : BigInt(input.totalLoanAmountMinor),
        paymentDueDay: input.paymentDueDay ?? null,
        maturityDate: input.maturityDate ? new Date(`${input.maturityDate}T00:00:00.000Z`) : null,
        monthlyContributionMinor:
          input.monthlyContributionMinor == null ? null : BigInt(input.monthlyContributionMinor),
      },
    });
    return toAccount(row, this.pii);
  }

  async updateAccount(
    orgId: string,
    workspaceId: string,
    accountId: string,
    accessToken: string,
    input: UpdateAccountDto,
  ): Promise<Account> {
    await this.access.requireWorkspace(orgId, workspaceId, accessToken);
    const existing = await this.prisma.account.findFirst({
      where: { id: accountId, workspaceId },
    });
    if (!existing) throw AppError.notFound('Account');
    const { balanceMinor, ...rest } = input;
    const row = await this.prisma.account.update({
      where: { id: accountId },
      data: {
        ...rest,
        ...(balanceMinor !== undefined && { balanceMinor: BigInt(balanceMinor) }),
        institution: input.institution !== undefined ? emptyToNull(input.institution) : undefined,
        notes: input.notes !== undefined ? emptyToNull(input.notes) : undefined,
        creditLimitMinor:
          input.creditLimitMinor !== undefined
            ? input.creditLimitMinor == null
              ? null
              : BigInt(input.creditLimitMinor)
            : undefined,
        accountNumber:
          input.accountNumber !== undefined
            ? (this.pii?.encryptOrNull(emptyToNull(input.accountNumber)) ?? null)
            : undefined,
        totalLoanAmountMinor:
          input.totalLoanAmountMinor !== undefined
            ? input.totalLoanAmountMinor == null
              ? null
              : BigInt(input.totalLoanAmountMinor)
            : undefined,
        maturityDate:
          input.maturityDate !== undefined
            ? input.maturityDate
              ? new Date(`${input.maturityDate}T00:00:00.000Z`)
              : null
            : undefined,
        monthlyContributionMinor:
          input.monthlyContributionMinor !== undefined
            ? input.monthlyContributionMinor == null
              ? null
              : BigInt(input.monthlyContributionMinor)
            : undefined,
      },
    });
    return toAccount(row, this.pii);
  }

  async deleteAccount(orgId: string, workspaceId: string, accountId: string, accessToken: string) {
    await this.access.requireWorkspace(orgId, workspaceId, accessToken);
    const existing = await this.prisma.account.findFirst({
      where: { id: accountId, workspaceId },
      include: { _count: { select: { transactions: true, transferTransactions: true } } },
    });
    if (!existing) throw AppError.notFound('Account');
    const used = existing._count.transactions + existing._count.transferTransactions;
    if (used > 0) {
      throw AppError.conflict(
        ERROR_CODES.ACCOUNT_IN_USE,
        'Account has transactions; archive it instead',
      );
    }
    await this.prisma.account.delete({ where: { id: accountId } });
  }

  // ---------------------------------------------------------------- categories

  async listCategories(orgId: string, workspaceId: string, accessToken: string) {
    await this.access.requireWorkspace(orgId, workspaceId, accessToken);
    const rows = await this.prisma.category.findMany({
      where: { OR: [{ isSystem: true }, { workspaceId }] },
      orderBy: [{ type: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }],
    });
    return rows.map(toCategory);
  }

  async createCategory(
    orgId: string,
    workspaceId: string,
    accessToken: string,
    input: CreateCategoryDto,
  ): Promise<Category> {
    await this.access.requireWorkspace(orgId, workspaceId, accessToken);
    if (input.parentId) {
      const parent = await this.prisma.category.findFirst({
        where: { id: input.parentId, OR: [{ isSystem: true }, { workspaceId }] },
      });
      if (!parent) throw AppError.notFound('Parent category');
    }
    const row = await this.prisma.category.create({
      data: {
        workspaceId,
        name: input.name,
        type: input.type,
        parentId: input.parentId ?? null,
        icon: input.icon ?? 'tag',
        color: input.color ?? '#64748b',
        kakeiboPillar: input.kakeiboPillar ?? null,
        sortOrder: input.sortOrder ?? 0,
      },
    });
    return toCategory(row);
  }

  async updateCategory(
    orgId: string,
    workspaceId: string,
    categoryId: string,
    accessToken: string,
    input: UpdateCategoryDto,
  ): Promise<Category> {
    await this.access.requireWorkspace(orgId, workspaceId, accessToken);
    const existing = await this.prisma.category.findFirst({
      where: { id: categoryId, OR: [{ workspaceId }, { isSystem: true }] },
    });
    if (!existing) throw AppError.notFound('Category');
    if (existing.isSystem) {
      throw AppError.conflict(ERROR_CODES.CATEGORY_SYSTEM, 'System categories cannot be modified');
    }
    const row = await this.prisma.category.update({
      where: { id: categoryId },
      data: {
        ...input,
        kakeiboPillar: input.kakeiboPillar ?? undefined,
      },
    });
    return toCategory(row);
  }

  async deleteCategory(
    orgId: string,
    workspaceId: string,
    categoryId: string,
    accessToken: string,
  ) {
    await this.access.requireWorkspace(orgId, workspaceId, accessToken);
    const existing = await this.prisma.category.findFirst({
      where: { id: categoryId, OR: [{ workspaceId }, { isSystem: true }] },
      include: {
        _count: { select: { transactions: true, splits: true, children: true } },
      },
    });
    if (!existing) throw AppError.notFound('Category');
    if (existing.isSystem) {
      throw AppError.conflict(ERROR_CODES.CATEGORY_SYSTEM, 'System categories cannot be deleted');
    }
    const used = existing._count.transactions + existing._count.splits + existing._count.children;
    if (used > 0) {
      throw AppError.conflict(
        ERROR_CODES.CATEGORY_IN_USE,
        'Category is in use; deactivate it instead',
      );
    }
    await this.prisma.category.delete({ where: { id: categoryId } });
  }

  // -------------------------------------------------------------- transactions

  async listTransactions(
    orgId: string,
    workspaceId: string,
    accessToken: string,
    query: ListTransactionsQueryDto,
  ): Promise<Paginated<Transaction>> {
    await this.access.requireWorkspace(orgId, workspaceId, accessToken);
    const where = {
      workspaceId,
      ...(query.accountId && { accountId: query.accountId }),
      ...(query.categoryId && { categoryId: query.categoryId }),
      ...(query.tripId && { tripId: query.tripId }),
      ...(query.type && { type: query.type as Transaction['type'] }),
      ...(query.from || query.to
        ? {
            occurredOn: {
              ...(query.from && { gte: new Date(`${query.from}T00:00:00.000Z`) }),
              ...(query.to && { lte: new Date(`${query.to}T23:59:59.999Z`) }),
            },
          }
        : {}),
    };
    const params = pageParams(query.page, query.pageSize);
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.transaction.count({ where }),
      this.prisma.transaction.findMany({
        where,
        include: { splits: true, billSplit: { select: { id: true } } },
        orderBy: [{ occurredOn: 'desc' }, { createdAt: 'desc' }],
        skip: params.skip,
        take: params.take,
      }),
    ]);
    return paginated(
      rows.map((row) => toTransaction(row, this.pii)),
      total,
      params,
    );
  }

  private async requireAccounts(
    workspaceId: string,
    ids: string[],
  ): Promise<Map<string, AccountRow>> {
    const rows = await this.prisma.account.findMany({
      where: { workspaceId, id: { in: ids } },
    });
    const map = new Map(rows.map((row) => [row.id, row]));
    for (const id of ids) {
      if (!map.has(id)) throw AppError.notFound('Account');
    }
    return map;
  }

  private async requireCategory(
    workspaceId: string,
    categoryId: string | null | undefined,
    type: string,
  ) {
    if (!categoryId) return;
    const category = await this.prisma.category.findFirst({
      where: { id: categoryId, OR: [{ isSystem: true }, { workspaceId }] },
    });
    if (!category) throw AppError.notFound('Category');
    // refund/savings/investment spend against expense-style categories.
    const expected = type === 'income' ? 'income' : type === 'transfer' ? 'transfer' : 'expense';
    if (category.type !== expected && category.type !== 'transfer') {
      throw AppError.badRequest(
        ERROR_CODES.VALIDATION_FAILED,
        `Category "${category.name}" is a ${category.type} category`,
      );
    }
  }

  async createTransaction(
    orgId: string,
    workspaceId: string,
    accessToken: string,
    user: AuthUser,
    correlationId: string | undefined,
    input: CreateTransactionDto,
  ): Promise<Transaction> {
    await this.access.requireWorkspace(orgId, workspaceId, accessToken);
    return this.insertTransaction(orgId, workspaceId, user.id, correlationId, input);
  }

  /**
   * Service-to-service variant used by trusted callers (e.g. budget-service materializing
   * recurring rules). Skips the membership check — the x-service-key header is the auth —
   * and attributes the row to `createdBy`.
   */
  async createTransactionInternal(
    orgId: string,
    workspaceId: string,
    createdBy: string,
    correlationId: string | undefined,
    input: CreateTransactionDto,
  ): Promise<Transaction> {
    return this.insertTransaction(orgId, workspaceId, createdBy, correlationId, input);
  }

  private async insertTransaction(
    orgId: string,
    workspaceId: string,
    createdBy: string,
    correlationId: string | undefined,
    input: CreateTransactionDto,
  ): Promise<Transaction> {
    const ids = [input.accountId, input.transferAccountId].filter((v): v is string => !!v);
    const accounts = await this.requireAccounts(workspaceId, ids);
    const account = accounts.get(input.accountId)!;
    const transferAccount = input.transferAccountId ? accounts.get(input.transferAccountId)! : null;

    if (!account.isActive) {
      throw AppError.badRequest(ERROR_CODES.ACCOUNT_ARCHIVED, 'Account is archived');
    }
    if (input.type === 'transfer') {
      if (!transferAccount || transferAccount.id === account.id) {
        throw AppError.badRequest(
          ERROR_CODES.TRANSFER_ACCOUNT_MISMATCH,
          'A transfer needs a different destination account',
        );
      }
      if (!transferAccount.isActive) {
        throw AppError.badRequest(ERROR_CODES.ACCOUNT_ARCHIVED, 'Account is archived');
      }
      if (transferAccount.currency !== account.currency) {
        throw AppError.badRequest(
          ERROR_CODES.VALIDATION_FAILED,
          'Transfer accounts must share a currency',
        );
      }
    } else if (input.transferAccountId) {
      throw AppError.badRequest(
        ERROR_CODES.TRANSFER_ACCOUNT_MISMATCH,
        'transferAccountId is only valid for transfers',
      );
    }

    const currency = input.currency ?? account.currency;
    if (currency !== account.currency) {
      throw AppError.badRequest(
        ERROR_CODES.VALIDATION_FAILED,
        'Transaction currency must match the account currency',
      );
    }
    await this.requireCategory(workspaceId, input.categoryId, input.type);
    if (input.type === 'savings' && !input.goalId) {
      throw AppError.badRequest(
        ERROR_CODES.VALIDATION_FAILED,
        'Savings transactions must link to a goal',
      );
    }

    const amount = BigInt(input.amountMinor);
    assertSplits(input.type, amount, input.splits);
    const occurredOn = new Date(`${input.occurredOn}T00:00:00.000Z`);
    const trip = await this.resolveTripFields(workspaceId, input.type, occurredOn, input);

    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.transaction.create({
        include: { splits: true, billSplit: { select: { id: true } } },
        data: {
          workspaceId,
          accountId: account.id,
          transferAccountId: transferAccount?.id ?? null,
          categoryId: input.categoryId ?? null,
          type: input.type,
          amountMinor: amount,
          currency,
          occurredOn,
          payee: this.pii?.encryptOrNull(emptyToNull(input.payee)) ?? emptyToNull(input.payee),
          notes: this.pii?.encryptOrNull(emptyToNull(input.notes)) ?? emptyToNull(input.notes),
          createdBy,
          origin: input.origin ?? 'manual',
          labels: input.labels ?? [],
          goalId: input.goalId ?? null,
          expenseItems: input.expenseItems?.length
            ? input.expenseItems.map((i) => ({
                name: i.name,
                priceMinor: i.priceMinor,
                quantity: i.quantity ?? 1,
              }))
            : undefined,
          receiptImages: input.receiptImages?.length
            ? input.receiptImages.map((r) => ({ ...r, sizeBytes: r.dataUrl.length }))
            : undefined,
          isReviewed: input.isReviewed ?? false,
          excludeFromStats: input.excludeFromStats ?? false,
          tripId: trip.tripId,
          tripAssignment: trip.tripAssignment,
          splits: input.splits?.length
            ? {
                create: input.splits.map((split) => ({
                  categoryId: split.categoryId,
                  amountMinor: BigInt(split.amountMinor),
                  notes: this.pii?.encryptOrNull(emptyToNull(split.notes)) ?? null,
                })),
              }
            : undefined,
        },
      });
      // Balance effects: expense −, income +, transfer −source +destination.
      await tx.account.update({
        where: { id: account.id },
        data: {
          balanceMinor: { increment: balanceDelta({ type: input.type, amountMinor: amount }) },
        },
      });
      if (transferAccount && input.type === 'transfer') {
        await tx.account.update({
          where: { id: transferAccount.id },
          data: { balanceMinor: { increment: amount } },
        });
      }
      return created;
    });

    await this.events.publish(
      'finance.transaction_created',
      {
        organizationId: orgId,
        workspaceId,
        transactionId: row.id,
        accountId: row.accountId,
        categoryId: row.categoryId,
        type: row.type,
        amountMinor: Number(row.amountMinor),
        currency: row.currency,
        occurredAt: row.occurredOn.toISOString(),
        createdBy,
      },
      correlationId,
    );

    return toTransaction(row, this.pii);
  }

  async updateTransaction(
    orgId: string,
    workspaceId: string,
    transactionId: string,
    accessToken: string,
    input: UpdateTransactionDto,
  ): Promise<Transaction> {
    await this.access.requireWorkspace(orgId, workspaceId, accessToken);
    const existing = await this.prisma.transaction.findFirst({
      where: { id: transactionId, workspaceId },
      include: { splits: true, billSplit: { select: { id: true } } },
    });
    if (!existing) throw AppError.notFound('Transaction');

    const effectiveType = existing.type;
    const effectiveAmount =
      input.amountMinor !== undefined ? BigInt(input.amountMinor) : existing.amountMinor;
    await this.requireCategory(workspaceId, input.categoryId, effectiveType);
    if (input.splits !== undefined) {
      assertSplits(effectiveType, effectiveAmount, input.splits);
      for (const split of input.splits) {
        await this.requireCategory(workspaceId, split.categoryId, effectiveType);
      }
    } else if (existing.splits.length > 0 && effectiveAmount !== existing.amountMinor) {
      throw AppError.badRequest(
        ERROR_CODES.VALIDATION_FAILED,
        'Transaction has splits; include them when changing the amount',
      );
    }

    const amountDelta =
      input.amountMinor !== undefined && BigInt(input.amountMinor) !== existing.amountMinor
        ? BigInt(input.amountMinor) - existing.amountMinor
        : 0n;

    // Trip link: explicit input wins; a date change re-resolves auto links only
    // (manual/exempted assignments are user intent and always preserved).
    let tripUpdate: {
      tripId: string | null;
      tripAssignment: Transaction['tripAssignment'];
    } | null = null;
    const effectiveOccurredOn = input.occurredOn
      ? new Date(`${input.occurredOn}T00:00:00.000Z`)
      : existing.occurredOn;
    const wantsAuto =
      input.tripAssignment === 'auto' && (input.tripId === undefined || input.tripId === null);
    if (wantsAuto) {
      // Explicit "auto" — date-match against the (possibly new) occurredOn.
      tripUpdate = await this.resolveTripFields(workspaceId, existing.type, effectiveOccurredOn, {
        tripAssignment: 'auto',
      });
      if (tripUpdate.tripId === existing.tripId) tripUpdate = null;
    } else if (input.tripId !== undefined || input.tripAssignment !== undefined) {
      const tripId = input.tripId !== undefined ? input.tripId : existing.tripId;
      if (!tripId) {
        tripUpdate = { tripId: null, tripAssignment: null };
      } else {
        await this.requireTrip(workspaceId, tripId);
        tripUpdate = {
          tripId,
          tripAssignment:
            input.tripAssignment !== undefined
              ? input.tripAssignment
              : input.tripId !== undefined && input.tripId !== existing.tripId
                ? 'manual'
                : ((existing.tripAssignment as Transaction['tripAssignment']) ?? 'manual'),
        };
      }
    } else if (
      input.occurredOn !== undefined &&
      (existing.tripAssignment === 'auto' ||
        (existing.tripAssignment == null && existing.tripId == null)) &&
      (TRIP_SPEND_TYPES as readonly string[]).includes(existing.type)
    ) {
      const resolved = await this.resolveTripFields(
        workspaceId,
        existing.type,
        new Date(`${input.occurredOn}T00:00:00.000Z`),
        {},
      );
      if (resolved.tripId !== existing.tripId) tripUpdate = resolved;
    }

    const row = await this.prisma.$transaction(async (tx) => {
      if (input.splits) {
        await tx.transactionSplit.deleteMany({ where: { transactionId } });
      }
      const updated = await tx.transaction.update({
        where: { id: transactionId },
        include: { splits: true, billSplit: { select: { id: true } } },
        data: {
          ...(input.categoryId !== undefined && { categoryId: input.categoryId }),
          ...(input.amountMinor !== undefined && { amountMinor: BigInt(input.amountMinor) }),
          ...(input.currency !== undefined && { currency: input.currency }),
          ...(input.occurredOn !== undefined && {
            occurredOn: new Date(`${input.occurredOn}T00:00:00.000Z`),
          }),
          ...(input.payee !== undefined && {
            payee: this.pii?.encryptOrNull(emptyToNull(input.payee)) ?? emptyToNull(input.payee),
          }),
          ...(input.notes !== undefined && {
            notes: this.pii?.encryptOrNull(emptyToNull(input.notes)) ?? emptyToNull(input.notes),
          }),
          ...(input.labels !== undefined && { labels: input.labels }),
          ...(input.goalId !== undefined && { goalId: input.goalId }),
          ...(input.expenseItems !== undefined && {
            expenseItems: input.expenseItems.map((i) => ({
              name: i.name,
              priceMinor: i.priceMinor,
              quantity: i.quantity ?? 1,
            })),
          }),
          ...(input.receiptImages !== undefined && {
            receiptImages: input.receiptImages.length
              ? input.receiptImages.map((r) => ({ ...r, sizeBytes: r.dataUrl.length }))
              : [],
          }),
          ...(input.isReviewed !== undefined && { isReviewed: input.isReviewed }),
          ...(input.excludeFromStats !== undefined && {
            excludeFromStats: input.excludeFromStats,
          }),
          ...(tripUpdate && {
            tripId: tripUpdate.tripId,
            tripAssignment: tripUpdate.tripAssignment,
          }),
          ...(input.splits?.length
            ? {
                splits: {
                  create: input.splits.map((split) => ({
                    categoryId: split.categoryId,
                    amountMinor: BigInt(split.amountMinor),
                    notes: this.pii?.encryptOrNull(emptyToNull(split.notes)) ?? null,
                  })),
                },
              }
            : {}),
        },
      });
      if (amountDelta !== 0n) {
        // Amount edits keep the same direction: money-in types (income, refund)
        // increase the account when they grow; everything else decreases it.
        const sign = existing.type === 'income' || existing.type === 'refund' ? 1n : -1n;
        await tx.account.update({
          where: { id: existing.accountId },
          data: { balanceMinor: { increment: sign * amountDelta } },
        });
      }
      return updated;
    });
    return toTransaction(row, this.pii);
  }

  async deleteTransaction(
    orgId: string,
    workspaceId: string,
    transactionId: string,
    accessToken: string,
  ) {
    await this.access.requireWorkspace(orgId, workspaceId, accessToken);
    const existing = await this.prisma.transaction.findFirst({
      where: { id: transactionId, workspaceId },
    });
    if (!existing) throw AppError.notFound('Transaction');

    await this.prisma.$transaction(async (tx) => {
      await tx.account.update({
        where: { id: existing.accountId },
        data: {
          balanceMinor: { increment: -balanceDelta(existing) },
        },
      });
      if (existing.transferAccountId && existing.type === 'transfer') {
        await tx.account.update({
          where: { id: existing.transferAccountId },
          data: { balanceMinor: { increment: -existing.amountMinor } },
        });
      }
      await tx.transaction.delete({ where: { id: transactionId } });
    });
  }

  /** Full receipt images (with data URLs) for one transaction — the list DTO only carries metadata. */
  async transactionReceipts(
    orgId: string,
    workspaceId: string,
    transactionId: string,
    accessToken: string,
  ): Promise<ReceiptImage[]> {
    await this.access.requireWorkspace(orgId, workspaceId, accessToken);
    const row = await this.prisma.transaction.findFirst({
      where: { id: transactionId, workspaceId },
      select: { receiptImages: true },
    });
    if (!row) throw AppError.notFound('Transaction');
    return ((row.receiptImages as unknown as StoredReceipt[] | null) ?? []).map(
      ({ fileName, mimeType, dataUrl }) => ({ fileName, mimeType, dataUrl }),
    );
  }

  // ------------------------------------------------------------------ trips

  /** Trips whose date range covers the given day, newest first. */
  private async tripsCovering(workspaceId: string, occurredOn: Date) {
    return this.prisma.trip.findMany({
      where: {
        workspaceId,
        startDate: { lte: occurredOn },
        endDate: { gte: occurredOn },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  private async requireTrip(workspaceId: string, tripId: string) {
    const trip = await this.prisma.trip.findFirst({ where: { id: tripId, workspaceId } });
    if (!trip) throw AppError.notFound('Trip');
    return trip;
  }

  /**
   * Resolves the trip link for a new transaction. Explicit tripId/tripAssignment input
   * wins ('manual' unless stated); otherwise expense/refund rows auto-attach to the
   * newest trip covering occurredOn. Other types never auto-attach.
   */
  private async resolveTripFields(
    workspaceId: string,
    type: string,
    occurredOn: Date,
    input: {
      tripId?: string | null;
      tripAssignment?: Transaction['tripAssignment'];
    },
  ): Promise<{ tripId: string | null; tripAssignment: Transaction['tripAssignment'] }> {
    // tripAssignment 'auto' with no tripId means "date-match it" — same as sending nothing.
    const autoRequested = input.tripAssignment === 'auto' && input.tripId == null;
    if (!autoRequested && (input.tripId !== undefined || input.tripAssignment !== undefined)) {
      const tripId = input.tripId ?? null;
      if (!tripId) return { tripId: null, tripAssignment: null };
      await this.requireTrip(workspaceId, tripId);
      return {
        tripId,
        tripAssignment:
          input.tripAssignment === 'auto' ||
          input.tripAssignment === 'manual' ||
          input.tripAssignment === 'exempted'
            ? input.tripAssignment
            : 'manual',
      };
    }
    if (!(TRIP_SPEND_TYPES as readonly string[]).includes(type)) {
      return { tripId: null, tripAssignment: null };
    }
    const [trip] = await this.tripsCovering(workspaceId, occurredOn);
    return trip
      ? { tripId: trip.id, tripAssignment: 'auto' }
      : { tripId: null, tripAssignment: null };
  }

  /**
   * Recomputes auto trip assignments after a trip is created, edited or deleted:
   * every expense/refund row without a manual/exempted link attaches to the newest
   * trip covering its date (or detaches when none does).
   */
  private async recomputeTripAssignments(workspaceId: string) {
    const [trips, candidates] = await Promise.all([
      this.workspaceTrips(workspaceId),
      this.prisma.transaction.findMany({
        where: {
          workspaceId,
          type: { in: [...TRIP_SPEND_TYPES] },
          OR: [{ tripAssignment: null }, { tripAssignment: 'auto' }],
        },
        select: { id: true, occurredOn: true, tripId: true },
      }),
    ]);
    for (const tx of candidates) {
      const best = trips.find((t) => tx.occurredOn >= t.startDate && tx.occurredOn <= t.endDate);
      const tripId = best?.id ?? null;
      if (tripId === tx.tripId) continue;
      await this.prisma.transaction.update({
        where: { id: tx.id },
        data: { tripId, tripAssignment: best ? 'auto' : null },
      });
    }
  }

  private async workspaceTrips(workspaceId: string) {
    return this.prisma.trip.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
    });
  }

  private tripData(input: {
    name: string;
    icon?: string | null;
    startDate: string;
    endDate: string;
    budgetMinor?: number | null;
    currency?: string | null;
    color?: string;
    notes?: string | null;
    people?: { id: string; name: string; avatarColor?: string; contactPhone?: string | null }[];
  }) {
    return {
      name: input.name,
      icon: emptyToNull(input.icon),
      startDate: new Date(`${input.startDate}T00:00:00.000Z`),
      endDate: new Date(`${input.endDate}T00:00:00.000Z`),
      budgetMinor: input.budgetMinor == null ? null : BigInt(input.budgetMinor),
      currency: emptyToNull(input.currency)?.toUpperCase() ?? null,
      color: input.color ?? '#0f766e',
      notes: this.pii?.encryptOrNull(emptyToNull(input.notes)) ?? emptyToNull(input.notes),
      people: input.people?.length
        ? (this.pii?.encrypt(JSON.stringify(input.people)) ?? JSON.stringify(input.people))
        : null,
    };
  }

  async listTrips(orgId: string, workspaceId: string, accessToken: string): Promise<Trip[]> {
    await this.access.requireWorkspace(orgId, workspaceId, accessToken);
    const rows = await this.prisma.trip.findMany({
      where: { workspaceId },
      orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map((row) => toTrip(row, this.pii));
  }

  async createTrip(
    orgId: string,
    workspaceId: string,
    accessToken: string,
    input: CreateTripDto,
  ): Promise<Trip> {
    await this.access.requireWorkspace(orgId, workspaceId, accessToken);
    if (input.endDate < input.startDate) {
      throw AppError.badRequest(
        ERROR_CODES.VALIDATION_FAILED,
        'End date must be on or after the start date',
      );
    }
    const row = await this.prisma.trip.create({
      data: { workspaceId, ...this.tripData(input) },
    });
    await this.recomputeTripAssignments(workspaceId);
    return toTrip(row, this.pii);
  }

  async updateTrip(
    orgId: string,
    workspaceId: string,
    tripId: string,
    accessToken: string,
    input: UpdateTripDto,
  ): Promise<Trip> {
    await this.access.requireWorkspace(orgId, workspaceId, accessToken);
    const existing = await this.requireTrip(workspaceId, tripId);
    const startDate = input.startDate ?? dayString(existing.startDate);
    const endDate = input.endDate ?? dayString(existing.endDate);
    if (endDate < startDate) {
      throw AppError.badRequest(
        ERROR_CODES.VALIDATION_FAILED,
        'End date must be on or after the start date',
      );
    }
    const row = await this.prisma.trip.update({
      where: { id: tripId },
      data: {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.icon !== undefined && { icon: emptyToNull(input.icon) }),
        ...(input.startDate !== undefined && {
          startDate: new Date(`${input.startDate}T00:00:00.000Z`),
        }),
        ...(input.endDate !== undefined && {
          endDate: new Date(`${input.endDate}T00:00:00.000Z`),
        }),
        ...(input.budgetMinor !== undefined && {
          budgetMinor: input.budgetMinor == null ? null : BigInt(input.budgetMinor),
        }),
        ...(input.currency !== undefined && {
          currency: emptyToNull(input.currency)?.toUpperCase() ?? null,
        }),
        ...(input.color !== undefined && { color: input.color }),
        ...(input.notes !== undefined && {
          notes: this.pii?.encryptOrNull(emptyToNull(input.notes)) ?? emptyToNull(input.notes),
        }),
        ...(input.people !== undefined && {
          people: input.people.length
            ? (this.pii?.encrypt(JSON.stringify(input.people)) ?? JSON.stringify(input.people))
            : null,
        }),
      },
    });
    await this.recomputeTripAssignments(workspaceId);
    return toTrip(row, this.pii);
  }

  async deleteTrip(orgId: string, workspaceId: string, tripId: string, accessToken: string) {
    await this.access.requireWorkspace(orgId, workspaceId, accessToken);
    await this.requireTrip(workspaceId, tripId);
    // Manual links lose their trip but keep history clean: clear the assignment too.
    await this.prisma.transaction.updateMany({
      where: { workspaceId, tripId },
      data: { tripAssignment: null },
    });
    await this.prisma.trip.delete({ where: { id: tripId } });
    await this.recomputeTripAssignments(workspaceId);
  }

  /** Net spend per currency + per-category totals for transactions counted on a trip. */
  async tripSummary(
    orgId: string,
    workspaceId: string,
    tripId: string,
    accessToken: string,
  ): Promise<TripSummary> {
    await this.access.requireWorkspace(orgId, workspaceId, accessToken);
    await this.requireTrip(workspaceId, tripId);
    const rows = await this.prisma.transaction.findMany({
      where: {
        workspaceId,
        tripId,
        tripAssignment: { not: 'exempted' },
        excludeFromStats: false,
        type: { in: [...TRIP_SPEND_TYPES] },
      },
      include: {
        category: true,
        splits: { include: { category: true } },
      },
    });

    const byCurrency = new Map<string, bigint>();
    const byCategory = new Map<
      string,
      { categoryId: string | null; name: string | null; spentMinor: bigint }
    >();
    const addSpend = (categoryId: string | null, name: string | null, amount: bigint) => {
      const key = categoryId ?? '__uncategorized__';
      const entry = byCategory.get(key) ?? { categoryId, name, spentMinor: 0n };
      entry.spentMinor += amount;
      byCategory.set(key, entry);
    };

    for (const tx of rows) {
      const sign = tx.type === 'refund' ? -1n : 1n;
      byCurrency.set(tx.currency, (byCurrency.get(tx.currency) ?? 0n) + sign * tx.amountMinor);
      if (tx.splits.length > 0) {
        for (const split of tx.splits) {
          addSpend(split.categoryId, split.category?.name ?? null, sign * split.amountMinor);
        }
      } else {
        addSpend(tx.categoryId, tx.category?.name ?? null, sign * tx.amountMinor);
      }
    }

    return {
      tripId,
      spentByCurrency: [...byCurrency.entries()].map(([currency, spentMinor]) => ({
        currency,
        spentMinor: Number(spentMinor),
      })),
      transactionCount: rows.length,
      categories: [...byCategory.values()]
        .map((c) => ({
          categoryId: c.categoryId,
          name: c.name,
          spentMinor: Number(c.spentMinor),
        }))
        .sort((a, b) => b.spentMinor - a.spentMinor),
    };
  }

  // -------------------------------------------------------------- bill split

  private async requireSplitTransaction(
    orgId: string,
    workspaceId: string,
    transactionId: string,
    accessToken: string,
  ) {
    await this.access.requireWorkspace(orgId, workspaceId, accessToken);
    const tx = await this.prisma.transaction.findFirst({
      where: { id: transactionId, workspaceId },
    });
    if (!tx) throw AppError.notFound('Transaction');
    if (tx.type !== 'expense') {
      throw AppError.badRequest(
        ERROR_CODES.VALIDATION_FAILED,
        'Only expense transactions can be split',
      );
    }
    return tx;
  }

  private async findSplit(workspaceId: string, transactionId: string) {
    return this.prisma.billSplit.findUnique({ where: { transactionId } });
  }

  /** Normalizes person inputs: stable ids, at most one 'self', deduped. */
  private normalizePeople(input: CreateBillSplitDto['people']): SplitPerson[] {
    if (input.filter((p) => p.isSelf).length > 1) {
      throw AppError.badRequest(
        ERROR_CODES.VALIDATION_FAILED,
        'Only one person can be marked as "me"',
      );
    }
    const seen = new Set<string>();
    return input.map((person) => {
      const id = person.isSelf ? SELF_SPLIT_PERSON_ID : (person.id ?? `p-${randomUUID()}`);
      if (seen.has(id)) {
        throw AppError.badRequest(
          ERROR_CODES.VALIDATION_FAILED,
          'Split people must have unique ids',
        );
      }
      seen.add(id);
      return {
        id,
        name: person.name,
        ...(person.avatarColor && { avatarColor: person.avatarColor }),
        ...(person.contactPhone && { contactPhone: person.contactPhone }),
      };
    });
  }

  private encryptPeople(people: SplitPerson[]): string {
    const json = JSON.stringify(people);
    return this.pii?.encrypt(json) ?? json;
  }

  async getBillSplit(
    orgId: string,
    workspaceId: string,
    transactionId: string,
    accessToken: string,
  ): Promise<BillSplit> {
    const tx = await this.requireSplitTransaction(orgId, workspaceId, transactionId, accessToken);
    const row = await this.findSplit(workspaceId, transactionId);
    if (!row || row.workspaceId !== workspaceId) throw AppError.notFound('Bill split');
    return toBillSplit(row, this.pii, tx);
  }

  async createBillSplit(
    orgId: string,
    workspaceId: string,
    transactionId: string,
    accessToken: string,
    input: CreateBillSplitDto,
  ): Promise<BillSplit> {
    const tx = await this.requireSplitTransaction(orgId, workspaceId, transactionId, accessToken);
    const people = this.normalizePeople(input.people);
    const shares = calculateSplitShares(tx, people, [], []);
    const row = await this.prisma.billSplit.upsert({
      where: { transactionId },
      create: {
        workspaceId,
        transactionId,
        people: this.encryptPeople(people),
        shares: JSON.stringify(shares),
      },
      update: {
        people: this.encryptPeople(people),
        assignments: '[]',
        shares: JSON.stringify(shares),
        excludedItemIds: [],
      },
    });
    return toBillSplit(row, this.pii, tx);
  }

  /** Merges people/assignments/exclusions and recalculates shares, preserving settled flags. */
  async updateBillSplit(
    orgId: string,
    workspaceId: string,
    transactionId: string,
    accessToken: string,
    input: UpdateBillSplitDto,
  ): Promise<BillSplit> {
    const tx = await this.requireSplitTransaction(orgId, workspaceId, transactionId, accessToken);
    const existing = await this.findSplit(workspaceId, transactionId);
    if (!existing || existing.workspaceId !== workspaceId) throw AppError.notFound('Bill split');
    const current = toBillSplit(existing, this.pii, tx);

    const people = input.people ? this.normalizePeople(input.people) : current.people;
    const personIds = new Set(people.map((p) => p.id));
    const assignments = (input.assignments ?? current.assignments)
      .map((a) => ({
        ...a,
        personIds: a.personIds.filter((id) => personIds.has(id)),
        ...(a.customAmounts && {
          customAmounts: Object.fromEntries(
            Object.entries(a.customAmounts).filter(([id]) => personIds.has(id)),
          ),
        }),
      }))
      .filter((a) => a.personIds.length > 0);
    const excludedItemIds = input.excludedItemIds ?? current.excludedItemIds;

    const fresh = calculateSplitShares(tx, people, assignments, excludedItemIds);
    // Recalculation keeps settlement state; removed people drop out entirely.
    const shares = fresh.map((share) => {
      const prev = current.shares.find((s) => s.personId === share.personId);
      return prev?.settled
        ? {
            ...share,
            settled: true,
            settledAt: prev.settledAt,
            settlementTransactionId: prev.settlementTransactionId,
          }
        : share;
    });

    const row = await this.prisma.billSplit.update({
      where: { id: existing.id },
      data: {
        people: this.encryptPeople(people),
        assignments: JSON.stringify(assignments),
        shares: JSON.stringify(shares),
        excludedItemIds,
      },
    });
    return toBillSplit(row, this.pii, tx);
  }

  async deleteBillSplit(
    orgId: string,
    workspaceId: string,
    transactionId: string,
    accessToken: string,
  ): Promise<void> {
    const tx = await this.requireSplitTransaction(orgId, workspaceId, transactionId, accessToken);
    await this.prisma.billSplit.deleteMany({
      where: { transactionId: tx.id, workspaceId },
    });
  }

  async setBillSplitShare(
    orgId: string,
    workspaceId: string,
    transactionId: string,
    personId: string,
    accessToken: string,
    input: SetBillSplitShareDto,
  ): Promise<BillSplit> {
    const tx = await this.requireSplitTransaction(orgId, workspaceId, transactionId, accessToken);
    const existing = await this.findSplit(workspaceId, transactionId);
    if (!existing || existing.workspaceId !== workspaceId) throw AppError.notFound('Bill split');
    const split = toBillSplit(existing, this.pii, tx);
    if (!split.people.some((p) => p.id === personId)) throw AppError.notFound('Split person');
    if (personId === SELF_SPLIT_PERSON_ID && !input.settled) {
      throw AppError.badRequest(ERROR_CODES.VALIDATION_FAILED, 'Your own share is always settled');
    }
    if (input.settlementTransactionId) {
      const settlement = await this.prisma.transaction.findFirst({
        where: { id: input.settlementTransactionId, workspaceId },
        select: { id: true },
      });
      if (!settlement) throw AppError.notFound('Settlement transaction');
    }

    const now = new Date().toISOString();
    const shares = split.shares.map((share) =>
      share.personId === personId
        ? {
            ...share,
            settled: input.settled,
            settledAt: input.settled ? now : null,
            settlementTransactionId: input.settled
              ? (input.settlementTransactionId ?? share.settlementTransactionId)
              : null,
          }
        : share,
    );
    const row = await this.prisma.billSplit.update({
      where: { id: existing.id },
      data: { shares: JSON.stringify(shares) },
    });
    return toBillSplit(row, this.pii, tx);
  }

  /** Plain-text share summary for one person — the "send them their share" message. */
  async billSplitShareSummary(
    orgId: string,
    workspaceId: string,
    transactionId: string,
    personId: string,
    accessToken: string,
  ): Promise<{ text: string }> {
    const tx = await this.requireSplitTransaction(orgId, workspaceId, transactionId, accessToken);
    const existing = await this.findSplit(workspaceId, transactionId);
    if (!existing || existing.workspaceId !== workspaceId) throw AppError.notFound('Bill split');
    const split = toBillSplit(existing, this.pii, tx);
    const person = split.people.find((p) => p.id === personId);
    const share = split.shares.find((s) => s.personId === personId);
    if (!person || !share) throw AppError.notFound('Split participant');

    const excluded = new Set(split.excludedItemIds);
    const entries = splitEntries(tx);
    const lines: string[] = [];
    for (const entry of entries) {
      if (excluded.has(entry.id)) continue;
      const assignment = split.assignments.find((a) => a.receiptItemId === entry.id);
      const members = assignment
        ? assignment.personIds.filter((id) => split.people.some((p) => p.id === id))
        : split.people.map((p) => p.id);
      if (!members.includes(personId) || members.length === 0) continue;
      const custom =
        assignment?.splitMode === 'share' ? assignment.customAmounts?.[personId] : undefined;
      const amount =
        custom ??
        (assignment?.splitMode === 'share' ? 0 : Math.floor(entry.totalMinor / members.length));
      lines.push(`- ${entry.name}: ${(amount / 100).toFixed(2)} ${split.currency}`);
    }

    const payee = tx.payee ? (this.pii?.decryptOrNull(tx.payee) ?? tx.payee) : 'our bill';
    const text = [
      `Hi ${person.name}, here's your share from ${payee}:`,
      ...lines,
      `Total: ${(share.amountMinor / 100).toFixed(2)} ${split.currency}`,
      'Sent from KakeiBuddy',
    ].join('\n');
    return { text };
  }

  /** Single transaction fetch — used by the bill-split editor. */
  async getTransaction(
    orgId: string,
    workspaceId: string,
    transactionId: string,
    accessToken: string,
  ): Promise<Transaction> {
    await this.access.requireWorkspace(orgId, workspaceId, accessToken);
    const row = await this.prisma.transaction.findFirst({
      where: { id: transactionId, workspaceId },
      include: { splits: true, billSplit: { select: { id: true } } },
    });
    if (!row) throw AppError.notFound('Transaction');
    return toTransaction(row, this.pii);
  }

  /** Aggregated income + per-category expense for a calendar month (split-aware). */
  async monthSpending(
    orgId: string,
    workspaceId: string,
    accessToken: string,
    month: string,
  ): Promise<MonthSpending> {
    await this.access.requireWorkspace(orgId, workspaceId, accessToken);
    const [year = 0, mon = 1] = month.split('-').map(Number);
    const from = new Date(Date.UTC(year, mon - 1, 1));
    const to = new Date(Date.UTC(year, mon, 0, 23, 59, 59, 999));
    const rows = await this.prisma.transaction.findMany({
      where: {
        workspaceId,
        // savings/investment move money but are not spending; refunds reduce it.
        type: { in: ['expense', 'income', 'refund'] },
        excludeFromStats: false,
        occurredOn: { gte: from, lte: to },
      },
      include: {
        category: true,
        splits: { include: { category: true } },
      },
    });

    let incomeMinor = 0n;
    let currency = 'USD';
    const byCategory = new Map<
      string,
      {
        categoryId: string | null;
        name: string | null;
        kakeiboPillar: string | null;
        spentMinor: bigint;
      }
    >();
    const addSpend = (
      categoryId: string | null,
      category: { name: string; kakeiboPillar: string | null } | null,
      amount: bigint,
    ) => {
      const key = categoryId ?? '__uncategorized__';
      const entry = byCategory.get(key) ?? {
        categoryId,
        name: category?.name ?? null,
        kakeiboPillar: category?.kakeiboPillar ?? null,
        spentMinor: 0n,
      };
      entry.spentMinor += amount;
      byCategory.set(key, entry);
    };

    for (const tx of rows) {
      currency = tx.currency;
      if (tx.type === 'income') {
        incomeMinor += tx.amountMinor;
        continue;
      }
      // Refunds give money back — they reduce what was spent per category.
      const sign = tx.type === 'refund' ? -1n : 1n;
      if (tx.splits.length > 0) {
        for (const split of tx.splits) {
          addSpend(split.categoryId, split.category, sign * split.amountMinor);
        }
      } else {
        addSpend(tx.categoryId, tx.category, sign * tx.amountMinor);
      }
    }

    const categories: CategorySpending[] = [...byCategory.values()]
      .map((entry) => ({
        categoryId: entry.categoryId,
        name: entry.name,
        kakeiboPillar: entry.kakeiboPillar as CategorySpending['kakeiboPillar'],
        spentMinor: Number(entry.spentMinor),
      }))
      .sort((a, b) => b.spentMinor - a.spentMinor);

    return { workspaceId, month, currency, incomeMinor: Number(incomeMinor), categories };
  }

  async balances(
    orgId: string,
    workspaceId: string,
    accessToken: string,
  ): Promise<WorkspaceBalances> {
    await this.access.requireWorkspace(orgId, workspaceId, accessToken);
    const accounts = await this.prisma.account.findMany({
      where: { workspaceId, isActive: true },
    });
    // Personal ledgers are effectively single-currency; group anyway for correctness.
    const byCurrency = new Map<string, { accountId: string; balanceMinor: number }[]>();
    for (const account of accounts) {
      const list = byCurrency.get(account.currency) ?? [];
      list.push({ accountId: account.id, balanceMinor: Number(account.balanceMinor) });
      byCurrency.set(account.currency, list);
    }
    const [currency, items] = [...byCurrency.entries()][0] ?? ['USD', []];
    const netWorthMinor = items
      .filter((item) => {
        const account = accounts.find((a) => a.id === item.accountId);
        return account?.includeInNetWorth;
      })
      .reduce((sum, item) => sum + item.balanceMinor, 0);
    return { workspaceId, currency, netWorthMinor, accounts: items };
  }
}
