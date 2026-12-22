import * as Crypto from 'expo-crypto';
import * as SQLite from 'expo-sqlite';
import type {
  Account,
  AccountType,
  Category,
  CategoryType,
  KakeiboPillar,
  Transaction,
  TransactionSplit,
  TransactionType,
} from '@kbuddy/types';

export const DB_NAME = 'kakeibuddy-local.db';

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  institution TEXT,
  balance_minor INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  credit_limit_minor INTEGER,
  interest_rate_bps INTEGER,
  color TEXT NOT NULL DEFAULT '#78716c',
  icon TEXT NOT NULL DEFAULT 'wallet',
  notes TEXT,
  include_in_net_worth INTEGER NOT NULL DEFAULT 1,
  exclude_from_stats INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  parent_id TEXT,
  icon TEXT NOT NULL DEFAULT 'tag',
  color TEXT NOT NULL DEFAULT '#78716c',
  kakeibo_pillar TEXT,
  is_system INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  transfer_account_id TEXT REFERENCES accounts(id),
  category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
  type TEXT NOT NULL,
  amount_minor INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  occurred_on TEXT NOT NULL,
  payee TEXT,
  notes TEXT,
  origin TEXT NOT NULL DEFAULT 'manual',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(occurred_on DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_account ON transactions(account_id);

CREATE TABLE IF NOT EXISTS transaction_splits (
  id TEXT PRIMARY KEY,
  transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES categories(id),
  amount_minor INTEGER NOT NULL,
  notes TEXT
);
CREATE INDEX IF NOT EXISTS idx_splits_transaction ON transaction_splits(transaction_id);
`;

const SYSTEM_CATEGORIES: {
  name: string;
  type: 'expense' | 'income';
  pillar: KakeiboPillar | null;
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

export interface LocalDb {
  db: SQLite.SQLiteDatabase;
}

let instance: SQLite.SQLiteDatabase | null = null;

export async function openDb(): Promise<SQLite.SQLiteDatabase> {
  if (instance) return instance;
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  await db.execAsync(SCHEMA);
  await seedSystemCategories(db);
  instance = db;
  return db;
}

async function seedSystemCategories(db: SQLite.SQLiteDatabase) {
  const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM categories');
  if ((row?.n ?? 0) > 0) return;
  const now = new Date().toISOString();
  for (const [i, c] of SYSTEM_CATEGORIES.entries()) {
    await db.runAsync(
      `INSERT INTO categories
        (id, name, type, icon, color, kakeibo_pillar, is_system, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, 'tag', '#78716c', ?, 1, ?, ?, ?)`,
      Crypto.randomUUID(),
      c.name,
      c.type,
      c.pillar,
      i,
      now,
      now,
    );
  }
}

// --- Row mappers -----------------------------------------------------------

interface AccountRow {
  id: string;
  name: string;
  type: AccountType;
  institution: string | null;
  balance_minor: number;
  currency: string;
  credit_limit_minor: number | null;
  interest_rate_bps: number | null;
  color: string;
  icon: string;
  notes: string | null;
  include_in_net_worth: number;
  exclude_from_stats: number;
  is_active: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export function toAccount(row: AccountRow): Account {
  return {
    id: row.id,
    workspaceId: 'local',
    name: row.name,
    type: row.type,
    institution: row.institution,
    balanceMinor: row.balance_minor,
    currency: row.currency,
    creditLimitMinor: row.credit_limit_minor,
    interestRateBps: row.interest_rate_bps,
    color: row.color,
    icon: row.icon,
    notes: row.notes,
    includeInNetWorth: row.include_in_net_worth === 1,
    excludeFromStats: row.exclude_from_stats === 1,
    isActive: row.is_active === 1,
    sortOrder: row.sort_order,
    // The local schema doesn't store these cloud-only account details.
    accountNumber: null,
    isJoint: false,
    totalLoanAmountMinor: null,
    paymentDueDay: null,
    maturityDate: null,
    monthlyContributionMinor: null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

interface CategoryRow {
  id: string;
  name: string;
  type: CategoryType;
  parent_id: string | null;
  icon: string;
  color: string;
  kakeibo_pillar: KakeiboPillar | null;
  is_system: number;
  is_active: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export function toCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    workspaceId: null,
    name: row.name,
    type: row.type,
    parentId: row.parent_id,
    icon: row.icon,
    color: row.color,
    kakeiboPillar: row.kakeibo_pillar,
    isSystem: row.is_system === 1,
    isActive: row.is_active === 1,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

interface TransactionRow {
  id: string;
  account_id: string;
  transfer_account_id: string | null;
  category_id: string | null;
  type: TransactionType;
  amount_minor: number;
  currency: string;
  occurred_on: string;
  payee: string | null;
  notes: string | null;
  origin: Transaction['origin'];
  created_at: string;
  updated_at: string;
}

export function toTransaction(row: TransactionRow, splits: TransactionSplit[]): Transaction {
  return {
    id: row.id,
    workspaceId: 'local',
    accountId: row.account_id,
    transferAccountId: row.transfer_account_id,
    categoryId: row.category_id,
    type: row.type,
    amountMinor: row.amount_minor,
    currency: row.currency,
    occurredOn: row.occurred_on,
    payee: row.payee,
    notes: row.notes,
    origin: row.origin,
    labels: [],
    goalId: null,
    tripId: null,
    tripAssignment: null,
    expenseItems: [],
    receipts: [],
    isReviewed: false,
    excludeFromStats: false,
    hasBillSplit: false,
    splits,
    createdBy: 'local',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// --- Queries ----------------------------------------------------------------

export async function listAccounts(db: SQLite.SQLiteDatabase): Promise<Account[]> {
  const rows = await db.getAllAsync<AccountRow>(
    'SELECT * FROM accounts ORDER BY sort_order, created_at',
  );
  return rows.map(toAccount);
}

export async function listCategories(db: SQLite.SQLiteDatabase): Promise<Category[]> {
  const rows = await db.getAllAsync<CategoryRow>(
    'SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order, name',
  );
  return rows.map(toCategory);
}

export interface TransactionFilter {
  type?: TransactionType;
  accountId?: string;
  month?: string; // YYYY-MM
  limit?: number;
}

export async function listTransactions(
  db: SQLite.SQLiteDatabase,
  filter: TransactionFilter = {},
): Promise<Transaction[]> {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (filter.type) {
    where.push('type = ?');
    params.push(filter.type);
  }
  if (filter.accountId) {
    where.push('account_id = ?');
    params.push(filter.accountId);
  }
  if (filter.month) {
    where.push("occurred_on LIKE ? || '-%'");
    params.push(filter.month);
  }
  const limit = Math.min(filter.limit ?? 500, 2000);
  const rows = await db.getAllAsync<TransactionRow>(
    `SELECT * FROM transactions ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY occurred_on DESC, created_at DESC LIMIT ?`,
    ...params,
    limit,
  );
  return attachSplits(db, rows);
}

export async function getTransaction(
  db: SQLite.SQLiteDatabase,
  id: string,
): Promise<Transaction | null> {
  const row = await db.getFirstAsync<TransactionRow>('SELECT * FROM transactions WHERE id = ?', id);
  if (!row) return null;
  const [txn] = await attachSplits(db, [row]);
  return txn ?? null;
}

async function attachSplits(
  db: SQLite.SQLiteDatabase,
  rows: TransactionRow[],
): Promise<Transaction[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const placeholders = ids.map(() => '?').join(',');
  const splitRows = await db.getAllAsync<{
    id: string;
    transaction_id: string;
    category_id: string;
    amount_minor: number;
    notes: string | null;
  }>(`SELECT * FROM transaction_splits WHERE transaction_id IN (${placeholders})`, ...ids);
  const byTxn = new Map<string, TransactionSplit[]>();
  for (const s of splitRows) {
    const list = byTxn.get(s.transaction_id) ?? [];
    list.push({
      id: s.id,
      transactionId: s.transaction_id,
      categoryId: s.category_id,
      amountMinor: s.amount_minor,
      notes: s.notes,
    });
    byTxn.set(s.transaction_id, list);
  }
  return rows.map((row) => toTransaction(row, byTxn.get(row.id) ?? []));
}

// --- Mutations (called inside db.withTransactionAsync) -----------------------

export async function insertAccount(
  db: SQLite.SQLiteDatabase,
  input: {
    id: string;
    name: string;
    type: AccountType;
    institution: string | null;
    balanceMinor: number;
    currency: string;
    creditLimitMinor: number | null;
    color: string;
    icon: string;
    notes: string | null;
    includeInNetWorth: boolean;
    isActive: boolean;
    sortOrder: number;
    now: string;
  },
) {
  await db.runAsync(
    `INSERT INTO accounts
      (id, name, type, institution, balance_minor, currency, credit_limit_minor, color, icon,
       notes, include_in_net_worth, is_active, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    input.id,
    input.name,
    input.type,
    input.institution,
    input.balanceMinor,
    input.currency,
    input.creditLimitMinor,
    input.color,
    input.icon,
    input.notes,
    input.includeInNetWorth ? 1 : 0,
    input.isActive ? 1 : 0,
    input.sortOrder,
    input.now,
    input.now,
  );
}

