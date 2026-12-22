'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  ACCOUNT_TYPES,
  type Account,
  type AccountType,
  type CreateAccountInput,
  type UpdateAccountInput,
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
import { Landmark, Pencil, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { EmptyState } from '@/components/common/empty-state';
import { ColorField } from '@/components/common/forms/color-field';
import { CurrencyField } from '@/components/common/forms/currency-field';
import { Form } from '@/components/common/forms/form';
import { FormTextField } from '@/components/common/forms/form-text-field';
import { IconField, iconPreset } from '@/components/common/forms/icon-field';
import { PageHeading } from '@/components/common/page-heading';
import { usePortal } from '@/components/portal-shell';
import { api, errorMessage, queryKeys } from '@/lib/api';
import { useBaseCurrency } from '@/lib/preferences';
import { formatMinor, minorToInput } from '@/lib/money';

const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  cash: 'Cash',
  wallet: 'Wallet',
  checking: 'Checking',
  savings: 'Savings',
  credit_card: 'Credit card',
  debit_card: 'Debit card',
  prepaid_card: 'Prepaid card',
  digital_wallet: 'Digital wallet',
  investment: 'Investment',
  fixed_deposit: 'Fixed deposit',
  recurring_deposit: 'Recurring deposit',
  retirement: 'Retirement',
  crypto: 'Crypto',
  loan: 'Loan',
  credit_line: 'Credit line',
  mortgage: 'Mortgage',
  real_estate: 'Real estate',
  provident_fund: 'Provident fund',
  bnpl: 'BNPL',
  foreign_currency: 'Foreign currency',
  joint: 'Joint',
  business: 'Business',
  other: 'Other',
};

const amountPattern = /^\d+(\.\d{1,2})?$/;

const accountFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(120),
    type: z.enum(ACCOUNT_TYPES),
    institution: z.string().trim().max(120),
    balance: z.string().trim().regex(amountPattern, 'Enter an amount like 120.50'),
    currency: z.string().regex(/^[A-Za-z]{3}$/, 'Use a 3-letter code like USD'),
    creditLimit: z.string().trim(),
    interestRate: z.string().trim(),
    color: z.string(),
    icon: z.string(),
    includeInNetWorth: z.boolean(),
    excludeFromStats: z.boolean(),
    accountNumber: z.string().trim().max(60),
    isJoint: z.boolean(),
    sortOrder: z.string().trim(),
    totalLoanAmount: z.string().trim(),
    paymentDueDay: z.string().trim(),
    maturityDate: z.string().trim(),
    monthlyContribution: z.string().trim(),
    notes: z.string().max(2000),
  })
  .superRefine((values, ctx) => {
    if (values.creditLimit && !amountPattern.test(values.creditLimit)) {
      ctx.addIssue({
        code: 'custom',
        path: ['creditLimit'],
        message: 'Enter an amount like 5000.00',
      });
    }
    if (values.interestRate && !/^\d+(\.\d{1,2})?$/.test(values.interestRate)) {
      ctx.addIssue({
        code: 'custom',
        path: ['interestRate'],
        message: 'Enter a percent like 8.5',
      });
    }
    for (const key of ['totalLoanAmount', 'monthlyContribution'] as const) {
      if (values[key] && !amountPattern.test(values[key])) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: 'Enter an amount like 120.50',
        });
      }
    }
    if (values.paymentDueDay && !/^(\d|[12]\d|3[01])$/.test(values.paymentDueDay)) {
      ctx.addIssue({
        code: 'custom',
        path: ['paymentDueDay'],
        message: 'Day of month 1–31',
      });
    }
    if (values.maturityDate && !/^\d{4}-\d{2}-\d{2}$/.test(values.maturityDate)) {
      ctx.addIssue({
        code: 'custom',
        path: ['maturityDate'],
        message: 'Use YYYY-MM-DD',
      });
    }
    if (values.sortOrder && !/^\d+$/.test(values.sortOrder)) {
      ctx.addIssue({
        code: 'custom',
        path: ['sortOrder'],
        message: 'Whole number',
      });
    }
  });
