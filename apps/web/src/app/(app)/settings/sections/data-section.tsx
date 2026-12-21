'use client';

import { Button, Card, useToast } from '@kbuddy/ui-web';
import { useState } from 'react';
import { usePortal } from '@/components/portal-shell';
import { api, errorMessage } from '@/lib/api';

const PAGE_SIZE = 200;

async function fetchAllTransactions(orgId: string, workspaceId: string) {
  const items = [];
  for (let page = 1; ; page += 1) {
    const result = await api.finance.transactions(orgId, workspaceId, {
      page,
      pageSize: PAGE_SIZE,
    });
    items.push(...result.items);
    if (items.length >= result.total || result.items.length === 0) return items;
  }
}

function monthOffset(offset: number) {
  const d = new Date();
  d.setMonth(d.getMonth() - offset);
  return d.toISOString().slice(0, 7);
}

export function DataSection() {
  const { organizationId, workspaceId } = usePortal();
  const toast = useToast();
  const [exporting, setExporting] = useState(false);

  const exportData = async () => {
    if (!organizationId || !workspaceId) return;
    setExporting(true);
    try {
      const [accounts, categories, transactions, balances, goals, recurring, loans, jobs] =
        await Promise.all([
          api.finance.accounts(organizationId, workspaceId),
          api.finance.categories(organizationId, workspaceId),
          fetchAllTransactions(organizationId, workspaceId),
          api.finance.balances(organizationId, workspaceId),
          api.budget.goals(organizationId, workspaceId),
          api.budget.recurring(organizationId, workspaceId),
          api.budget.loans(organizationId, workspaceId),
          api.capture.jobs(organizationId, workspaceId),
        ]);
      // Budgets are stored per month — collect the last 12 months.
      const budgetMonths = await Promise.all(Array.from({ length: 12 }, (_, i) => monthOffset(i)));
      const budgets = (
        await Promise.all(
          budgetMonths.map((month) =>
            api.budget.list(organizationId, workspaceId, month).catch(() => []),
          ),
        )
      ).flat();

      const payload = {
        meta: {
          app: 'kakeibuddy-web',
          exportedAt: new Date().toISOString(),
          organizationId,
          workspaceId,
        },
        accounts,
        categories,
        transactions,
        balances,
        goals,
        recurringRules: recurring,
        loans,
        budgets,
        captureJobs: jobs,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kakeibuddy-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast(`Exported ${transactions.length} transactions and related data.`, {
        tone: 'success',
      });
    } catch (error) {
      toast(errorMessage(error), { tone: 'danger' });
    } finally {
      setExporting(false);
    }
  };

  return (
    <Card>
      <div className="flex max-w-md flex-col gap-5">
        <div>
          <h2 className="text-lg font-semibold">Your data</h2>
          <p className="mt-1 text-sm text-slate-500">
            Download a JSON snapshot of this workspace — accounts, transactions, categories,
            budgets, goals, loans and recurring rules.
          </p>
        </div>
        <div>
          <Button type="button" onClick={exportData} loading={exporting}>
            Export workspace data
          </Button>
        </div>
      </div>
    </Card>
  );
}
