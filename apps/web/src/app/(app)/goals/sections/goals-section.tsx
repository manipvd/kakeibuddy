'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  GOAL_STATUSES,
  type Account,
  type CreateGoalInput,
  type Goal,
  type GoalStatus,
  type UpdateGoalInput,
} from '@kbuddy/types';
import { Alert, Button, buttonClasses, Card, Dialog, SelectField, useToast } from '@kbuddy/ui-web';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Target, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { EmptyState } from '@/components/common/empty-state';
import { ColorField } from '@/components/common/forms/color-field';
import { CurrencyField } from '@/components/common/forms/currency-field';
import { Form } from '@/components/common/forms/form';
import { FormTextField } from '@/components/common/forms/form-text-field';
import { IconField } from '@/components/common/forms/icon-field';
import { PageHeading } from '@/components/common/page-heading';
import { usePortal } from '@/components/portal-shell';
import { useBaseCurrency } from '@/lib/preferences';
import { api, errorMessage, queryKeys } from '@/lib/api';
import { formatMinor, minorToInput, parseMinor } from '@/lib/money';

const STATUS_LABELS: Record<GoalStatus, string> = {
  active: 'Active',
  reached: 'Reached',
  archived: 'Archived',
};

const goalFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(120),
    target: z.string().trim().min(1, 'Target is required'),
    saved: z.string().trim(),
    currency: z.string().regex(/^[A-Za-z]{3}$/, 'Use a 3-letter code like USD'),
    targetDate: z.string(),
    linkedAccountId: z.string(),
    status: z.enum(GOAL_STATUSES),
    color: z.string(),
    icon: z.string(),
    notes: z.string().max(2000),
  })
  .superRefine((values, ctx) => {
    if (!parseMinor(values.target)) {
      ctx.addIssue({
        code: 'custom',
        path: ['target'],
        message: 'Enter an amount like 120.50',
      });
    }
    if (values.saved && !/^\d+(\.\d{1,2})?$/.test(values.saved.trim())) {
      ctx.addIssue({
        code: 'custom',
        path: ['saved'],
        message: 'Enter an amount like 120.50',
      });
    }
    if (values.targetDate && !/^\d{4}-\d{2}-\d{2}$/.test(values.targetDate)) {
      ctx.addIssue({
        code: 'custom',
        path: ['targetDate'],
        message: 'Use a valid date',
      });
    }
  });
type GoalFormValues = z.infer<typeof goalFormSchema>;

const toFormValues = (goal: Goal | null, fallbackCurrency: string): GoalFormValues => ({
  name: goal?.name ?? '',
  target: goal ? minorToInput(goal.targetMinor) : '',
  saved: goal ? minorToInput(goal.savedMinor) : '',
  currency: goal?.currency ?? fallbackCurrency,
  targetDate: goal?.targetDate ?? '',
  linkedAccountId: goal?.linkedAccountId ?? '',
  status: goal?.status ?? 'active',
  color: goal?.color ?? '#0f766e',
  icon: goal?.icon ?? 'target',
  notes: goal?.notes ?? '',
});

