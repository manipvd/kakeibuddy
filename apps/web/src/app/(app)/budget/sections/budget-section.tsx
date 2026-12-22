'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  BUDGET_SCOPES,
  KAKEIBO_PILLARS,
  type Budget,
  type BudgetProgress,
  type BudgetScope,
  type Category,
  type KakeiboPillar,
  type UpsertBudgetInput,
} from '@kbuddy/types';
import { Alert, Button, buttonClasses, Card, Dialog, SelectField, useToast } from '@kbuddy/ui-web';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  NotebookPen,
  Pencil,
  PiggyBank,
  Plus,
  Scale,
  Trash2,
  Wand2,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { EmptyState } from '@/components/common/empty-state';
import { ColorField } from '@/components/common/forms/color-field';
import { CurrencyField } from '@/components/common/forms/currency-field';
import { Form } from '@/components/common/forms/form';
import { FormTextField } from '@/components/common/forms/form-text-field';
import { PageHeading } from '@/components/common/page-heading';
import { usePortal } from '@/components/portal-shell';
import { api, errorMessage, queryKeys } from '@/lib/api';
import { KakeiboReflectionDialog, KakeiboSetupDialog } from './kakeibo-dialogs';
import { formatMinor, parseMinor } from '@/lib/money';
import { pillarLabel, useKakeiboJapanese } from '@/lib/preferences';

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

const budgetFormSchema = z
  .object({
    scope: z.enum(BUDGET_SCOPES),
    name: z.string().trim().max(120),
    kakeiboPillar: z.enum(KAKEIBO_PILLARS).or(z.literal('')),
    categoryId: z.string(),
    amount: z.string().trim().min(1, 'Amount is required'),
    currency: z.string().trim(),
    color: z.string(),
    alertThresholdPct: z.string().trim(),
  })
  .superRefine((values, ctx) => {
    if (!parseMinor(values.amount)) {
      ctx.addIssue({
        code: 'custom',
        path: ['amount'],
        message: 'Enter an amount like 120.50',
      });
    }
    if (values.scope === 'pillar' && !values.kakeiboPillar) {
      ctx.addIssue({
        code: 'custom',
        path: ['kakeiboPillar'],
        message: 'Pick a pillar',
      });
    }
    if (values.scope === 'category' && !values.categoryId) {
      ctx.addIssue({
        code: 'custom',
        path: ['categoryId'],
        message: 'Pick a category',
      });
    }
    if (values.currency && !/^[A-Za-z]{3}$/.test(values.currency)) {
      ctx.addIssue({
        code: 'custom',
        path: ['currency'],
        message: 'Use a 3-letter code like USD',
      });
    }
    if (values.alertThresholdPct && !/^\d{1,3}$/.test(values.alertThresholdPct)) {
      ctx.addIssue({
        code: 'custom',
        path: ['alertThresholdPct'],
        message: 'Whole percent 1–100',
      });
    } else if (values.alertThresholdPct && Number(values.alertThresholdPct) > 100) {
      ctx.addIssue({
        code: 'custom',
        path: ['alertThresholdPct'],
        message: 'Must be 100 or less',
      });
    }
  });
type BudgetFormValues = z.infer<typeof budgetFormSchema>;

const budgetLabel = (budget: Budget, categories: Category[], showJa: boolean) => {
  if (budget.scope === 'overall') return 'Overall spending';
  if (budget.scope === 'pillar') {
    return `${pillarLabel(budget.kakeiboPillar ?? 'needs', showJa)} pillar`;
  }
  return categories.find((c) => c.id === budget.categoryId)?.name ?? 'Category';
};

