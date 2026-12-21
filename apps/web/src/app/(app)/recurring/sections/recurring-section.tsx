'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  RECURRENCE_FREQUENCIES,
  type Account,
  type Category,
  type CreateRecurringRuleInput,
  type RecurrenceFrequency,
  type RecurringRule,
  type UpdateRecurringRuleInput,
} from '@kbuddy/types';
import {
  Alert,
  Button,
  buttonClasses,
  Card,
  CheckboxField,
  Dialog,
  SelectField,
  useToast,
} from '@kbuddy/ui-web';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pause, Pencil, Play, Plus, Repeat } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { EmptyState } from '@/components/common/empty-state';
import { Form } from '@/components/common/forms/form';
import { FormTextField } from '@/components/common/forms/form-text-field';
import { PageHeading } from '@/components/common/page-heading';
import { usePortal } from '@/components/portal-shell';
import { api, errorMessage, queryKeys } from '@/lib/api';
import { formatMinor, minorToInput, parseMinor } from '@/lib/money';

const FREQUENCY_LABELS: Record<RecurrenceFrequency, string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  biweekly: 'Every two weeks',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  yearly: 'Yearly',
};

const RECURRING_TYPES = ['expense', 'income', 'transfer'] as const;
const TYPE_LABELS: Record<(typeof RECURRING_TYPES)[number], string> = {
  expense: 'Expense',
  income: 'Income',
  transfer: 'Transfer',
};

const recurringFormSchema = z
  .object({
    name: z.string().trim().max(120),
    accountId: z.string().uuid('Pick an account'),
    transferAccountId: z.string(),
    categoryId: z.string(),
    type: z.enum(RECURRING_TYPES),
    amount: z.string().trim().min(1, 'Amount is required'),
    frequency: z.enum(RECURRENCE_FREQUENCIES),
    nextRunOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date'),
    endsOn: z.string(),
    autopay: z.boolean(),
    weekdaysOnly: z.boolean(),
    payee: z.string().trim().max(200),
    notes: z.string().max(4000),
  })
  .superRefine((values, ctx) => {
    if (!parseMinor(values.amount)) {
      ctx.addIssue({
        code: 'custom',
        path: ['amount'],
        message: 'Enter an amount like 120.50',
      });
    }
    if (values.endsOn && !/^\d{4}-\d{2}-\d{2}$/.test(values.endsOn)) {
      ctx.addIssue({
        code: 'custom',
        path: ['endsOn'],
        message: 'Use a valid date',
      });
    }
    if (values.type === 'transfer') {
      if (!values.transferAccountId) {
        ctx.addIssue({
          code: 'custom',
          path: ['transferAccountId'],
          message: 'Pick the destination account',
        });
      } else if (values.transferAccountId === values.accountId) {
        ctx.addIssue({
          code: 'custom',
          path: ['transferAccountId'],
          message: 'Destination must differ from the source',
        });
      }
    }
  });
type RecurringFormValues = z.infer<typeof recurringFormSchema>;

const today = () => new Date().toISOString().slice(0, 10);

const toFormValues = (rule: RecurringRule | null): RecurringFormValues => ({
  name: rule?.name ?? '',
  accountId: rule?.accountId ?? '',
  transferAccountId: rule?.transferAccountId ?? '',
  categoryId: rule?.categoryId ?? '',
  type: rule?.type ?? 'expense',
  amount: rule ? minorToInput(rule.amountMinor) : '',
  frequency: rule?.frequency ?? 'monthly',
  nextRunOn: rule?.nextRunOn ?? today(),
  endsOn: rule?.endsOn ?? '',
  autopay: rule?.autopay ?? false,
  weekdaysOnly: rule?.weekdaysOnly ?? false,
  payee: rule?.payee ?? '',
  notes: rule?.notes ?? '',
});