function GoalForm({
  goal,
  orgId,
  workspaceId,
  accounts,
  onDone,
}: {
  goal: Goal | null;
  orgId: string;
  workspaceId: string;
  accounts: Account[];
  onDone: () => void;
}) {
  const [baseCurrency] = useBaseCurrency(orgId, workspaceId);
  const toast = useToast();
  const queryClient = useQueryClient();
  const form = useForm<GoalFormValues>({
    resolver: zodResolver(goalFormSchema),
    defaultValues: toFormValues(goal, baseCurrency || accounts[0]?.currency || 'USD'),
  });

  const save = useMutation({
    mutationFn: (values: GoalFormValues) => {
      const targetMinor = parseMinor(values.target)!;
      const savedMinor = values.saved.trim()
        ? Math.round(Number(values.saved.trim()) * 100)
        : undefined;
      const shared = {
        name: values.name,
        targetMinor,
        currency: values.currency.toUpperCase(),
        targetDate: values.targetDate || null,
        linkedAccountId: values.linkedAccountId || null,
        color: values.color,
        icon: values.icon,
        notes: values.notes || null,
        ...(savedMinor !== undefined && { savedMinor }),
      };
      if (goal) {
        return api.budget.updateGoal(orgId, workspaceId, goal.id, {
          ...shared,
          status: values.status,
        } satisfies UpdateGoalInput);
      }
      return api.budget.createGoal(orgId, workspaceId, {
        ...shared,
      } satisfies CreateGoalInput);
    },
    onSuccess: () => {
      toast(goal ? 'Goal updated' : 'Goal created', { tone: 'success' });
      void queryClient.invalidateQueries({ queryKey: queryKeys.budget.goals(orgId, workspaceId) });
      onDone();
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  return (
    <Form form={form} className="flex flex-col gap-4" onSubmit={(v) => save.mutate(v)}>
      <FormTextField<GoalFormValues> label="Name" name="name" required autoFocus />
      <div className="grid grid-cols-2 gap-3">
        <FormTextField<GoalFormValues>
          label="Target"
          name="target"
          inputMode="decimal"
          placeholder="0.00"
          required
        />
        <FormTextField<GoalFormValues>
          label="Saved so far"
          name="saved"
          inputMode="decimal"
          placeholder="0.00"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Controller
          control={form.control}
          name="currency"
          render={({ field, fieldState }) => (
            <CurrencyField
              label="Currency"
              required
              value={field.value}
              onValueChange={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />
        <FormTextField<GoalFormValues> label="Target date" name="targetDate" type="date" />
      </div>
      <Controller
        control={form.control}
        name="linkedAccountId"
        render={({ field, fieldState }) => (
          <SelectField
            label="Linked account"
            placeholder="None"
            value={field.value}
            onValueChange={field.onChange}
            error={fieldState.error?.message}
            options={[
              { value: '', label: 'None' },
              ...accounts
                .filter((a) => a.isActive)
                .map((a) => ({ value: a.id, label: `${a.name} (${a.currency})` })),
            ]}
          />
        )}
      />
      {goal && (
        <Controller
          control={form.control}
          name="status"
          render={({ field, fieldState }) => (
            <SelectField
              label="Status"
              value={field.value}
              onValueChange={field.onChange}
              error={fieldState.error?.message}
              options={GOAL_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }))}
            />
          )}
        />
      )}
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
        <Controller
          control={form.control}
          name="icon"
          render={({ field, fieldState }) => (
            <IconField
              label="Icon"
              value={field.value}
              onValueChange={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />
      </div>
      <FormTextField<GoalFormValues> label="Notes" name="notes" />
      <div className="flex justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={save.isPending}>
          {goal ? 'Save changes' : 'Create goal'}
        </Button>
      </div>
    </Form>
  );
}

export function GoalsSection() {
  const { organizationId, workspaceId } = usePortal();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<{ open: boolean; goal: Goal | null }>({
    open: false,
    goal: null,
  });

  const goals = useQuery({
    queryKey: queryKeys.budget.goals(organizationId, workspaceId),
    queryFn: () => api.budget.goals(organizationId, workspaceId),
    enabled: !!organizationId && !!workspaceId,
  });
  const accounts = useQuery({
    queryKey: queryKeys.finance.accounts(organizationId, workspaceId),
    queryFn: () => api.finance.accounts(organizationId, workspaceId),
    enabled: !!organizationId && !!workspaceId,
  });

  const archive = useMutation({
    mutationFn: (goalId: string) => api.budget.deleteGoal(organizationId, workspaceId, goalId),
    onSuccess: () => {
      toast('Goal archived', { tone: 'success' });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.budget.goals(organizationId, workspaceId),
      });
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  if (!organizationId || !workspaceId) {
    return (
      <>
        <PageHeading eyebrow="Plan" title="Goals." description="What you are saving for." />
        <Card>
          <EmptyState
            icon={Target}
            title="No workspace selected"
            description="Pick a household and workspace above to manage its goals."
          >
            <Link href="/organizations/new" className={buttonClasses('secondary')}>
              Create a household
            </Link>
          </EmptyState>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeading
        eyebrow="Plan"
        title="Goals."
        description="What you are saving for — emergency funds, trips, big purchases."
        action={
          <Button onClick={() => setDialog({ open: true, goal: null })}>
            <Plus size={16} /> Add goal
          </Button>
        }
      />

      {goals.isError && <Alert tone="danger">{errorMessage(goals.error)}</Alert>}
      {goals.isPending && <div className="skeleton" role="status" aria-label="Loading goals" />}

      {goals.data?.length === 0 && (
        <Card>
          <EmptyState
            icon={Target}
            title="No goals yet"
            description="Set a savings target and track your progress."
          >
            <Button onClick={() => setDialog({ open: true, goal: null })}>
              <Plus size={16} /> Add goal
            </Button>
          </EmptyState>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {goals.data?.map((goal) => {
          const pct = Math.min(Math.max((goal.savedMinor / goal.targetMinor) * 100, 0), 100);
          const reached = goal.status === 'reached';
          return (
            <Card key={goal.id}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold">{goal.name}</h3>
                  <p className="text-xs text-slate-500">
                    {formatMinor(goal.savedMinor, goal.currency)} of{' '}
                    {formatMinor(goal.targetMinor, goal.currency)}
                    {goal.targetDate ? ` · by ${goal.targetDate}` : ''}
                    {reached ? ' · reached' : ''}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button
                    className="icon-button"
                    aria-label={`Edit ${goal.name}`}
                    onClick={() => setDialog({ open: true, goal })}
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    className="icon-button"
                    aria-label={`Archive ${goal.name}`}
                    disabled={archive.isPending}
                    onClick={() => {
                      if (window.confirm(`Archive "${goal.name}"?`)) archive.mutate(goal.id);
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full ${reached ? 'bg-emerald-500' : ''}`}
                  style={{
                    width: `${pct}%`,
                    ...(reached ? {} : { backgroundColor: goal.color }),
                  }}
                />
              </div>
            </Card>
          );
        })}
      </div>

      <Dialog
        open={dialog.open}
        title={dialog.goal ? `Edit ${dialog.goal.name}` : 'New goal'}
        onClose={() => setDialog({ open: false, goal: null })}
      >
        {dialog.open && (
          <GoalForm
            key={dialog.goal?.id ?? 'new'}
            goal={dialog.goal}
            orgId={organizationId}
            workspaceId={workspaceId}
            accounts={accounts.data ?? []}
            onDone={() => setDialog({ open: false, goal: null })}
          />
        )}
      </Dialog>
    </>
  );
}
