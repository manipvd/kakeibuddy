'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  LOAN_ACCOUNT_TYPES,
  LOAN_TYPES,
  type Account,
  type CreateLoanInput,
  type Loan,
  type LoanType,
  type UpdateLoanInput,
} from '@kbuddy/types';
import { Alert, Button, buttonClasses, Card, Dialog, SelectField, useToast } from '@kbuddy/ui-web';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Landmark, Pencil, Plus, Trash2 } from 'lucide-react';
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

const LOAN_TYPE_LABELS: Record<LoanType, string> = {
  home_loan: 'Home loan',
  car_loan: 'Car loan',
  personal_loan: 'Personal loan',
  education_loan: 'Education loan',
  business_loan: 'Business loan',
  other: 'Other',
};

const loanFormSchema = z
  .object({
    accountId: z.string().uuid('Pick an account'),
    name: z.string().trim().min(1, 'Name is required').max(120),
    loanType: z.enum(LOAN_TYPES).or(z.literal('')),
    lenderName: z.string().trim().max(120),
    notes: z.string().max(2000),
    defaultPaidFromAccountId: z.string(),
    principal: z.string().trim().min(1, 'Principal is required'),
    rate: z.string().trim().min(1, 'Interest rate is required'),
    termMonths: z.string().trim().min(1, 'Term is required'),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date'),
  })
  .superRefine((values, ctx) => {
    if (!parseMinor(values.principal)) {
      ctx.addIssue({
        code: 'custom',
        path: ['principal'],
        message: 'Enter an amount like 12000.00',
      });
    }
    if (!/^\d+(\.\d{1,2})?$/.test(values.rate.trim())) {
      ctx.addIssue({
        code: 'custom',
        path: ['rate'],
        message: 'Enter a percent like 8.5',
      });
    }
    const term = Number(values.termMonths);
    if (!Number.isInteger(term) || term < 1 || term > 600) {
      ctx.addIssue({
        code: 'custom',
        path: ['termMonths'],
        message: 'Whole months between 1 and 600',
      });
    }
  });
type LoanFormValues = z.infer<typeof loanFormSchema>;

const bpsToInput = (bps: number) => String(bps / 100);
const inputToBps = (value: string) => Math.round(Number(value) * 100);

const toFormValues = (loan: Loan | null): LoanFormValues => ({
  accountId: loan?.accountId ?? '',
  name: loan?.name ?? '',
  loanType: loan?.loanType ?? '',
  lenderName: loan?.lenderName ?? '',
  notes: loan?.notes ?? '',
  defaultPaidFromAccountId: loan?.defaultPaidFromAccountId ?? '',
  principal: loan ? minorToInput(loan.principalMinor) : '',
  rate: loan ? bpsToInput(loan.interestRateBps) : '',
  termMonths: loan ? String(loan.termMonths) : '',
  startDate: loan?.startDate ?? '',
});