type AccountFormValues = z.infer<typeof accountFormSchema>;

const toFormValues = (account: Account | null, baseCurrency: string): AccountFormValues => ({
  name: account?.name ?? '',
  type: account?.type ?? 'checking',
  institution: account?.institution ?? '',
  balance: account ? minorToInput(account.balanceMinor) : '0',
  currency: account?.currency ?? baseCurrency ?? 'USD',
  creditLimit: account?.creditLimitMinor != null ? minorToInput(account.creditLimitMinor) : '',
  interestRate: account?.interestRateBps != null ? String(account.interestRateBps / 100) : '',
  color: account?.color ?? '#0f766e',
  icon: account?.icon ?? 'wallet',
  includeInNetWorth: account?.includeInNetWorth ?? true,
  excludeFromStats: account?.excludeFromStats ?? false,
  accountNumber: account?.accountNumber ?? '',
  isJoint: account?.isJoint ?? false,
  sortOrder: account?.sortOrder ? String(account.sortOrder) : '',
  totalLoanAmount:
    account?.totalLoanAmountMinor != null ? minorToInput(account.totalLoanAmountMinor) : '',
  paymentDueDay: account?.paymentDueDay != null ? String(account.paymentDueDay) : '',
  maturityDate: account?.maturityDate ?? '',
  monthlyContribution:
    account?.monthlyContributionMinor != null ? minorToInput(account.monthlyContributionMinor) : '',
  notes: account?.notes ?? '',
});

