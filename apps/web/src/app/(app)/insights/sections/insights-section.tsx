'use client';

import { type InsightItem, type InsightSeverity, type WorkspaceInsights } from '@kbuddy/types';
import { Card } from '@kbuddy/ui-web';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ChevronLeft, ChevronRight, Info, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '@/components/common/empty-state';
import { PageHeading } from '@/components/common/page-heading';
import { usePortal } from '@/components/portal-shell';
import { api, queryKeys } from '@/lib/api';
import { formatMinor } from '@/lib/money';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const currentMonth = () => new Date().toISOString().slice(0, 7);

const shiftMonth = (month: string, delta: number) => {
  const [y = 0, m = 1] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
};

const monthLabel = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return `${MONTH_NAMES[(m ?? 1) - 1]} ${y}`;
};

const SEVERITY_STYLES: Record<InsightSeverity, { icon: typeof Info; classes: string }> = {
  critical: { icon: AlertTriangle, classes: 'border-red-200 bg-red-50' },
  warning: { icon: AlertTriangle, classes: 'border-amber-200 bg-amber-50' },
  info: { icon: Info, classes: 'border-teal-200 bg-teal-50' },
};

const KIND_LABELS: Record<InsightItem['kind'], string> = {
  category_spike: 'Category spike',
  pillar_overspend: 'Kakeibo pillar',
  budget_overspend: 'Budget',
  savings_rate: 'Savings',
  top_category: 'Top category',
};

function InsightCard({ item }: { item: InsightItem }) {
  const { icon: Icon, classes } = SEVERITY_STYLES[item.severity];
  return (
    <div className={`flex items-start gap-3 rounded-xl border p-4 ${classes}`}>
      <Icon size={18} className="mt-0.5 shrink-0 text-slate-600" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <p className="text-sm font-semibold text-slate-900">{item.title}</p>
          <span className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
            {KIND_LABELS[item.kind]}
          </span>
        </div>
        <p className="mt-1 text-sm text-slate-600">{item.detail}</p>
      </div>
    </div>
  );
}

export function InsightsSection() {
  const { organizationId, workspaceId } = usePortal();
  const [month, setMonth] = useState(currentMonth());
  const enabled = !!organizationId && !!workspaceId;

  const insights = useQuery<WorkspaceInsights>({
    queryKey: queryKeys.budget.insights(organizationId, workspaceId, month),
    queryFn: () => api.budget.insights(organizationId, workspaceId, month),
    enabled,
  });

  const data = insights.data;
  const savingsRate =
    data?.savingsRateBps != null ? `${Math.round(data.savingsRateBps / 100)}%` : '—';

  return (
    <>
      <PageHeading
        eyebrow="Budget"
        title="Insights."
        description="Rule-based spending insights for the selected month — spikes, overspend and savings rate."
      />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => setMonth(shiftMonth(month, -1))}
              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="min-w-36 text-center text-sm font-semibold">{monthLabel(month)}</span>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => setMonth(shiftMonth(month, 1))}
              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
            >
              <ChevronRight size={16} />
            </button>
          </div>
          {data && (
            <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
              <span className="text-slate-500">
                Income{' '}
                <strong className="text-slate-900">
                  {formatMinor(data.incomeMinor, data.currency)}
                </strong>
              </span>
              <span className="text-slate-500">
                Spent{' '}
                <strong className="text-slate-900">
                  {formatMinor(data.totalSpentMinor, data.currency)}
                </strong>
              </span>
              <span className="text-slate-500">
                Savings rate <strong className="text-slate-900">{savingsRate}</strong>
              </span>
            </div>
          )}
        </div>
      </Card>

      {insights.isPending && (
        <div className="skeleton" role="status" aria-label="Loading insights" />
      )}

      {data && data.items.length === 0 && (
        <Card>
          <EmptyState
            icon={Sparkles}
            title="Nothing to report"
            description="No spending insights for this month yet — record some transactions first."
          />
        </Card>
      )}

      {data && data.items.length > 0 && (
        <div className="flex flex-col gap-3">
          {data.items.map((item, index) => (
            <InsightCard key={`${item.kind}-${index}`} item={item} />
          ))}
        </div>
      )}
    </>
  );
}
