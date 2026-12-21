'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { type CreateGoalInput, type Goal, type UpdateGoalInput } from '@kbuddy/types';
import { Alert, Button, buttonClasses, Card, Dialog, useToast } from '@kbuddy/ui-web';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Target, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { EmptyState } from '@/components/common/empty-state';
import { Form } from '@/components/common/forms/form';
import { FormTextField } from '@/components/common/forms/form-text-field';
import { PageHeading } from '@/components/common/page-heading';
import { usePortal } from '@/components/portal-shell';
import { api, errorMessage, queryKeys } from '@/lib/api';
import { formatMinor, minorToInput, parseMinor } from '@/lib/money';

const goalFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(120),
    target: z.string().trim().min(1, 'Target is required'),
    saved: z.string().trim(),
    targetDate: z.string(),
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

const toFormValues = (goal: Goal | null): GoalFormValues => ({
  name: goal?.name ?? '',
  target: goal ? minorToInput(goal.targetMinor) : '',
  saved: goal ? minorToInput(goal.savedMinor) : '',
  targetDate: goal?.targetDate ?? '',
});

function GoalForm({
  goal,
  orgId,
  workspaceId,
  onDone,
}: {
  goal: Goal | null;
  orgId: string;
  workspaceId: string;
  onDone: () => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const form = useForm<GoalFormValues>({
    resolver: zodResolver(goalFormSchema),
    defaultValues: toFormValues(goal),
  });

  const save = useMutation({
    mutationFn: (values: GoalFormValues) => {
      const targetMinor = parseMinor(values.target)!;
      const savedMinor = values.saved.trim()
        ? Math.round(Number(values.saved.trim()) * 100)
        : undefined;
      if (goal) {
        return api.budget.updateGoal(orgId, workspaceId, goal.id, {
          name: values.name,
          targetMinor,
          targetDate: values.targetDate || null,
          currency: goal.currency,
          color: goal.color,
          icon: goal.icon,
          ...(savedMinor !== undefined && { savedMinor }),
        } satisfies UpdateGoalInput);
      }
      return api.budget.createGoal(orgId, workspaceId, {
        name: values.name,
        targetMinor,
        targetDate: values.targetDate || null,
        currency: 'USD',
        color: '#0f766e',
        icon: 'target',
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
      <FormTextField<GoalFormValues> label="Target date" name="targetDate" type="date" />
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
                  className={`h-full rounded-full ${reached ? 'bg-emerald-500' : 'bg-teal-500'}`}
                  style={{ width: `${pct}%` }}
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
            onDone={() => setDialog({ open: false, goal: null })}
          />
        )}
      </Dialog>
    </>
  );
}