function AccountForm({
  account,
  orgId,
  workspaceId,
  onDone,
}: {
  account: Account | null;
  orgId: string;
  workspaceId: string;
  onDone: () => void;
}) {
  const [baseCurrency] = useBaseCurrency(orgId, workspaceId);
  const toast = useToast();
  const queryClient = useQueryClient();
  const form = useForm<AccountFormValues>({
    resolver: zodResolver(accountFormSchema),
    defaultValues: toFormValues(account, baseCurrency),
  });
  const save = useMutation({
    mutationFn: (values: AccountFormValues) => {
      const shared = {
        name: values.name,
        type: values.type,
        institution: values.institution || null,
        balanceMinor: Math.round(Number(values.balance) * 100),
        currency: values.currency.toUpperCase(),
        creditLimitMinor: values.creditLimit ? Math.round(Number(values.creditLimit) * 100) : null,
        interestRateBps: values.interestRate ? Math.round(Number(values.interestRate) * 100) : null,
        color: values.color,
        icon: values.icon,
        includeInNetWorth: values.includeInNetWorth,
        excludeFromStats: values.excludeFromStats,
        accountNumber: values.accountNumber || null,
        isJoint: values.isJoint,
        sortOrder: values.sortOrder ? Number(values.sortOrder) : 0,
        totalLoanAmountMinor: values.totalLoanAmount
          ? Math.round(Number(values.totalLoanAmount) * 100)
          : null,
        paymentDueDay: values.paymentDueDay ? Number(values.paymentDueDay) : null,
        maturityDate: values.maturityDate || null,
        monthlyContributionMinor: values.monthlyContribution
          ? Math.round(Number(values.monthlyContribution) * 100)
          : null,
        notes: values.notes || null,
      };
      return account
        ? api.finance.updateAccount(orgId, workspaceId, account.id, {
            ...shared,
          } satisfies UpdateAccountInput)
        : api.finance.createAccount(orgId, workspaceId, {
            ...shared,
          } satisfies CreateAccountInput);
    },
    onSuccess: () => {
      toast(account ? 'Account updated' : 'Account created', { tone: 'success' });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.finance.accounts(orgId, workspaceId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.finance.balances(orgId, workspaceId),
      });
      onDone();
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  return (
    <Form form={form} className="flex flex-col gap-4" onSubmit={(v) => save.mutate(v)}>
      <FormTextField<AccountFormValues> label="Name" name="name" required autoFocus />
      <Controller
        control={form.control}
        name="type"
        render={({ field, fieldState }) => (
          <SelectField
            label="Type"
            required
            value={field.value}
            onValueChange={field.onChange}
            error={fieldState.error?.message}
            options={ACCOUNT_TYPES.map((t) => ({ value: t, label: ACCOUNT_TYPE_LABELS[t] }))}
          />
        )}
      />
      <FormTextField<AccountFormValues>
        label="Institution"
        name="institution"
        placeholder="e.g. Chase, HDFC"
      />
      <div className="grid grid-cols-2 gap-3">
        <FormTextField<AccountFormValues>
          label="Account number"
          name="accountNumber"
          placeholder="Stored encrypted"
          autoComplete="off"
        />
        <FormTextField<AccountFormValues>
          label="Sort order"
          name="sortOrder"
          inputMode="numeric"
          placeholder="0"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <FormTextField<AccountFormValues>
          label="Balance"
          name="balance"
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
              required
              value={field.value}
              onValueChange={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <FormTextField<AccountFormValues>
          label="Credit limit"
          name="creditLimit"
          inputMode="decimal"
          placeholder="Optional"
        />
        <FormTextField<AccountFormValues>
          label="Interest rate %"
          name="interestRate"
          inputMode="decimal"
          placeholder="Optional"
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
      <div className="flex flex-col gap-2">
        <Controller
          control={form.control}
          name="includeInNetWorth"
          render={({ field }) => (
            <CheckboxField
              label="Include in net worth"
              hint="Count this balance toward your total net worth."
              checked={field.value}
              onChange={field.onChange}
            />
          )}
        />
        <Controller
          control={form.control}
          name="excludeFromStats"
          render={({ field }) => (
            <CheckboxField
              label="Exclude from statistics"
              hint="Leave this account out of spending and income reports."
              checked={field.value}
              onChange={field.onChange}
            />
          )}
        />
        <Controller
          control={form.control}
          name="isJoint"
          render={({ field }) => (
            <CheckboxField
              label="Joint account"
              hint="Shared with another person."
              checked={field.value}
              onChange={field.onChange}
            />
          )}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <FormTextField<AccountFormValues>
          label="Total loan amount"
          name="totalLoanAmount"
          inputMode="decimal"
          placeholder="Optional"
        />
        <FormTextField<AccountFormValues>
          label="Payment due day"
          name="paymentDueDay"
          inputMode="numeric"
          placeholder="1–31"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <FormTextField<AccountFormValues>
          label="Maturity date"
          name="maturityDate"
          type="date"
          placeholder="YYYY-MM-DD"
        />
        <FormTextField<AccountFormValues>
          label="Monthly contribution"
          name="monthlyContribution"
          inputMode="decimal"
          placeholder="RD / SIP amount"
        />
      </div>
      <FormTextField<AccountFormValues> label="Notes" name="notes" />
      <div className="flex justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={save.isPending}>
          {account ? 'Save changes' : 'Create account'}
        </Button>
      </div>
    </Form>
  );
}

function AccountIconBadge({ icon, color }: { icon: string; color: string }) {
  const Icon = iconPreset(icon);
  return (
    <span className="mini-icon mt-0.5 shrink-0" style={{ color, borderColor: color }} aria-hidden>
      <Icon size={15} />
    </span>
  );
}

export function AccountsSection() {
  const { organizationId, workspaceId } = usePortal();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<{ open: boolean; account: Account | null }>({
    open: false,
    account: null,
  });

  const accounts = useQuery({
    queryKey: queryKeys.finance.accounts(organizationId, workspaceId),
    queryFn: () => api.finance.accounts(organizationId, workspaceId),
    enabled: !!organizationId && !!workspaceId,
  });
  const balances = useQuery({
    queryKey: queryKeys.finance.balances(organizationId, workspaceId),
    queryFn: () => api.finance.balances(organizationId, workspaceId),
    enabled: !!organizationId && !!workspaceId,
  });

  const setArchived = useMutation({
    mutationFn: ({ account, isActive }: { account: Account; isActive: boolean }) =>
      api.finance.updateAccount(organizationId, workspaceId, account.id, { isActive }),
    onSuccess: (_data, { account, isActive }) => {
      toast(isActive ? `${account.name} restored` : `${account.name} archived`, {
        tone: 'success',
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
  if (!organizationId || !workspaceId) {
    return (
      <>
        <PageHeading
          eyebrow="Money"
          title="Accounts."
          description="Where your money lives — cash, banks, cards and investments."
        />
        <Card>
          <EmptyState
            icon={Landmark}
            title="No workspace selected"
            description="Pick a household and workspace above to manage its accounts."
          >
            <Link href="/organizations/new" className={buttonClasses('secondary')}>
              Create a household
            </Link>
          </EmptyState>
        </Card>
      </>
    );
  }

  const netWorth = balances.data
    ? formatMinor(balances.data.netWorthMinor, balances.data.currency)
    : null;

  return (
    <>
      <PageHeading
        eyebrow="Money"
        title="Accounts."
        description="Where your money lives — cash, banks, cards and investments."
        action={
          <Button onClick={() => setDialog({ open: true, account: null })}>
            <Plus size={16} /> Add account
          </Button>
        }
      />

      {balances.data && (
        <p className="mb-4 text-sm text-slate-500">
          Net worth: <strong className="text-base text-slate-800">{netWorth}</strong>
        </p>
      )}

      {accounts.isError && <Alert tone="danger">{errorMessage(accounts.error)}</Alert>}
      {accounts.isPending && (
        <div className="skeleton" role="status" aria-label="Loading accounts" />
      )}

      {accounts.data?.length === 0 && (
        <Card>
          <EmptyState
            icon={Landmark}
            title="No accounts yet"
            description="Add your first account — cash, a bank account or a credit card."
          >
            <Button onClick={() => setDialog({ open: true, account: null })}>
              <Plus size={16} /> Add account
            </Button>
          </EmptyState>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {accounts.data?.map((account) => (
          <Card key={account.id} className={account.isActive ? '' : 'opacity-60'}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-2.5">
                <AccountIconBadge icon={account.icon} color={account.color} />
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold">{account.name}</h3>
                  <p className="text-xs text-slate-500">
                    {ACCOUNT_TYPE_LABELS[account.type]}
                    {account.institution ? ` · ${account.institution}` : ''}
                    {!account.isActive && ' · archived'}
                    {account.excludeFromStats ? ' · excluded from stats' : ''}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 gap-1">
                <button
                  className="icon-button"
                  aria-label={`Edit ${account.name}`}
                  onClick={() => setDialog({ open: true, account })}
                >
                  <Pencil size={15} />
                </button>
                {account.isActive ? (
                  <>
                    <button
                      className="icon-button"
                      aria-label={`Archive ${account.name}`}
                      disabled={setArchived.isPending}
                      onClick={() => setArchived.mutate({ account, isActive: false })}
                    >
                      <Trash2 size={15} />
                    </button>
                  </>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={setArchived.isPending}
                    onClick={() => setArchived.mutate({ account, isActive: true })}
                  >
                    Restore
                  </Button>
                )}
              </div>
            </div>
            <p className="mt-3 text-xl font-semibold">
              {formatMinor(account.balanceMinor, account.currency)}
            </p>
            {account.type === 'credit_card' && account.creditLimitMinor != null && (
              <p className="text-xs text-slate-500">
                Limit {formatMinor(account.creditLimitMinor, account.currency)}
              </p>
            )}
          </Card>
        ))}
      </div>

      <Dialog
        open={dialog.open}
        title={dialog.account ? `Edit ${dialog.account.name}` : 'New account'}
        onClose={() => setDialog({ open: false, account: null })}
      >
        {dialog.open && (
          <AccountForm
            key={dialog.account?.id ?? 'new'}
            account={dialog.account}
            orgId={organizationId}
            workspaceId={workspaceId}
            onDone={() => setDialog({ open: false, account: null })}
          />
        )}
      </Dialog>
    </>
  );
}