function RecurringForm({
  rule,
  orgId,
  workspaceId,
  accounts,
  categories,
  onDone,
}: {
  rule: RecurringRule | null;
  orgId: string;
  workspaceId: string;
  accounts: Account[];
  categories: Category[];
  onDone: () => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const form = useForm<RecurringFormValues>({
    resolver: zodResolver(recurringFormSchema),
    defaultValues: toFormValues(rule),
  });
  const type = useWatch({ control: form.control, name: 'type' });
  const accountId = useWatch({ control: form.control, name: 'accountId' });
  const currency =
    accounts.find((a) => a.id === accountId)?.currency ?? accounts[0]?.currency ?? 'USD';
  const categoryOptions = categories
    .filter((c) => c.isActive && c.type === type)
    .map((c) => ({ value: c.id, label: c.name }));

  const save = useMutation({
    mutationFn: (values: RecurringFormValues) => {
      const shared = {
        name: values.name || null,
        accountId: values.accountId,
        transferAccountId: values.type === 'transfer' ? values.transferAccountId || null : null,
        categoryId: values.type === 'transfer' ? null : values.categoryId || null,
        type: values.type,
        amountMinor: parseMinor(values.amount)!,
        currency,
        payee: values.type === 'transfer' ? null : values.payee || null,
        notes: values.notes || null,
        frequency: values.frequency,
        nextRunOn: values.nextRunOn,
        endsOn: values.endsOn || null,
        autopay: values.autopay,
        weekdaysOnly: values.weekdaysOnly,
      };
      return rule
        ? api.budget.updateRecurring(orgId, workspaceId, rule.id, {
            ...shared,
          } satisfies UpdateRecurringRuleInput)
        : api.budget.createRecurring(orgId, workspaceId, {
            ...shared,
          } satisfies CreateRecurringRuleInput);
    },
    onSuccess: () => {
      toast(rule ? 'Rule updated' : 'Rule created', { tone: 'success' });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.budget.recurring(orgId, workspaceId),
      });
      onDone();
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  const select = (
    name: 'accountId' | 'transferAccountId' | 'categoryId' | 'type' | 'frequency',
    label: string,
    options: { value: string; label: string }[],
    placeholder?: string,
    required = true,
  ) => (
    <Controller
      key={name}
      control={form.control}
      name={name}
      render={({ field, fieldState }) => (
        <SelectField
          label={label}
          required={required}
          placeholder={placeholder}
          value={field.value}
          onValueChange={field.onChange}
          error={fieldState.error?.message}
          options={options}
        />
      )}
    />
  );

  return (
    <Form form={form} className="flex flex-col gap-4" onSubmit={(v) => save.mutate(v)}>
      <FormTextField<RecurringFormValues>
        label="Name (optional)"
        name="name"
        placeholder="e.g. Monthly rent"
      />
      {select(
        'accountId',
        type === 'transfer' ? 'From account' : 'Account',
        accounts
          .filter((a) => a.isActive)
          .map((a) => ({ value: a.id, label: `${a.name} (${a.currency})` })),
        'Pick an account',
      )}
      {select(
        'type',
        'Type',
        RECURRING_TYPES.map((t) => ({ value: t, label: TYPE_LABELS[t] })),
      )}
      {type === 'transfer' &&
        select(
          'transferAccountId',
          'To account',
          accounts
            .filter((a) => a.isActive && a.id !== accountId)
            .map((a) => ({ value: a.id, label: `${a.name} (${a.currency})` })),
          'Pick destination',
        )}
      {type !== 'transfer' &&
        select('categoryId', 'Category', categoryOptions, 'Uncategorized', false)}
      <div className="grid grid-cols-2 gap-3">
        <FormTextField<RecurringFormValues>
          label={`Amount (${currency})`}
          name="amount"
          inputMode="decimal"
          placeholder="0.00"
          required
        />
        {select(
          'frequency',
          'Repeats',
          RECURRENCE_FREQUENCIES.map((f) => ({ value: f, label: FREQUENCY_LABELS[f] })),
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <FormTextField<RecurringFormValues>
          label="Next run"
          name="nextRunOn"
          type="date"
          required
        />
        <FormTextField<RecurringFormValues> label="Ends on (optional)" name="endsOn" type="date" />
      </div>
      {type !== 'transfer' && (
        <FormTextField<RecurringFormValues>
          label="Payee"
          name="payee"
          placeholder="e.g. Landlord, Salary"
        />
      )}
      <FormTextField<RecurringFormValues> label="Notes" name="notes" />
      <div className="flex flex-col gap-2">
        <Controller
          control={form.control}
          name="autopay"
          render={({ field }) => (
            <CheckboxField
              label="Autopay"
              hint="Marks this rule as an automatic payment."
              checked={field.value}
              onChange={field.onChange}
            />
          )}
        />
        <Controller
          control={form.control}
          name="weekdaysOnly"
          render={({ field }) => (
            <CheckboxField
              label="Weekdays only"
              hint="Weekend occurrences post on the following Monday."
              checked={field.value}
              onChange={field.onChange}
            />
          )}
        />
      </div>
      <div className="flex justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={save.isPending}>
          {rule ? 'Save changes' : 'Create rule'}
        </Button>
      </div>
    </Form>
  );
}

export function RecurringSection() {
  const { organizationId, workspaceId } = usePortal();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<{ open: boolean; rule: RecurringRule | null }>({
    open: false,
    rule: null,
  });

  const enabled = !!organizationId && !!workspaceId;
  const rules = useQuery({
    queryKey: queryKeys.budget.recurring(organizationId, workspaceId),
    queryFn: () => api.budget.recurring(organizationId, workspaceId),
    enabled,
  });
  const accounts = useQuery({
    queryKey: queryKeys.finance.accounts(organizationId, workspaceId),
    queryFn: () => api.finance.accounts(organizationId, workspaceId),
    enabled,
  });
  const categories = useQuery({
    queryKey: queryKeys.finance.categories(organizationId, workspaceId),
    queryFn: () => api.finance.categories(organizationId, workspaceId),
    enabled,
  });

  const run = useMutation({
    mutationFn: () => api.budget.runRecurring(organizationId, workspaceId),
    onSuccess: (result) => {
      toast(
        result.generated > 0
          ? `${result.generated} transaction${result.generated === 1 ? '' : 's'} created`
          : 'No recurring transactions were due',
        { tone: 'success' },
      );
      void queryClient.invalidateQueries({
        queryKey: ['finance', organizationId, workspaceId, 'transactions'],
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.finance.accounts(organizationId, workspaceId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.finance.balances(organizationId, workspaceId),
      });
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  const setActive = useMutation({
    mutationFn: async ({ rule, isActive }: { rule: RecurringRule; isActive: boolean }) => {
      if (isActive) {
        await api.budget.updateRecurring(organizationId, workspaceId, rule.id, {
          isActive: true,
        });
      } else {
        await api.budget.deleteRecurring(organizationId, workspaceId, rule.id);
      }
    },
    onSuccess: (_data, { isActive }) => {
      toast(isActive ? 'Rule reactivated' : 'Rule paused', { tone: 'success' });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.budget.recurring(organizationId, workspaceId),
      });
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  if (!organizationId || !workspaceId) {
    return (
      <>
        <PageHeading
          eyebrow="Plan"
          title="Recurring."
          description="Rent, salary and subscriptions on autopilot."
        />
        <Card>
          <EmptyState
            icon={Repeat}
            title="No workspace selected"
            description="Pick a household and workspace above to manage recurring rules."
          >
            <Link href="/organizations/new" className={buttonClasses('secondary')}>
              Create a household
            </Link>
          </EmptyState>
        </Card>
      </>
    );
  }

  const accountName = (id: string | null) =>
    id ? (accounts.data?.find((a) => a.id === id)?.name ?? 'Account') : '—';
  const categoryName = (id: string | null) =>
    id ? (categories.data?.find((c) => c.id === id)?.name ?? 'Category') : null;

  return (
    <>
      <PageHeading
        eyebrow="Plan"
        title="Recurring."
        description="Rent, salary and subscriptions on autopilot."
        action={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => run.mutate()} loading={run.isPending}>
              <Play size={16} /> Run due now
            </Button>
            <Button onClick={() => setDialog({ open: true, rule: null })}>
              <Plus size={16} /> Add rule
            </Button>
          </div>
        }
      />

      {rules.isError && <Alert tone="danger">{errorMessage(rules.error)}</Alert>}
      {rules.isPending && (
        <div className="skeleton" role="status" aria-label="Loading recurring rules" />
      )}

      {rules.data?.length === 0 && (
        <Card>
          <EmptyState
            icon={Repeat}
            title="No recurring rules"
            description="Add rent, salary or subscriptions and let them post automatically."
          >
            <Button onClick={() => setDialog({ open: true, rule: null })}>
              <Plus size={16} /> Add rule
            </Button>
          </EmptyState>
        </Card>
      )}

      <div className="flex flex-col gap-3">
        {rules.data?.map((rule) => {
          const income = rule.type === 'income';
          const transfer = rule.type === 'transfer';
          return (
            <Card key={rule.id} className={rule.isActive ? '' : 'opacity-60'}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold">
                    {rule.name ||
                      rule.payee ||
                      categoryName(rule.categoryId) ||
                      accountName(rule.accountId)}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {TYPE_LABELS[rule.type]} · {FREQUENCY_LABELS[rule.frequency]} · next{' '}
                    {rule.nextRunOn}
                    {rule.endsOn ? ` · ends ${rule.endsOn}` : ''}
                    {rule.autopay ? ' · autopay' : ''}
                    {rule.weekdaysOnly ? ' · weekdays' : ''}
                    {!rule.isActive && ' · paused'}
                  </p>
                  <p className="text-xs text-slate-500">
                    {transfer
                      ? `${accountName(rule.accountId)} → ${accountName(rule.transferAccountId)}`
                      : `${accountName(rule.accountId)}${categoryName(rule.categoryId) ? ` · ${categoryName(rule.categoryId)}` : ''}`}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={`text-sm font-semibold ${income ? 'text-emerald-600' : 'text-slate-800'}`}
                  >
                    {income ? '+' : '−'}
                    {formatMinor(rule.amountMinor, rule.currency)}
                  </span>
                  <button
                    className="icon-button"
                    aria-label={rule.isActive ? 'Pause rule' : 'Resume rule'}
                    disabled={setActive.isPending}
                    onClick={() => setActive.mutate({ rule, isActive: !rule.isActive })}
                  >
                    {rule.isActive ? <Pause size={15} /> : <Play size={15} />}
                  </button>
                  <button
                    className="icon-button"
                    aria-label="Edit rule"
                    onClick={() => setDialog({ open: true, rule })}
                  >
                    <Pencil size={15} />
                  </button>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      <Dialog
        open={dialog.open}
        title={dialog.rule ? 'Edit recurring rule' : 'New recurring rule'}
        onClose={() => setDialog({ open: false, rule: null })}
      >
        {dialog.open && (
          <RecurringForm
            key={dialog.rule?.id ?? 'new'}
            rule={dialog.rule}
            orgId={organizationId}
            workspaceId={workspaceId}
            accounts={accounts.data ?? []}
            categories={categories.data ?? []}
            onDone={() => setDialog({ open: false, rule: null })}
          />
        )}
      </Dialog>
    </>
  );
}
