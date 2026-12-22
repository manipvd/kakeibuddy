'use client';

import { Alert } from '@kbuddy/ui-web';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Landmark,
  LineChart,
  PiggyBank,
  Plus,
  RotateCcw,
} from 'lucide-react';
import Link from 'next/link';
import { usePortal } from '@/components/portal-shell';
import { api, errorMessage, queryKeys } from '@/lib/api';
import { formatMinor } from '@/lib/money';

const TYPE_ICONS = {
  expense: ArrowUpRight,
  income: ArrowDownLeft,
  transfer: ArrowLeftRight,
  refund: RotateCcw,
  savings: PiggyBank,
  investment: LineChart,
} as const;

/** Net worth, per-account balances and the latest transactions for the selected workspace. */
export function MoneyOverviewSection() {
  const { organizationId, workspaceId } = usePortal();
  const enabled = !!organizationId && !!workspaceId;

  const balances = useQuery({
    queryKey: queryKeys.finance.balances(organizationId, workspaceId),
    queryFn: () => api.finance.balances(organizationId, workspaceId),
    enabled,
  });
  const accounts = useQuery({
    queryKey: queryKeys.finance.accounts(organizationId, workspaceId),
    queryFn: () => api.finance.accounts(organizationId, workspaceId),
    enabled,
  });
  const transactions = useQuery({
    queryKey: queryKeys.finance.transactions(organizationId, workspaceId, 'recent'),
    queryFn: () => api.finance.transactions(organizationId, workspaceId, { page: 1, pageSize: 5 }),
    enabled,
  });
  const categories = useQuery({
    queryKey: queryKeys.finance.categories(organizationId, workspaceId),
    queryFn: () => api.finance.categories(organizationId, workspaceId),
    enabled,
  });

  if (!enabled) return null;

  const accountById = new Map((accounts.data ?? []).map((a) => [a.id, a]));
  const categoryById = new Map((categories.data ?? []).map((c) => [c.id, c]));

  return (
    <div className="dashboard-columns">
      <section className="surface-panel" aria-labelledby="money-heading">
        <div className="section-heading">
          <h2 id="money-heading">Your money</h2>
          <div className="flex gap-3">
            <Link href="/transactions" className="text-link">
              Transactions
            </Link>
            <Link href="/accounts" className="text-link">
              Accounts
            </Link>
          </div>
        </div>
        {balances.isError && <Alert tone="danger">{errorMessage(balances.error)}</Alert>}
        {balances.data && (
          <>
            <p className="mb-1 text-xs uppercase tracking-wide text-slate-500">Net worth</p>
            <p className="mb-4 text-2xl font-semibold">
              {formatMinor(balances.data.netWorthMinor, balances.data.currency)}
            </p>
            <ul className="divide-y divide-slate-100">
              {balances.data.accounts.map((item) => {
                const account = accountById.get(item.accountId);
                return (
                  <li
                    key={item.accountId}
                    className="flex items-center justify-between py-2 text-sm"
                  >
                    <span className="flex items-center gap-2 text-slate-600">
                      <Landmark size={14} />
                      {account?.name ?? 'Account'}
                    </span>
                    <span className="font-medium">
                      {formatMinor(item.balanceMinor, account?.currency ?? balances.data.currency)}
                    </span>
                  </li>
                );
              })}
            </ul>
            {balances.data.accounts.length === 0 && (
              <p className="py-2 text-sm text-slate-500">
                No accounts yet —{' '}
                <Link href="/accounts" className="text-link">
                  add your first one
                </Link>
                .
              </p>
            )}
          </>
        )}
      </section>

      <section className="surface-panel" aria-labelledby="recent-heading">
        <div className="section-heading">
          <h2 id="recent-heading">Recent activity</h2>
          <Link href="/transactions" className="text-link">
            <Plus size={14} />
            Add
          </Link>
        </div>
        {transactions.isError && <Alert tone="danger">{errorMessage(transactions.error)}</Alert>}
        <ul className="divide-y divide-slate-100">
          {(transactions.data?.items ?? []).map((tx) => {
            const Icon = TYPE_ICONS[tx.type];
            const category = tx.categoryId ? categoryById.get(tx.categoryId)?.name : null;
            return (
              <li key={tx.id} className="flex items-center gap-3 py-2 text-sm">
                <Icon size={15} className="shrink-0 text-slate-400" />
                <span className="min-w-0 flex-1 truncate">
                  {tx.payee || category || tx.type}
                  <span className="block text-xs text-slate-500">
                    {tx.occurredOn}
                    {accountById.get(tx.accountId) && ` · ${accountById.get(tx.accountId)!.name}`}
                  </span>
                </span>
                <span
                  className={`font-medium ${tx.type === 'income' ? 'text-emerald-600' : 'text-slate-700'}`}
                >
                  {tx.type === 'income' ? '+' : tx.type === 'transfer' ? '' : '−'}
                  {formatMinor(tx.amountMinor, tx.currency)}
                </span>
              </li>
            );
          })}
          {transactions.data?.total === 0 && (
            <li className="py-3 text-sm text-slate-500">
              Nothing recorded yet —{' '}
              <Link href="/transactions" className="text-link">
                add a transaction
              </Link>
              .
            </li>
          )}
        </ul>
      </section>
    </div>
  );
}