function LoanForm({
  loan,
  orgId,
  workspaceId,
  accounts,
  onDone,
}: {
  loan: Loan | null;
  orgId: string;
  workspaceId: string;
  accounts: Account[];
  onDone: () => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const loanAccounts = accounts.filter(
    (a) => a.isActive && LOAN_ACCOUNT_TYPES.includes(a.type as (typeof LOAN_ACCOUNT_TYPES)[number]),
  );
  const form = useForm<LoanFormValues>({
    resolver: zodResolver(loanFormSchema),
    defaultValues: toFormValues(loan),
  });
  const accountId = useWatch({ control: form.control, name: 'accountId' });

  const save = useMutation({
    mutationFn: (values: LoanFormValues) => {
      const shared = {
        accountId: values.accountId,
        name: values.name,
        loanType: (values.loanType || null) as LoanType | null,
        lenderName: values.lenderName || null,
        notes: values.notes || null,
        defaultPaidFromAccountId: values.defaultPaidFromAccountId || null,
        principalMinor: parseMinor(values.principal)!,
        interestRateBps: inputToBps(values.rate),
        termMonths: Number(values.termMonths),
        startDate: values.startDate,
      };
      return loan
        ? api.budget.updateLoan(orgId, workspaceId, loan.id, {
            ...shared,
          } satisfies UpdateLoanInput)
        : api.budget.createLoan(orgId, workspaceId, {
            ...shared,
          } satisfies CreateLoanInput);
    },
    onSuccess: () => {
      toast(loan ? 'Loan updated' : 'Loan added', { tone: 'success' });
      void queryClient.invalidateQueries({ queryKey: queryKeys.budget.loans(orgId, workspaceId) });
      onDone();
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  return (
    <Form form={form} className="flex flex-col gap-4" onSubmit={(v) => save.mutate(v)}>
      <Controller
        control={form.control}
        name="accountId"
        render={({ field, fieldState }) => (
          <SelectField
            label="Loan account"
            required
            placeholder="Pick a loan, credit line or mortgage account"
            value={field.value}
            onValueChange={(value) => {
              field.onChange(value);
              const account = accounts.find((a) => a.id === value);
              if (!loan && account && !form.getValues('name')) {
                form.setValue('name', `${account.name} loan`);
              }
            }}
            error={fieldState.error?.message}
            options={loanAccounts.map((a) => ({
              value: a.id,
              label: `${a.name} (${a.currency})`,
            }))}
          />
        )}
      />
      <FormTextField<LoanFormValues> label="Name" name="name" required />
      <div className="grid grid-cols-2 gap-3">
        <Controller
          control={form.control}
          name="loanType"
          render={({ field, fieldState }) => (
            <SelectField
              label="Loan type"
              placeholder="Select type"
              value={field.value}
              onValueChange={field.onChange}
              error={fieldState.error?.message}
              options={[
                { value: '', label: 'Select type' },
                ...LOAN_TYPES.map((t) => ({ value: t, label: LOAN_TYPE_LABELS[t] })),
              ]}
            />
          )}
        />
        <FormTextField<LoanFormValues>
          label="Lender"
          name="lenderName"
          placeholder="e.g. HDFC, SoFi"
        />
      </div>
      <Controller
        control={form.control}
        name="defaultPaidFromAccountId"
        render={({ field, fieldState }) => (
          <SelectField
            label="Default pay-from account"
            placeholder="Pick an account"
            value={field.value}
            onValueChange={field.onChange}
            error={fieldState.error?.message}
            options={[
              { value: '', label: 'Pick an account' },
              ...accounts
                .filter(
                  (a) =>
                    a.isActive &&
                    a.id !== accountId &&
                    !LOAN_ACCOUNT_TYPES.includes(a.type as (typeof LOAN_ACCOUNT_TYPES)[number]),
                )
                .map((a) => ({ value: a.id, label: `${a.name} (${a.currency})` })),
            ]}
          />
        )}
      />
      <FormTextField<LoanFormValues> label="Notes" name="notes" />
      <div className="grid grid-cols-2 gap-3">
        <FormTextField<LoanFormValues>
          label="Principal"
          name="principal"
          inputMode="decimal"
          placeholder="0.00"
          required
        />
        <FormTextField<LoanFormValues>
          label="Interest rate %"
          name="rate"
          inputMode="decimal"
          placeholder="8.5"
          required
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <FormTextField<LoanFormValues>
          label="Term (months)"
          name="termMonths"
          inputMode="numeric"
          placeholder="12"
          required
        />
        <FormTextField<LoanFormValues>
          label="First payment"
          name="startDate"
          type="date"
          required
        />
      </div>
      <div className="flex justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={save.isPending}>
          {loan ? 'Save changes' : 'Add loan'}
        </Button>
      </div>
    </Form>
  );
}

const localToday = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

function ScheduleDialog({
  loan,
  accounts,
  onClose,
}: {
  loan: Loan;
  accounts: Account[];
  onClose: () => void;
}) {
  const { organizationId, workspaceId } = usePortal();
  const toast = useToast();
  const queryClient = useQueryClient();
  // Accounts that can fund a payment: active, same currency, not the loan account itself.
  const fundingAccounts = accounts.filter(
    (a) => a.isActive && a.currency === loan.currency && a.id !== loan.accountId,
  );
  const [payFromId, setPayFromId] = useState(loan.defaultPaidFromAccountId ?? '');
  // Fall back to the first eligible account when accounts load after the dialog opens.
  const effectivePayFrom = payFromId || fundingAccounts[0]?.id || '';
  const accountName = (id: string | null) =>
    id ? (accounts.find((a) => a.id === id)?.name ?? 'Account') : null;
  const toggle = useMutation({
    mutationFn: ({ installmentNo, paid }: { installmentNo: number; paid: boolean }) =>
      api.budget.setInstallmentPaid(organizationId, workspaceId, loan.id, installmentNo, paid, {
        ...(paid && effectivePayFrom
          ? { paidFromAccountId: effectivePayFrom, paidOn: localToday() }
          : {}),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.budget.loans(organizationId, workspaceId),
      });
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  const paidCount = loan.schedule.filter((e) => e.paidAt).length;
  const nextDue = loan.schedule.find((e) => !e.paidAt);

  return (
    <Dialog open onClose={onClose} title={`${loan.name} — schedule`}>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-slate-500">
          EMI {formatMinor(loan.emiMinor, loan.currency)} · {paidCount}/{loan.schedule.length} paid
          {nextDue ? ` · next due ${nextDue.dueOn}` : ' · paid off'}
        </p>
        <div className="flex items-center gap-2 text-sm">
          <span className="text-slate-500">Pay from</span>
          <select
            className="rounded-md border border-slate-300 px-2 py-1 text-sm"
            value={effectivePayFrom}
            onChange={(e) => setPayFromId(e.target.value)}
            disabled={fundingAccounts.length === 0}
            aria-label="Pay from account"
          >
            {fundingAccounts.length === 0 && <option value="">No eligible account</option>}
            {fundingAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.currency})
              </option>
            ))}
          </select>
          {fundingAccounts.length === 0 && (
            <span className="text-xs text-amber-600">
              Add a {loan.currency} account to record payments
            </span>
          )}
        </div>
        <div className="max-h-80 overflow-auto rounded-md border border-slate-200">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                <th className="px-3 py-2">#</th>
                <th className="px-3 py-2">Due</th>
                <th className="px-3 py-2 text-right">Principal</th>
                <th className="px-3 py-2 text-right">Interest</th>
                <th className="px-3 py-2 text-right">Total</th>
                <th className="px-3 py-2 text-center">Paid</th>
              </tr>
            </thead>
            <tbody>
              {loan.schedule.map((entry) => (
                <tr
                  key={entry.installmentNo}
                  className={`border-b border-slate-100 last:border-0 ${entry.paidAt ? 'opacity-60' : ''}`}
                >
                  <td className="px-3 py-2">{entry.installmentNo}</td>
                  <td className="px-3 py-2">{entry.dueOn}</td>
                  <td className="px-3 py-2 text-right">
                    {formatMinor(entry.principalMinor, loan.currency)}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {formatMinor(entry.interestMinor, loan.currency)}
                  </td>
                  <td className="px-3 py-2 text-right font-medium">
                    {formatMinor(entry.totalMinor, loan.currency)}
                  </td>
                  <td className="px-3 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={!!entry.paidAt}
                      disabled={toggle.isPending || (!entry.paidAt && !effectivePayFrom)}
                      onChange={(e) =>
                        toggle.mutate({
                          installmentNo: entry.installmentNo,
                          paid: e.target.checked,
                        })
                      }
                      aria-label={`Installment ${entry.installmentNo} paid`}
                    />
                    {entry.paidAt && entry.paidFromAccountId && (
                      <div className="mt-0.5 text-[10px] text-slate-400">
                        {accountName(entry.paidFromAccountId)}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex justify-end">
          <Button type="button" variant="ghost" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

export function LoansSection() {
  const { organizationId, workspaceId } = usePortal();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<{ open: boolean; loan: Loan | null }>({
    open: false,
    loan: null,
  });
  const [scheduleFor, setScheduleFor] = useState<Loan | null>(null);

  const enabled = !!organizationId && !!workspaceId;
  const loans = useQuery({
    queryKey: queryKeys.budget.loans(organizationId, workspaceId),
    queryFn: () => api.budget.loans(organizationId, workspaceId),
    enabled,
  });
  const accounts = useQuery({
    queryKey: queryKeys.finance.accounts(organizationId, workspaceId),
    queryFn: () => api.finance.accounts(organizationId, workspaceId),
    enabled,
  });

  const remove = useMutation({
    mutationFn: (loanId: string) => api.budget.deleteLoan(organizationId, workspaceId, loanId),
    onSuccess: () => {
      toast('Loan removed', { tone: 'success' });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.budget.loans(organizationId, workspaceId),
      });
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  if (!organizationId || !workspaceId) {
    return (
      <>
        <PageHeading
          eyebrow="Plan"
          title="Loans."
          description="EMI schedules for loans, credit lines and mortgages."
        />
        <Card>
          <EmptyState
            icon={Landmark}
            title="No workspace selected"
            description="Pick a household and workspace above to manage its loans."
          >
            <Link href="/organizations/new" className={buttonClasses('secondary')}>
              Create a household
            </Link>
          </EmptyState>
        </Card>
      </>
    );
  }

  const accountName = (id: string) => accounts.data?.find((a) => a.id === id)?.name ?? 'Account';

  return (
    <>
      <PageHeading
        eyebrow="Plan"
        title="Loans."
        description="EMI schedules for loans, credit lines and mortgages."
        action={
          <Button onClick={() => setDialog({ open: true, loan: null })}>
            <Plus size={16} /> Add loan
          </Button>
        }
      />

      {loans.isError && <Alert tone="danger">{errorMessage(loans.error)}</Alert>}
      {loans.isPending && <div className="skeleton" role="status" aria-label="Loading loans" />}

      {loans.data?.length === 0 && (
        <Card>
          <EmptyState
            icon={Landmark}
            title="No loans tracked"
            description="Link a loan account to see its EMI schedule and payment progress."
          >
            <Button onClick={() => setDialog({ open: true, loan: null })}>
              <Plus size={16} /> Add loan
            </Button>
          </EmptyState>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {loans.data?.map((loan) => {
          const paidCount = loan.schedule.filter((e) => e.paidAt).length;
          const nextDue = loan.schedule.find((e) => !e.paidAt);
          const remainingMinor = loan.schedule
            .filter((e) => !e.paidAt)
            .reduce((sum, e) => sum + e.totalMinor, 0);
          return (
            <Card key={loan.id}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold">{loan.name}</h3>
                  <p className="text-xs text-slate-500">
                    {accountName(loan.accountId)}
                    {loan.loanType ? ` · ${LOAN_TYPE_LABELS[loan.loanType]}` : ''}
                    {loan.lenderName ? ` · ${loan.lenderName}` : ''} · {loan.termMonths} months ·{' '}
                    {(loan.interestRateBps / 100).toFixed(2)}%
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button
                    className="icon-button"
                    aria-label={`Edit ${loan.name}`}
                    onClick={() => setDialog({ open: true, loan })}
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    className="icon-button"
                    aria-label={`Delete ${loan.name}`}
                    disabled={remove.isPending}
                    onClick={() => {
                      if (window.confirm(`Remove "${loan.name}" and its schedule?`)) {
                        remove.mutate(loan.id);
                      }
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
              <p className="mt-3 text-xl font-semibold">
                {formatMinor(loan.emiMinor, loan.currency)}
                <span className="ml-1 text-xs font-normal text-slate-500">/ month</span>
              </p>
              <p className="text-xs text-slate-500">
                {paidCount}/{loan.schedule.length} paid
                {nextDue ? ` · next ${nextDue.dueOn}` : ' · paid off'} ·{' '}
                {formatMinor(remainingMinor, loan.currency)} remaining
              </p>
              <div className="mt-3">
                <Button size="sm" variant="secondary" onClick={() => setScheduleFor(loan)}>
                  View schedule
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      <Dialog
        open={dialog.open}
        title={dialog.loan ? `Edit ${dialog.loan.name}` : 'New loan'}
        onClose={() => setDialog({ open: false, loan: null })}
      >
        {dialog.open && (
          <LoanForm
            key={dialog.loan?.id ?? 'new'}
            loan={dialog.loan}
            orgId={organizationId}
            workspaceId={workspaceId}
            accounts={accounts.data ?? []}
            onDone={() => setDialog({ open: false, loan: null })}
          />
        )}
      </Dialog>

      {scheduleFor && (
        <ScheduleDialog
          loan={scheduleFor}
          accounts={accounts.data ?? []}
          onClose={() => setScheduleFor(null)}
        />
      )}
    </>
  );
}