function BudgetForm({
  budget,
  month,
  orgId,
  workspaceId,
  categories,
  fallbackCurrency,
  onDone,
}: {
  budget: BudgetProgress | null;
  month: string;
  orgId: string;
  workspaceId: string;
  categories: Category[];
  fallbackCurrency: string;
  onDone: () => void;
}) {
  const [showJa] = useKakeiboJapanese();
  const toast = useToast();
  const queryClient = useQueryClient();
  const form = useForm<BudgetFormValues>({
    resolver: zodResolver(budgetFormSchema),
    defaultValues: {
      scope: budget?.budget.scope ?? 'overall',
      name: budget?.budget.name ?? '',
      kakeiboPillar: budget?.budget.kakeiboPillar ?? '',
      categoryId: budget?.budget.categoryId ?? '',
      amount: budget ? String(budget.budget.limitMinor / 100) : '',
      currency: budget?.budget.currency ?? fallbackCurrency,
      color: budget?.budget.color ?? '#0f766e',
      alertThresholdPct: budget?.budget.alertThresholdPct
        ? String(budget.budget.alertThresholdPct)
        : '',
    },
  });
  const scope = useWatch({ control: form.control, name: 'scope' });
  const currency = budget?.budget.currency ?? fallbackCurrency;
  const expenseCategories = categories.filter((c) => c.isActive && c.type === 'expense');

  const save = useMutation({
    mutationFn: (values: BudgetFormValues) => {
      const input: UpsertBudgetInput = {
        month,
        scope: values.scope as BudgetScope,
        name: values.name || null,
        categoryId: values.scope === 'category' ? values.categoryId : null,
        kakeiboPillar: values.scope === 'pillar' ? (values.kakeiboPillar as KakeiboPillar) : null,
        limitMinor: parseMinor(values.amount)!,
        ...(values.currency.trim() && { currency: values.currency.trim().toUpperCase() }),
        color: values.color,
        alertThresholdPct: values.alertThresholdPct ? Number(values.alertThresholdPct) : null,
      };
      return api.budget.upsert(orgId, workspaceId, input);
    },
    onSuccess: () => {
      toast('Budget saved', { tone: 'success' });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.budget.progress(orgId, workspaceId, month),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.budget.kakeibo(orgId, workspaceId, month),
      });
      onDone();
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  return (
    <Form form={form} className="flex flex-col gap-4" onSubmit={(v) => save.mutate(v)}>
      <p className="text-sm text-slate-500">Budget for {monthLabel(month)}</p>
      <Controller
        control={form.control}
        name="scope"
        render={({ field, fieldState }) => (
          <SelectField
            label="Applies to"
            required
            value={field.value}
            onValueChange={field.onChange}
            error={fieldState.error?.message}
            options={BUDGET_SCOPES.map((s) => ({
              value: s,
              label:
                s === 'overall'
                  ? 'Overall spending'
                  : s === 'pillar'
                    ? 'Kakeibo pillar'
                    : 'Category',
            }))}
          />
        )}
      />
      {scope === 'pillar' && (
        <Controller
          control={form.control}
          name="kakeiboPillar"
          render={({ field, fieldState }) => (
            <SelectField
              label="Pillar"
              required
              placeholder="Pick a pillar"
              value={field.value}
              onValueChange={field.onChange}
              error={fieldState.error?.message}
              options={KAKEIBO_PILLARS.map((p) => ({ value: p, label: pillarLabel(p, showJa) }))}
            />
          )}
        />
      )}
      {scope === 'category' && (
        <Controller
          control={form.control}
          name="categoryId"
          render={({ field, fieldState }) => (
            <SelectField
              label="Category"
              required
              placeholder="Pick a category"
              value={field.value}
              onValueChange={field.onChange}
              error={fieldState.error?.message}
              options={expenseCategories.map((c) => ({ value: c.id, label: c.name }))}
            />
          )}
        />
      )}
      <FormTextField<BudgetFormValues>
        label="Name (optional)"
        name="name"
        placeholder="e.g. Weekly groceries"
      />
      <div className="grid grid-cols-2 gap-3">
        <FormTextField<BudgetFormValues>
          label={`Limit (${currency})`}
          name="amount"
          inputMode="decimal"
          placeholder="0.00"
          required
        />
        <Controller
          control={form.control}
          name="currency"
          render={({ field, fieldState }) => (
            <CurrencyField
              label="Currency"
              value={field.value}
              onValueChange={field.onChange}
              error={fieldState.error?.message}
              emptyLabel="Workspace default"
            />
          )}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Controller
          control={form.control}
          name="color"
          render={({ field, fieldState }) => (
            <ColorField
              label="Color"
              value={field.value}
              onValueChange={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />
        <FormTextField<BudgetFormValues>
          label="Alert at % of limit"
          name="alertThresholdPct"
          inputMode="numeric"
          placeholder="Optional"
        />
      </div>
      <div className="flex justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={save.isPending}>
          {budget ? 'Save budget' : 'Set budget'}
        </Button>
      </div>
    </Form>
  );
}

export function BudgetSection() {
  const { organizationId, workspaceId } = usePortal();
  const [showJa] = useKakeiboJapanese();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [month, setMonth] = useState(currentMonth);
  const [dialog, setDialog] = useState<{ open: boolean; budget: BudgetProgress | null }>({
    open: false,
    budget: null,
  });
  const [setupOpen, setSetupOpen] = useState(false);
  const [reflectOpen, setReflectOpen] = useState(false);

  const enabled = !!organizationId && !!workspaceId;
  const kakeibo = useQuery({
    queryKey: queryKeys.budget.kakeibo(organizationId, workspaceId, month),
    queryFn: () => api.budget.kakeibo(organizationId, workspaceId, month),
    enabled,
  });
  const progress = useQuery({
    queryKey: queryKeys.budget.progress(organizationId, workspaceId, month),
    queryFn: () => api.budget.progress(organizationId, workspaceId, month),
    enabled,
  });
  const categories = useQuery({
    queryKey: queryKeys.finance.categories(organizationId, workspaceId),
    queryFn: () => api.finance.categories(organizationId, workspaceId),
    enabled,
  });

  const remove = useMutation({
    mutationFn: (budget: Budget) =>
      api.budget.remove(organizationId, workspaceId, {
        month: budget.month,
        scope: budget.scope,
        categoryId: budget.categoryId,
        kakeiboPillar: budget.kakeiboPillar,
      }),
    onSuccess: () => {
      toast('Budget removed', { tone: 'success' });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.budget.progress(organizationId, workspaceId, month),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.budget.kakeibo(organizationId, workspaceId, month),
      });
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  if (!organizationId || !workspaceId) {
    return (
      <>
        <PageHeading
          eyebrow="Plan"
          title="Budget."
          description="Kakeibo pillars and monthly spending limits."
        />
        <Card>
          <EmptyState
            icon={Scale}
            title="No workspace selected"
            description="Pick a household and workspace above to manage its budget."
          >
            <Link href="/organizations/new" className={buttonClasses('secondary')}>
              Create a household
            </Link>
          </EmptyState>
        </Card>
      </>
    );
  }

  const cats = categories.data ?? [];
  const summary = kakeibo.data;
  const rows = progress.data ?? [];

  return (
    <>
      <PageHeading
        eyebrow="Plan"
        title="Budget."
        description="Kakeibo pillars and monthly spending limits."
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setReflectOpen(true)}>
              <NotebookPen size={16} /> Reflect
            </Button>
            <Button variant="secondary" onClick={() => setSetupOpen(true)}>
              <Wand2 size={16} /> Kakeibo setup
            </Button>
            <Button onClick={() => setDialog({ open: true, budget: null })}>
              <Plus size={16} /> Set budget
            </Button>
          </div>
        }
      />

      <Card className="mb-4 flex items-center justify-between">
        <button
          className="icon-button"
          aria-label="Previous month"
          onClick={() => setMonth((m) => shiftMonth(m, -1))}
        >
          <ChevronLeft size={18} />
        </button>
        <p className="text-sm font-semibold">{monthLabel(month)}</p>
        <button
          className="icon-button"
          aria-label="Next month"
          onClick={() => setMonth((m) => shiftMonth(m, 1))}
        >
          <ChevronRight size={18} />
        </button>
      </Card>

      {kakeibo.isError && <Alert tone="danger">{errorMessage(kakeibo.error)}</Alert>}
      {progress.isError && <Alert tone="danger">{errorMessage(progress.error)}</Alert>}
      {(kakeibo.isPending || progress.isPending) && (
        <div className="skeleton" role="status" aria-label="Loading budget" />
      )}

      {summary && (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {KAKEIBO_PILLARS.map((pillar) => {
            const data = summary.pillars[pillar];
            return (
              <Card key={pillar}>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  {pillarLabel(pillar, showJa)}
                </p>
                <p className="mt-1 text-lg font-semibold">
                  {formatMinor(data.spentMinor, summary.currency)}
                </p>
                <p className="text-xs text-slate-500">
                  {data.budgetedMinor != null
                    ? `of ${formatMinor(data.budgetedMinor, summary.currency)} budgeted`
                    : 'no budget set'}
                </p>
              </Card>
            );
          })}
          <Card>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Saved</p>
            <p
              className={`mt-1 text-lg font-semibold ${summary.savingsMinor >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}
            >
              {formatMinor(summary.savingsMinor, summary.currency)}
            </p>
            <p className="text-xs text-slate-500">
              income {formatMinor(summary.incomeMinor, summary.currency)}
            </p>
          </Card>
        </div>
      )}

      <h2 className="mb-3 text-sm font-semibold text-slate-800">Spending limits</h2>
      {rows.length === 0 && !progress.isPending && (
        <Card>
          <EmptyState
            icon={PiggyBank}
            title="No budgets for this month"
            description="Set an overall limit or budgets per pillar and category."
          >
            <Button onClick={() => setDialog({ open: true, budget: null })}>
              <Plus size={16} /> Set budget
            </Button>
          </EmptyState>
        </Card>
      )}

      <div className="flex flex-col gap-3">
        {rows.map((row) => {
          const pct = Math.min(Math.max(row.ratio * 100, 0), 100);
          const over = row.remainingMinor < 0;
          return (
            <Card key={row.budget.id}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold">
                    {row.budget.name ?? budgetLabel(row.budget, cats, showJa)}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {formatMinor(row.spentMinor, row.budget.currency)} of{' '}
                    {formatMinor(row.budget.limitMinor, row.budget.currency)}
                    {over
                      ? ` · over by ${formatMinor(-row.remainingMinor, row.budget.currency)}`
                      : ` · ${formatMinor(row.remainingMinor, row.budget.currency)} left`}
                    {row.budget.alertThresholdPct != null
                      ? ` · alerts at ${row.budget.alertThresholdPct}%`
                      : ''}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button
                    className="icon-button"
                    aria-label="Edit budget"
                    onClick={() => setDialog({ open: true, budget: row })}
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    className="icon-button"
                    aria-label="Remove budget"
                    disabled={remove.isPending}
                    onClick={() => {
                      if (window.confirm('Remove this budget?')) remove.mutate(row.budget);
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full ${over ? 'bg-rose-500' : ''}`}
                  style={{
                    width: `${pct}%`,
                    ...(over ? {} : { backgroundColor: row.budget.color }),
                  }}
                />
              </div>
            </Card>
          );
        })}
      </div>

      <KakeiboSetupDialog
        open={setupOpen}
        onClose={() => setSetupOpen(false)}
        orgId={organizationId}
        workspaceId={workspaceId}
        month={month}
        currency={summary?.currency ?? 'USD'}
      />
      <KakeiboReflectionDialog
        key={month}
        open={reflectOpen}
        onClose={() => setReflectOpen(false)}
        orgId={organizationId}
        workspaceId={workspaceId}
        month={month}
        summary={summary ?? null}
      />

      <Dialog
        open={dialog.open}
        title={dialog.budget ? 'Edit budget' : 'Set a budget'}
        onClose={() => setDialog({ open: false, budget: null })}
      >
        {dialog.open && (
          <BudgetForm
            key={dialog.budget?.budget.id ?? 'new'}
            budget={dialog.budget}
            month={month}
            orgId={organizationId}
            workspaceId={workspaceId}
            categories={cats}
            fallbackCurrency={summary?.currency ?? 'USD'}
            onDone={() => setDialog({ open: false, budget: null })}
          />
        )}
      </Dialog>
    </>
  );
}
