import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import * as Crypto from 'expo-crypto';
import type {
  Account,
  Category,
  CreateAccountInput,
  CreateCategoryInput,
  CreateTransactionInput,
  Transaction,
  UpdateAccountInput,
  UpdateCategoryInput,
  UpdateTransactionInput,
} from '@kbuddy/types';
import {
  adjustBalance,
  deleteTransactionRow,
  getTransaction,
  insertAccount,
  insertTransaction,
  listAccounts,
  listCategories,
  listTransactions,
  localDate,
  openDb,
  replaceSplits,
  updateAccountRow,
  updateTransactionRow,
  type LocalDb,
  type TransactionFilter,
} from './db';
import type * as SQLite from 'expo-sqlite';

export interface LocalState {
  ready: boolean;
  accounts: Account[];
  categories: Category[];
  /** All transactions, newest first (bounded by DB query limit). */
  transactions: Transaction[];
}

// Fields the on-device schema doesn't persist yet are omitted from the input.
export type LocalAccountInput = Omit<
  CreateAccountInput,
  | 'color'
  | 'icon'
  | 'excludeFromStats'
  | 'accountNumber'
  | 'isJoint'
  | 'totalLoanAmountMinor'
  | 'paymentDueDay'
  | 'maturityDate'
  | 'monthlyContributionMinor'
  | 'sortOrder'
> &
  Partial<
    Pick<
      CreateAccountInput,
      | 'color'
      | 'icon'
      | 'excludeFromStats'
      | 'accountNumber'
      | 'isJoint'
      | 'totalLoanAmountMinor'
      | 'paymentDueDay'
      | 'maturityDate'
      | 'monthlyContributionMinor'
      | 'sortOrder'
    >
  >;

interface Store extends LocalState {
  refresh: () => Promise<void>;
  transactionsFor: (filter?: TransactionFilter) => Transaction[];
  createAccount: (input: LocalAccountInput) => Promise<Account>;
  updateAccount: (id: string, patch: UpdateAccountInput) => Promise<void>;
  createCategory: (input: CreateCategoryInput) => Promise<Category>;
  updateCategory: (id: string, patch: UpdateCategoryInput) => Promise<void>;
  createTransaction: (input: CreateTransactionInput) => Promise<Transaction>;
  updateTransaction: (id: string, patch: UpdateTransactionInput) => Promise<Transaction>;
  deleteTransaction: (id: string) => Promise<void>;
}

const LocalContext = createContext<Store | null>(null);

export function useLocal(): Store {
  const ctx = useContext(LocalContext);
  if (!ctx) throw new Error('useLocal must be used inside LocalProvider');
  return ctx;
}

/** Signed balance delta a transaction applies to one account. */
function balanceDelta(
  txn: Pick<Transaction, 'type' | 'amountMinor' | 'accountId' | 'transferAccountId'>,
): { accountId: string; deltaMinor: number }[] {
  if (txn.type === 'expense') return [{ accountId: txn.accountId, deltaMinor: -txn.amountMinor }];
  if (txn.type === 'income') return [{ accountId: txn.accountId, deltaMinor: txn.amountMinor }];
  const deltas = [{ accountId: txn.accountId, deltaMinor: -txn.amountMinor }];
  if (txn.transferAccountId) {
    deltas.push({ accountId: txn.transferAccountId, deltaMinor: txn.amountMinor });
  }
  return deltas;
}

function validateSplits<T extends { categoryId: string; amountMinor: number }>(
  type: Transaction['type'],
  amountMinor: number,
  splits: T[] | undefined,
): T[] {
  if (type !== 'expense' || !splits?.length) return [];
  const sum = splits.reduce((total, s) => total + s.amountMinor, 0);
  if (sum !== amountMinor) {
    throw new Error('Split amounts must add up to the transaction amount');
  }
  return splits;
}