export async function updateAccountRow(
  db: SQLite.SQLiteDatabase,
  id: string,
  patch: Partial<{
    name: string;
    type: AccountType;
    institution: string | null;
    currency: string;
    creditLimitMinor: number | null;
    color: string;
    icon: string;
    notes: string | null;
    includeInNetWorth: boolean;
    isActive: boolean;
    sortOrder: number;
  }>,
  now: string,
) {
  const sets: string[] = [];
  const params: (string | number | null)[] = [];
  const map: Record<string, string> = {
    name: 'name',
    type: 'type',
    institution: 'institution',
    currency: 'currency',
    creditLimitMinor: 'credit_limit_minor',
    color: 'color',
    icon: 'icon',
    notes: 'notes',
    includeInNetWorth: 'include_in_net_worth',
    isActive: 'is_active',
    sortOrder: 'sort_order',
  };
  for (const [key, column] of Object.entries(map)) {
    const value = (patch as Record<string, unknown>)[key];
    if (value === undefined) continue;
    sets.push(`${column} = ?`);
    params.push(typeof value === 'boolean' ? (value ? 1 : 0) : (value as string | number | null));
  }
  if (sets.length === 0) return;
  sets.push('updated_at = ?');
  params.push(now, id);
  await db.runAsync(`UPDATE accounts SET ${sets.join(', ')} WHERE id = ?`, ...params);
}

