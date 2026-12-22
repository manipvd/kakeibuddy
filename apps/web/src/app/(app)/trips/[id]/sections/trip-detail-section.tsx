'use client';

import { tripStatus, type Transaction } from '@kbuddy/types';
import { Alert, Card } from '@kbuddy/ui-web';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  LineChart,
  PiggyBank,
  Plane,
  RotateCcw,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { api, errorMessage, queryKeys } from '@/lib/api';
import { formatMinor } from '@/lib/money';
import { usePortal } from '@/components/portal-shell';
import { PageHeading } from '@/components/common/page-heading';
import { EmptyState } from '@/components/common/empty-state';

const TYPE_ICONS = {
  expense: ArrowUpRight,
  income: ArrowDownLeft,
  transfer: ArrowLeftRight,
  refund: RotateCcw,
  savings: PiggyBank,
  investment: LineChart,
} as const;

export function TripDetailSection({ tripId }: { tripId: string }) {
  const { organizationId, workspaceId } = usePortal();

  const trips = useQuery({
    queryKey: queryKeys.finance.trips(organizationId, workspaceId),
    queryFn: () => api.finance.trips(organizationId, workspaceId),
    enabled: !!organizationId && !!workspaceId,
  });
  const summary = useQuery({
    queryKey: queryKeys.finance.tripSummary(organizationId, workspaceId, tripId),
    queryFn: () => api.finance.tripSummary(organizationId, workspaceId, tripId),
    enabled: !!organizationId && !!workspaceId,
  });
  const transactions = useQuery({
    queryKey: ['finance', organizationId, workspaceId, 'transactions', { tripId, pageSize: 100 }],
    queryFn: () =>
      api.finance.transactions(organizationId, workspaceId, {
        tripId,
        page: 1,
        pageSize: 100,
      }),
    enabled: !!organizationId && !!workspaceId,
  });

  if (!organizationId || !workspaceId) return null;
  const trip = trips.data?.find((t) => t.id === tripId);
  if (trips.isPending) {
    return <div className="skeleton" role="status" aria-label="Loading trip" />;
  }
  if (!trip) {
    return (
      <Card>
        <EmptyState
          icon={Plane}
          title="Trip not found"
          description="It may have been deleted, or it belongs to another workspace."
        >
          <Link href="/trips" className="text-sm font-medium text-[var(--action-primary)]">
            Back to trips
          </Link>
        </EmptyState>
      </Card>
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  const status = tripStatus(trip, today);
  const spent = summary.data?.spentByCurrency ?? [];
  const maxCategory = Math.max(1, ...(summary.data?.categories.map((c) => c.spentMinor) ?? [1]));
  const items = (transactions.data?.items ?? []).filter((t) => t.tripAssignment !== 'exempted');

  return (
    <>
      <PageHeading
        eyebrow="Trips"
        title={`${trip.icon ? `${trip.icon} ` : ''}${trip.name}`}
        description={`${trip.startDate} → ${trip.endDate} · ${status}`}
      />
      <Link
        href="/trips"
        className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"
      >
        <ArrowLeft size={14} /> All trips
      </Link>

      {summary.isError && <Alert tone="danger">{errorMessage(summary.error)}</Alert>}

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Card>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Spent</p>
          <p className="mt-1 text-xl font-semibold">
            {spent.length === 0
              ? '—'
              : spent.map((s) => formatMinor(s.spentMinor, s.currency)).join(' · ')}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {summary.data?.transactionCount ?? 0} transactions
          </p>
        </Card>
        <Card>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Budget</p>
          <p className="mt-1 text-xl font-semibold">
            {trip.budgetMinor != null && trip.currency
              ? formatMinor(trip.budgetMinor, trip.currency)
              : '—'}
          </p>
          {trip.budgetMinor != null && spent[0] && (
            <p className="mt-1 text-xs text-slate-500">
              {Math.round((spent[0].spentMinor / trip.budgetMinor) * 100)}% used
            </p>
          )}
        </Card>
        <Card>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">People</p>
          <p className="mt-1 flex items-center gap-1.5 text-xl font-semibold">
            <Users size={18} className="text-slate-400" /> {trip.people.length}
          </p>
          {trip.people.length > 0 && (
            <p className="mt-1 truncate text-xs text-slate-500">
              {trip.people.map((p) => p.name).join(', ')}
            </p>
          )}
        </Card>
      </div>

      {trip.notes && (
        <Card className="mb-4">
          <p className="text-sm text-slate-600">{trip.notes}</p>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 text-sm font-semibold">Spending by category</h2>
          {summary.isPending && <div className="skeleton" />}
          {summary.data && summary.data.categories.length === 0 && (
            <p className="text-sm text-slate-500">No trip spending yet.</p>
          )}
          <ul className="flex flex-col gap-2">
            {(summary.data?.categories ?? []).map((c) => (
              <li key={c.categoryId ?? 'none'}>
                <div className="flex justify-between text-xs">
                  <span className="truncate">{c.name ?? 'Uncategorized'}</span>
                  <span className="font-medium">
                    {formatMinor(c.spentMinor, spent[0]?.currency ?? trip.currency ?? 'USD')}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-[var(--action-primary)]"
                    style={{ width: `${(c.spentMinor / maxCategory) * 100}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="p-0">
          <h2 className="px-4 pt-4 text-sm font-semibold">Transactions</h2>
          {transactions.isPending && <div className="skeleton m-4" />}
          {items.length === 0 && !transactions.isPending && (
            <p className="px-4 py-6 text-sm text-slate-500">
              Nothing linked yet — expenses inside the trip dates attach automatically.
            </p>
          )}
          <ul className="mt-2 divide-y divide-slate-100">
            {items.map((tx: Transaction) => {
              const Icon = TYPE_ICONS[tx.type];
              const positive = tx.type === 'income' || tx.type === 'refund';
              return (
                <li key={tx.id} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="mini-icon">
                    <Icon size={15} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{tx.payee || tx.type}</p>
                    <p className="text-xs text-slate-500">{tx.occurredOn}</p>
                  </div>
                  <span className={`text-sm font-medium ${positive ? 'text-emerald-600' : ''}`}>
                    {positive ? '+' : tx.type === 'transfer' ? '' : '−'}
                    {formatMinor(tx.amountMinor, tx.currency)}
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </>
  );
}