export function LocalProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<SQLite.SQLiteDatabase | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  const refresh = useCallback(async () => {
    if (!db) return;
    const [a, c, t] = await Promise.all([
      listAccounts(db),
      listCategories(db),
      listTransactions(db, { limit: 1000 }),
    ]);
    setAccounts(a);
    setCategories(c);
    setTransactions(t);
  }, [db]);

  useEffect(() => {
    let cancelled = false;
    void openDb().then(async (database) => {
      if (cancelled) return;
      setDb(database);
      const [a, c, t] = await Promise.all([
        listAccounts(database),
        listCategories(database),
        listTransactions(database, { limit: 1000 }),
      ]);
      if (cancelled) return;
      setAccounts(a);
      setCategories(c);
      setTransactions(t);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const requireDb = useCallback((): LocalDb['db'] => {
    if (!db) throw new Error('Local database is not ready');
    return db;
  }, [db]);

  const createAccount = useCallback(
    async (input: LocalAccountInput): Promise<Account> => {
      const database = requireDb();
      const now = new Date().toISOString();
      const id = Crypto.randomUUID();
      const sortOrder = accounts.reduce((max, a) => Math.max(max, a.sortOrder), 0) + 1;
      await insertAccount(database, {
        id,
        name: input.name,
        type: input.type,
        institution: input.institution ?? null,
        balanceMinor: input.balanceMinor ?? 0,
        currency: input.currency ?? 'USD',
        creditLimitMinor: input.creditLimitMinor ?? null,
        color: input.color ?? '#78716c',
        icon: input.icon ?? 'wallet',
        notes: input.notes ?? null,
        includeInNetWorth: input.includeInNetWorth ?? true,
        isActive: true,
        sortOrder,
        now,
      });
      await refresh();
      return (await listAccounts(database)).find((a) => a.id === id)!;
    },
    [accounts, refresh, requireDb],
  );

  const updateAccount = useCallback(
    async (id: string, patch: UpdateAccountInput) => {
      const database = requireDb();
      await updateAccountRow(
        database,
        id,
        {
          name: patch.name,
          type: patch.type,
          institution: patch.institution,
          currency: patch.currency,
          creditLimitMinor: patch.creditLimitMinor,
          color: patch.color,
          icon: patch.icon,
          notes: patch.notes,
          includeInNetWorth: patch.includeInNetWorth,
          isActive: patch.isActive,
        },
        new Date().toISOString(),
      );
      await refresh();
    },
    [refresh, requireDb],
  );

  const createCategory = useCallback(
    async (input: CreateCategoryInput): Promise<Category> => {
      const database = requireDb();
      const now = new Date().toISOString();
      const id = Crypto.randomUUID();
      const sortOrder = categories.reduce((max, c) => Math.max(max, c.sortOrder), 0) + 1;
      await database.runAsync(
        `INSERT INTO categories
          (id, name, type, icon, color, kakeibo_pillar, is_system, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
        id,
        input.name,
        input.type,
        input.icon ?? 'tag',
        input.color ?? '#78716c',
        input.kakeiboPillar ?? null,
        sortOrder,
        now,
        now,
      );
      await refresh();
      return (await listCategories(database)).find((c) => c.id === id)!;
    },
    [categories, refresh, requireDb],
  );

  const updateCategory = useCallback(
    async (id: string, patch: UpdateCategoryInput) => {
      const database = requireDb();
      const sets: string[] = [];
      const params: (string | number | null)[] = [];
      const map: Record<string, string> = {
        name: 'name',
        type: 'type',
        icon: 'icon',
        color: 'color',
        kakeiboPillar: 'kakeibo_pillar',
      };
      for (const [key, column] of Object.entries(map)) {
        const value = (patch as Record<string, unknown>)[key];
        if (value === undefined) continue;
        sets.push(`${column} = ?`);
        params.push(value as string | number | null);
      }
      if (sets.length === 0) return;
      sets.push('updated_at = ?');
      params.push(new Date().toISOString(), id);
      await database.runAsync(`UPDATE categories SET ${sets.join(', ')} WHERE id = ?`, ...params);
      await refresh();
    },
    [refresh, requireDb],
  );

  const createTransaction = useCallback(
    async (input: CreateTransactionInput): Promise<Transaction> => {
      const database = requireDb();
      const now = new Date().toISOString();
      const id = Crypto.randomUUID();
      const splits = validateSplits(input.type, input.amountMinor, input.splits);
      const sourceAccount = accounts.find((a) => a.id === input.accountId);
      const currency = input.currency ?? sourceAccount?.currency ?? 'USD';

      if (input.type === 'transfer' && !input.transferAccountId) {
        throw new Error('Choose a destination account for transfers');
      }
      if (input.type === 'transfer' && input.transferAccountId === input.accountId) {
        throw new Error('Destination account must differ from the source account');
      }

      await database.withTransactionAsync(async () => {
        await insertTransaction(database, {
          id,
          accountId: input.accountId,
          transferAccountId: input.transferAccountId ?? null,
          categoryId: input.type === 'transfer' ? null : (input.categoryId ?? null),
          type: input.type,
          amountMinor: input.amountMinor,
          currency,
          occurredOn: input.occurredOn,
          payee: input.payee ?? null,
          notes: input.notes ?? null,
          origin: input.origin ?? 'manual',
          now,
          splits: splits.map((s) => ({
            id: Crypto.randomUUID(),
            categoryId: s.categoryId,
            amountMinor: s.amountMinor,
            notes: s.notes ?? null,
          })),
        });
        for (const delta of balanceDelta({
          type: input.type,
          amountMinor: input.amountMinor,
          accountId: input.accountId,
          transferAccountId: input.transferAccountId ?? null,
        })) {
          await adjustBalance(database, delta.accountId, delta.deltaMinor, now);
        }
      });
      await refresh();
      return (await getTransaction(database, id))!;
    },
    [accounts, refresh, requireDb],
  );

  const updateTransaction = useCallback(
    async (id: string, patch: UpdateTransactionInput): Promise<Transaction> => {
      const database = requireDb();
      const existing = await getTransaction(database, id);
      if (!existing) throw new Error('Transaction not found');
      const now = new Date().toISOString();

      const nextAmount = patch.amountMinor ?? existing.amountMinor;
      const nextSplits = validateSplits(
        existing.type,
        nextAmount,
        patch.splits ??
          (existing.splits.length
            ? existing.splits.map((s) => ({
                categoryId: s.categoryId,
                amountMinor: s.amountMinor,
                notes: s.notes,
              }))
            : undefined),
      );

      await database.withTransactionAsync(async () => {
        // Reverse the old balance effect, then apply the new one.
        for (const delta of balanceDelta(existing)) {
          await adjustBalance(database, delta.accountId, -delta.deltaMinor, now);
        }
        const next = {
          ...existing,
          amountMinor: nextAmount,
          transferAccountId: existing.transferAccountId,
        };
        for (const delta of balanceDelta(next)) {
          await adjustBalance(database, delta.accountId, delta.deltaMinor, now);
        }

        await updateTransactionRow(
          database,
          id,
          {
            categoryId:
              existing.type === 'transfer' ? null : (patch.categoryId ?? existing.categoryId),
            amountMinor: nextAmount,
            currency: patch.currency ?? existing.currency,
            occurredOn: patch.occurredOn ?? existing.occurredOn,
            payee: patch.payee === undefined ? existing.payee : patch.payee,
            notes: patch.notes === undefined ? existing.notes : patch.notes,
          },
          now,
        );
        if (existing.type === 'expense') {
          await replaceSplits(
            database,
            id,
            nextSplits.map((s) => ({
              id: Crypto.randomUUID(),
              categoryId: s.categoryId,
              amountMinor: s.amountMinor,
              notes: s.notes ?? null,
            })),
          );
        } else {
          await replaceSplits(database, id, []);
        }
      });
      await refresh();
      return (await getTransaction(database, id))!;
    },
    [refresh, requireDb],
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      const database = requireDb();
      const existing = await getTransaction(database, id);
      if (!existing) return;
      const now = new Date().toISOString();
      await database.withTransactionAsync(async () => {
        for (const delta of balanceDelta(existing)) {
          await adjustBalance(database, delta.accountId, -delta.deltaMinor, now);
        }
        await deleteTransactionRow(database, id);
      });
      await refresh();
    },
    [refresh, requireDb],
  );

  const transactionsFor = useCallback(
    (filter?: TransactionFilter) => {
      if (!filter) return transactions;
      return transactions.filter((t) => {
        if (filter.type && t.type !== filter.type) return false;
        if (filter.accountId && t.accountId !== filter.accountId) return false;
        if (filter.month && !t.occurredOn.startsWith(filter.month)) return false;
        return true;
      });
    },
    [transactions],
  );

  const value = useMemo<Store>(
    () => ({
      ready: db !== null,
      accounts,
      categories,
      transactions,
      refresh,
      transactionsFor,
      createAccount,
      updateAccount,
      createCategory,
      updateCategory,
      createTransaction,
      updateTransaction,
      deleteTransaction,
    }),
    [
      db,
      accounts,
      categories,
      transactions,
      refresh,
      transactionsFor,
      createAccount,
      updateAccount,
      createCategory,
      updateCategory,
      createTransaction,
      updateTransaction,
      deleteTransaction,
    ],
  );

  return <LocalContext.Provider value={value}>{children}</LocalContext.Provider>;
}

export { localDate };