export async function accountBalance(db: SQLite.SQLiteDatabase, id: string): Promise<number> {
  const row = await db.getFirstAsync<{ balance_minor: number }>(
    'SELECT balance_minor FROM accounts WHERE id = ?',
    id,
  );
  return row?.balance_minor ?? 0;
}

export async function adjustBalance(
  db: SQLite.SQLiteDatabase,
  id: string,
  deltaMinor: number,
  now: string,
) {
  await db.runAsync(
    'UPDATE accounts SET balance_minor = balance_minor + ?, updated_at = ? WHERE id = ?',
    deltaMinor,
    now,
    id,
  );
}

export async function insertTransaction(
  db: SQLite.SQLiteDatabase,
  txn: {
    id: string;
    accountId: string;
    transferAccountId: string | null;
    categoryId: string | null;
    type: TransactionType;
    amountMinor: number;
    currency: string;
    occurredOn: string;
    payee: string | null;
    notes: string | null;
    origin: Transaction['origin'];
    now: string;
    splits: { id: string; categoryId: string; amountMinor: number; notes: string | null }[];
  },
) {
  await db.runAsync(
    `INSERT INTO transactions
      (id, account_id, transfer_account_id, category_id, type, amount_minor, currency,
       occurred_on, payee, notes, origin, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    txn.id,
    txn.accountId,
    txn.transferAccountId,
    txn.categoryId,
    txn.type,
    txn.amountMinor,
    txn.currency,
    txn.occurredOn,
    txn.payee,
    txn.notes,
    txn.origin,
    txn.now,
    txn.now,
  );
  for (const split of txn.splits) {
    await db.runAsync(
      'INSERT INTO transaction_splits (id, transaction_id, category_id, amount_minor, notes) VALUES (?, ?, ?, ?, ?)',
      split.id,
      txn.id,
      split.categoryId,
      split.amountMinor,
      split.notes,
    );
  }
}

export async function updateTransactionRow(
  db: SQLite.SQLiteDatabase,
  id: string,
  patch: Partial<{
    categoryId: string | null;
    amountMinor: number;
    currency: string;
    occurredOn: string;
    payee: string | null;
    notes: string | null;
  }>,
  now: string,
) {
  const sets: string[] = [];
  const params: (string | number | null)[] = [];
  const map: Record<string, string> = {
    categoryId: 'category_id',
    amountMinor: 'amount_minor',
    currency: 'currency',
    occurredOn: 'occurred_on',
    payee: 'payee',
    notes: 'notes',
  };
  for (const [key, column] of Object.entries(map)) {
    const value = (patch as Record<string, unknown>)[key];
    if (value === undefined) continue;
    sets.push(`${column} = ?`);
    params.push(value as string | number | null);
  }
  if (sets.length === 0) return;
  sets.push('updated_at = ?');
  params.push(now, id);
  await db.runAsync(`UPDATE transactions SET ${sets.join(', ')} WHERE id = ?`, ...params);
}

export async function replaceSplits(
  db: SQLite.SQLiteDatabase,
  transactionId: string,
  splits: { id: string; categoryId: string; amountMinor: number; notes: string | null }[],
) {
  await db.runAsync('DELETE FROM transaction_splits WHERE transaction_id = ?', transactionId);
  for (const split of splits) {
    await db.runAsync(
      'INSERT INTO transaction_splits (id, transaction_id, category_id, amount_minor, notes) VALUES (?, ?, ?, ?, ?)',
      split.id,
      transactionId,
      split.categoryId,
      split.amountMinor,
      split.notes,
    );
  }
}

export async function deleteTransactionRow(db: SQLite.SQLiteDatabase, id: string) {
  await db.runAsync('DELETE FROM transactions WHERE id = ?', id);
}

// --- Derived helpers ---------------------------------------------------------

export interface KakeiboMonth {
  month: string;
  incomeMinor: number;
  /** pillar → spent minor */
  pillars: Record<KakeiboPillar, number>;
  uncategorizedMinor: number;
  totalSpentMinor: number;
}

export function summarizeMonth(transactions: Transaction[], categories: Category[]): KakeiboMonth {
  const now = new Date();
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return summarizeMonthFor(transactions, categories, month);
}

export function summarizeMonthFor(
  transactions: Transaction[],
  categories: Category[],
  month: string,
): KakeiboMonth {
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const result: KakeiboMonth = {
    month,
    incomeMinor: 0,
    pillars: { needs: 0, wants: 0, cultural: 0, unexpected: 0 },
    uncategorizedMinor: 0,
    totalSpentMinor: 0,
  };
  for (const txn of transactions) {
    if (!txn.occurredOn.startsWith(month)) continue;
    if (txn.type === 'income') {
      result.incomeMinor += txn.amountMinor;
      continue;
    }
    if (txn.type !== 'expense') continue;
    result.totalSpentMinor += txn.amountMinor;
    const addSpend = (categoryId: string | null, amountMinor: number) => {
      const pillar = categoryId ? categoryById.get(categoryId)?.kakeiboPillar : null;
      if (pillar) result.pillars[pillar] += amountMinor;
      else result.uncategorizedMinor += amountMinor;
    };
    if (txn.splits.length > 0) {
      for (const split of txn.splits) addSpend(split.categoryId, split.amountMinor);
    } else {
      addSpend(txn.categoryId, txn.amountMinor);
    }
  }
  return result;
}

/** Local calendar date as YYYY-MM-DD (unlike toISOString, which is UTC). */
export function localDate(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
