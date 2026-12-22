'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  TRANSACTION_TYPES,
  type Account,
  type Category,
  type CreateTransactionInput,
  type Goal,
  type ReceiptImage,
  type Transaction,
  type TransactionType,
  type Trip,
  type UpdateTransactionInput,
} from '@kbuddy/types';
import {
  Alert,
  Button,
  buttonClasses,
  Card,
  Dialog,
  SelectField,
  SwitchField,
  useToast,
} from '@kbuddy/ui-web';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  LineChart,
  Paperclip,
  Pencil,
  PiggyBank,
  Plus,
  RotateCcw,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { EmptyState } from '@/components/common/empty-state';
import { InfiniteScrollSentinel } from '@/components/common/infinite-scroll-sentinel';
import { Form } from '@/components/common/forms/form';
import { FormTextField } from '@/components/common/forms/form-text-field';
import { PageHeading } from '@/components/common/page-heading';
import { usePortal } from '@/components/portal-shell';
import { api, errorMessage, queryKeys } from '@/lib/api';
import { formatMinor, minorToInput, parseMinor } from '@/lib/money';

const PAGE_SIZE = 25;

const TYPE_LABELS: Record<TransactionType, string> = {
  expense: 'Expense',
  income: 'Income',
  transfer: 'Transfer',
  refund: 'Refund',
  savings: 'Savings',
  investment: 'Investment',
};

/** Category type a transaction type draws from — refund/savings/investment use expense categories. */
const categoryTypeFor = (type: TransactionType) =>
  type === 'transfer' ? 'transfer' : type === 'income' ? 'income' : 'expense';

const transactionFormSchema = z
  .object({
    type: z.enum(TRANSACTION_TYPES),
    accountId: z.string().uuid('Pick an account'),
    transferAccountId: z.string(),
    categoryId: z.string(),
    amount: z.string().trim().min(1, 'Amount is required'),
    occurredOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date'),
    payee: z.string().trim().max(200),
    notes: z.string().max(4000),
    labels: z.string().max(1000),
    goalId: z.string(),
    splits: z.array(
      z.object({
        categoryId: z.string(),
        amount: z.string().trim(),
        notes: z.string().max(1000),
      }),
    ),
    expenseItems: z.array(
      z.object({
        name: z.string().trim().max(200),
        price: z.string().trim(),
        quantity: z.string().trim(),
      }),
    ),
    isReviewed: z.boolean(),
    excludeFromStats: z.boolean(),
    /** 'auto' = date-match, 'none' = unlink, otherwise a trip id. */
    trip: z.string(),
    tripExempt: z.boolean(),
  })
  .superRefine((values, ctx) => {
    if (!parseMinor(values.amount)) {
      ctx.addIssue({
        code: 'custom',
        path: ['amount'],
        message: 'Enter an amount like 120.50',
      });
    }
    if (values.type === 'transfer' && values.splits.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['splits'],
        message: 'Transfers cannot be split',
      });
    }
    if (values.splits.length > 0 && values.type !== 'transfer') {
      const total = parseMinor(values.amount);
      let sum = 0;
      let complete = true;
      values.splits.forEach((split, index) => {
        if (!split.categoryId) {
          ctx.addIssue({
            code: 'custom',
            path: ['splits', index, 'categoryId'],
            message: 'Pick a category',
          });
          complete = false;
        }
        const minor = parseMinor(split.amount);
        if (!minor) {
          ctx.addIssue({
            code: 'custom',
            path: ['splits', index, 'amount'],
            message: 'Enter an amount',
          });
          complete = false;
        } else {
          sum += minor;
        }
      });
      if (complete && total !== null && sum !== total) {
        ctx.addIssue({
          code: 'custom',
          path: ['amount'],
          message: 'Split amounts must add up to the total',
        });
      }
    }
    if (values.type === 'savings' && !values.goalId) {
      ctx.addIssue({
        code: 'custom',
        path: ['goalId'],
        message: 'Pick the goal this savings goes toward',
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
type TransactionFormValues = z.infer<typeof transactionFormSchema>;

const today = () => new Date().toISOString().slice(0, 10);

const toFormValues = (tx: Transaction | null): TransactionFormValues => ({
  type: tx?.type ?? 'expense',
  accountId: tx?.accountId ?? '',
  transferAccountId: tx?.transferAccountId ?? '',
  categoryId: tx?.categoryId ?? '',
  amount: tx ? minorToInput(tx.amountMinor) : '',
  occurredOn: tx?.occurredOn ?? today(),
  payee: tx?.payee ?? '',
  notes: tx?.notes ?? '',
  labels: tx?.labels?.join(', ') ?? '',
  goalId: tx?.goalId ?? '',
  splits: (tx?.splits ?? []).map((split) => ({
    categoryId: split.categoryId,
    amount: minorToInput(split.amountMinor),
    notes: split.notes ?? '',
  })),
  expenseItems: (tx?.expenseItems ?? []).map((item) => ({
    name: item.name,
    price: minorToInput(item.priceMinor),
    quantity: String(item.quantity),
  })),
  isReviewed: tx?.isReviewed ?? false,
  excludeFromStats: tx?.excludeFromStats ?? false,
  trip: tx?.tripId ?? (tx ? 'none' : 'auto'),
  tripExempt: tx?.tripAssignment === 'exempted',
});

function TransactionForm({
  transaction,
  orgId,
  workspaceId,
  accounts,
  categories,
  goals,
  trips,
  payeeSuggestions,
  onDone,
}: {
  transaction: Transaction | null;
  orgId: string;
  workspaceId: string;
  accounts: Account[];
  categories: Category[];
  goals: Goal[];
  trips: Trip[];
  payeeSuggestions: string[];
  onDone: () => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const payeeListId = useId();
  const form = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionFormSchema),
    defaultValues: toFormValues(transaction),
  });
  const type = useWatch({ control: form.control, name: 'type' });
  const accountId = useWatch({ control: form.control, name: 'accountId' });
  const amountValue = useWatch({ control: form.control, name: 'amount' });
  const splits = useWatch({ control: form.control, name: 'splits' });
  const splitFields = useFieldArray({ control: form.control, name: 'splits' });
  const itemFields = useFieldArray({ control: form.control, name: 'expenseItems' });
  const [receiptImages, setReceiptImages] = useState<ReceiptImage[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  // Existing receipts carry data URLs only via the dedicated endpoint.
  const storedReceipts = useQuery({
    queryKey: ['finance', orgId, workspaceId, 'receipts', transaction?.id],
    queryFn: () => api.finance.transactionReceipts(orgId, workspaceId, transaction!.id),
    enabled: !!transaction && transaction.receipts.length > 0,
  });
  useEffect(() => {
    if (storedReceipts.data) setReceiptImages(storedReceipts.data);
  }, [storedReceipts.data]);
  const tripChoice = useWatch({ control: form.control, name: 'trip' });
  void tripChoice;
  const receiptsReady = !transaction || transaction.receipts.length === 0 || !!storedReceipts.data;
  const currency =
    accounts.find((a) => a.id === accountId)?.currency ?? accounts[0]?.currency ?? 'USD';
  const splitMode = type !== 'transfer' && splits.length > 0;
  const showItems = type === 'expense' || type === 'refund';
  const categoryOptions = categories
    .filter((c) => c.isActive && c.type === categoryTypeFor(type))
    .map((c) => ({ value: c.id, label: c.name }));
  const splitSum = (splits ?? []).reduce((sum, s) => sum + (parseMinor(s.amount) ?? 0), 0);
  const totalMinor = parseMinor(amountValue);
  const splitRemaining = totalMinor === null ? null : totalMinor - splitSum;

  const save = useMutation({
    mutationFn: (values: TransactionFormValues) => {
      const amountMinor = parseMinor(values.amount)!;
      const splitInputs =
        values.type !== 'transfer' && values.splits.length > 0
          ? values.splits.map((split) => ({
              categoryId: split.categoryId,
              amountMinor: parseMinor(split.amount)!,
              notes: split.notes || null,
            }))
          : undefined;
      const labels = values.labels
        .split(',')
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 20);
      const expenseItems =
        showItems && values.expenseItems.length > 0
          ? values.expenseItems
              .filter((i) => i.name.trim() && parseMinor(i.price) !== null)
              .map((i) => ({
                name: i.name.trim(),
                priceMinor: parseMinor(i.price)!,
                quantity: Math.max(1, Math.floor(Number(i.quantity) || 1)),
              }))
          : [];
      // Trip link: 'auto' lets the server date-match, 'none' unlinks,
      // a trip id links manually ('exempted' keeps the link but skips trip totals).
      const tripFields =
        values.type === 'transfer'
          ? {}
          : values.trip === 'auto'
            ? transaction
              ? { tripId: null, tripAssignment: 'auto' as const }
              : {}
            : values.trip === 'none'
              ? { tripId: null, tripAssignment: null }
              : {
                  tripId: values.trip,
                  tripAssignment: values.tripExempt ? ('exempted' as const) : ('manual' as const),
                };
      const shared = {
        amountMinor,
        occurredOn: values.occurredOn,
        payee: values.payee || null,
        notes: values.notes || null,
        labels,
        goalId: values.type === 'transfer' ? null : values.goalId || null,
        categoryId: splitInputs ? null : values.categoryId || null,
        isReviewed: values.isReviewed,
        excludeFromStats: values.excludeFromStats,
        expenseItems,
        ...tripFields,
        ...(receiptsReady && { receiptImages }),
        ...(values.type !== 'transfer' && { currency, splits: splitInputs ?? [] }),
      };
      return transaction
        ? api.finance.updateTransaction(orgId, workspaceId, transaction.id, {
            ...shared,
          } satisfies UpdateTransactionInput)
        : api.finance.createTransaction(orgId, workspaceId, {
            accountId: values.accountId,
            transferAccountId: values.type === 'transfer' ? values.transferAccountId || null : null,
            type: values.type,
            ...shared,
          } satisfies CreateTransactionInput);
    },
    onSuccess: () => {
      toast(transaction ? 'Transaction updated' : 'Transaction added', { tone: 'success' });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.finance.transactions(orgId, workspaceId, {}),
      });
      void queryClient.invalidateQueries({
        queryKey: ['finance', orgId, workspaceId, 'transactions'],
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.finance.accounts(orgId, workspaceId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.finance.balances(orgId, workspaceId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.finance.trips(orgId, workspaceId),
      });
      onDone();
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  const select = (
    name: 'type' | 'accountId' | 'transferAccountId' | 'categoryId' | 'goalId' | 'trip',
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
      {select(
        'type',
        'Type',
        TRANSACTION_TYPES.map((t) => ({ value: t, label: TYPE_LABELS[t] })),
      )}
      {select(
        'accountId',
        type === 'transfer' ? 'From account' : 'Account',
        accounts
          .filter((a) => a.isActive)
          .map((a) => ({
            value: a.id,
            label: `${a.name} (${a.currency})`,
          })),
        'Pick an account',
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
        !splitMode &&
        select('categoryId', 'Category', categoryOptions, 'Uncategorized', false)}
      {type !== 'transfer' && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-800">Category splits</p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={splitFields.fields.length >= 50}
              onClick={() => splitFields.append({ categoryId: '', amount: '', notes: '' })}
            >
              <Plus size={14} /> Add split
            </Button>
          </div>
          {splitFields.fields.map((field, index) => (
            <div key={field.id} className="flex flex-col gap-1">
              <div className="flex items-end gap-2">
                <div className="min-w-0 flex-1">
                  <Controller
                    control={form.control}
                    name={`splits.${index}.categoryId`}
                    render={({ field: f, fieldState }) => (
                      <SelectField
                        label="Category"
                        placeholder="Pick a category"
                        value={f.value}
                        onValueChange={f.onChange}
                        error={fieldState.error?.message}
                        options={categoryOptions}
                      />
                    )}
                  />
                </div>
                <div className="w-28 shrink-0">
                  <FormTextField<TransactionFormValues>
                    label="Amount"
                    name={`splits.${index}.amount`}
                    inputMode="decimal"
                    placeholder="0.00"
                  />
                </div>
                <button
                  type="button"
                  className="icon-button mb-0.5 shrink-0"
                  aria-label="Remove split"
                  onClick={() => splitFields.remove(index)}
                >
                  <X size={15} />
                </button>
              </div>
              <FormTextField<TransactionFormValues>
                label="Split note (optional)"
                name={`splits.${index}.notes`}
                placeholder="e.g. groceries part"
              />
            </div>
          ))}
          {splitMode && splitRemaining !== null && (
            <p
              className={`text-xs ${splitRemaining === 0 ? 'text-emerald-600' : 'text-amber-600'}`}
            >
              {splitRemaining === 0
                ? 'Fully allocated'
                : splitRemaining > 0
                  ? `${formatMinor(splitRemaining, currency)} left to allocate`
                  : `${formatMinor(-splitRemaining, currency)} over the total`}
            </p>
          )}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <FormTextField<TransactionFormValues>
          label={`Amount (${currency})`}
          name="amount"
          inputMode="decimal"
          placeholder="0.00"
          required
        />
        <FormTextField<TransactionFormValues> label="Date" name="occurredOn" type="date" required />
      </div>
      <FormTextField<TransactionFormValues>
        label="Payee"
        name="payee"
        placeholder="Who was it?"
        list={payeeListId}
        autoComplete="off"
      />
      <datalist id={payeeListId}>
        {payeeSuggestions.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      {type !== 'transfer' && (
        <div className="grid grid-cols-2 gap-3">
          <FormTextField<TransactionFormValues>
            label="Labels"
            name="labels"
            placeholder="reimbursable, business"
          />
          {select(
            'goalId',
            type === 'savings' ? 'Goal (required)' : 'Goal',
            [
              { value: '', label: type === 'savings' ? 'Pick a goal' : 'None' },
              ...goals
                .filter((g) => g.status === 'active')
                .map((g) => ({ value: g.id, label: g.name })),
            ],
            type === 'savings' ? 'Pick a goal' : 'None',
            type === 'savings',
          )}
        </div>
      )}
      {type !== 'transfer' && trips.length > 0 && (
        <div className="flex flex-col gap-3">
          {select(
            'trip',
            'Trip',
            [
              { value: 'auto', label: 'Auto (by date)' },
              { value: 'none', label: 'Not on a trip' },
              ...trips.map((t) => ({
                value: t.id,
                label: `${t.icon ? `${t.icon} ` : ''}${t.name} (${t.startDate} → ${t.endDate})`,
              })),
            ],
            'Auto (by date)',
            false,
          )}
          {tripChoice !== 'auto' && tripChoice !== 'none' && (
            <Controller
              control={form.control}
              name="tripExempt"
              render={({ field }) => (
                <SwitchField
                  label="Exclude from trip totals"
                  hint="Keeps the trip link but doesn't count toward its spend"
                  checked={field.value}
                  onChange={field.onChange}
                />
              )}
            />
          )}
        </div>
      )}
      {showItems && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-800">Items</p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={itemFields.fields.length >= 100}
              onClick={() => itemFields.append({ name: '', price: '', quantity: '1' })}
            >
              <Plus size={14} /> Add item
            </Button>
          </div>
          {itemFields.fields.map((field, index) => (
            <div key={field.id} className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <FormTextField<TransactionFormValues>
                  label="Item"
                  name={`expenseItems.${index}.name`}
                  placeholder="e.g. Coffee"
                />
              </div>
              <div className="w-28 shrink-0">
                <FormTextField<TransactionFormValues>
                  label="Price"
                  name={`expenseItems.${index}.price`}
                  inputMode="decimal"
                  placeholder="0.00"
                />
              </div>
              <div className="w-20 shrink-0">
                <FormTextField<TransactionFormValues>
                  label="Qty"
                  name={`expenseItems.${index}.quantity`}
                  inputMode="numeric"
                  placeholder="1"
                />
              </div>
              <button
                type="button"
                className="icon-button mb-0.5 shrink-0"
                aria-label="Remove item"
                onClick={() => itemFields.remove(index)}
              >
                <X size={15} />
              </button>
            </div>
          ))}
        </div>
      )}
      <FormTextField<TransactionFormValues> label="Notes" name="notes" />
      <div className="flex flex-col gap-3 rounded-lg border border-line p-3">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-1.5 text-sm font-medium text-slate-800">
            <Paperclip size={14} /> Receipts
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={receiptImages.length >= 5}
            onClick={() => fileInput.current?.click()}
          >
            <Plus size={14} /> Attach
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []).slice(0, 5 - receiptImages.length);
              for (const file of files) {
                if (file.size > 3_500_000) {
                  toast(`${file.name} is over ~2.5 MB — compress it first`, { tone: 'warning' });
                  continue;
                }
                const reader = new FileReader();
                reader.onload = () =>
                  setReceiptImages((prev) =>
                    prev.length < 5 && typeof reader.result === 'string'
                      ? [
                          ...prev,
                          { fileName: file.name, mimeType: file.type, dataUrl: reader.result },
                        ]
                      : prev,
                  );
                reader.readAsDataURL(file);
              }
              e.target.value = '';
            }}
          />
        </div>
        {receiptImages.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {receiptImages.map((r, i) => (
              <div key={`${r.fileName}-${i}`} className="relative">
                <img
                  src={r.dataUrl}
                  alt={r.fileName}
                  className="h-16 w-16 rounded-md border border-line object-cover"
                />
                <button
                  type="button"
                  className="absolute -right-1.5 -top-1.5 rounded-full bg-slate-800 p-0.5 text-white"
                  aria-label={`Remove ${r.fileName}`}
                  onClick={() => setReceiptImages((prev) => prev.filter((_, j) => j !== i))}
                >
                  <X size={11} />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          <Controller
            control={form.control}
            name="isReviewed"
            render={({ field }) => (
              <SwitchField
                label="Reviewed"
                hint="Marked as checked against a statement"
                checked={field.value}
                onChange={field.onChange}
              />
            )}
          />
          <Controller
            control={form.control}
            name="excludeFromStats"
            render={({ field }) => (
              <SwitchField
                label="Exclude from stats"
                hint="Hidden from budgets and reports; balance still changes"
                checked={field.value}
                onChange={field.onChange}
              />
            )}
          />
        </div>
      </div>
      <div className="flex justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={save.isPending}>
          {transaction ? 'Save changes' : 'Add transaction'}
        </Button>
      </div>
    </Form>
  );
}

const TYPE_ICONS = {
  expense: ArrowUpRight,
  income: ArrowDownLeft,
  transfer: ArrowLeftRight,
  refund: RotateCcw,
  savings: PiggyBank,
  investment: LineChart,
} as const;

export function TransactionsSection() {
  const { organizationId, workspaceId } = usePortal();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState({ type: '', accountId: '', from: '', to: '' });
  const [dialog, setDialog] = useState<{ open: boolean; transaction: Transaction | null }>({
    open: false,
    transaction: null,
  });

  const accounts = useQuery({
    queryKey: queryKeys.finance.accounts(organizationId, workspaceId),
    queryFn: () => api.finance.accounts(organizationId, workspaceId),
    enabled: !!organizationId && !!workspaceId,
  });
  const categories = useQuery({
    queryKey: queryKeys.finance.categories(organizationId, workspaceId),
    queryFn: () => api.finance.categories(organizationId, workspaceId),
    enabled: !!organizationId && !!workspaceId,
  });
  const goals = useQuery({
    queryKey: queryKeys.budget.goals(organizationId, workspaceId),
    queryFn: () => api.budget.goals(organizationId, workspaceId),
    enabled: !!organizationId && !!workspaceId,
  });
  const trips = useQuery({
    queryKey: queryKeys.finance.trips(organizationId, workspaceId),
    queryFn: () => api.finance.trips(organizationId, workspaceId),
    enabled: !!organizationId && !!workspaceId,
  });
  const transactions = useInfiniteQuery({
    queryKey: queryKeys.finance.transactions(organizationId, workspaceId, filters),
    queryFn: ({ pageParam }) =>
      api.finance.transactions(organizationId, workspaceId, {
        page: pageParam,
        pageSize: PAGE_SIZE,
        ...(filters.type && { type: filters.type }),
        ...(filters.accountId && { accountId: filters.accountId }),
        ...(filters.from && { from: filters.from }),
        ...(filters.to && { to: filters.to }),
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, pages) => {
      const fetched = pages.reduce((sum, p) => sum + p.items.length, 0);
      return fetched < lastPage.total ? pages.length + 1 : undefined;
    },
    enabled: !!organizationId && !!workspaceId,
  });

  const remove = useMutation({
    mutationFn: (transactionId: string) =>
      api.finance.deleteTransaction(organizationId, workspaceId, transactionId),
    onSuccess: () => {
      toast('Transaction deleted', { tone: 'success' });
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

  const items = useMemo(
    () => transactions.data?.pages.flatMap((p) => p.items) ?? [],
    [transactions.data],
  );
  const payeeSuggestions = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const tx of items) {
      const p = tx.payee?.trim();
      if (p && !seen.has(p.toLowerCase())) {
        seen.add(p.toLowerCase());
        out.push(p);
        if (out.length >= 20) break;
      }
    }
    return out;
  }, [items]);

  const confirmDelete = (tx: Transaction) => {
    if (window.confirm('Delete this transaction? The account balance will be restored.')) {
      remove.mutate(tx.id);
    }
  };

  if (!organizationId || !workspaceId) {
    return (
      <>
        <PageHeading
          eyebrow="Money"
          title="Transactions."
          description="Every expense, income and transfer in this workspace."
        />
        <Card>
          <EmptyState
            icon={ArrowLeftRight}
            title="No workspace selected"
            description="Pick a household and workspace above to see its transactions."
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
  const categoryName = (id: string | null) =>
    id ? (categories.data?.find((c) => c.id === id)?.name ?? 'Category') : null;
  const tripName = (id: string | null) =>
    id ? (trips.data?.find((t) => t.id === id)?.name ?? 'Trip') : null;

  return (
    <>
      <PageHeading
        eyebrow="Money"
        title="Transactions."
        description="Every expense, income and transfer in this workspace."
        action={
          <Button onClick={() => setDialog({ open: true, transaction: null })}>
            <Plus size={16} /> Add transaction
          </Button>
        }
      />

      <Card className="mb-4 flex flex-wrap items-end gap-3">
        <div className="w-40">
          <SelectField
            label="Type"
            value={filters.type}
            onValueChange={(v) => setFilters((f) => ({ ...f, type: v }))}
            options={[
              { value: '', label: 'All types' },
              ...TRANSACTION_TYPES.map((t) => ({ value: t, label: TYPE_LABELS[t] })),
            ]}
          />
        </div>
        <div className="w-48">
          <SelectField
            label="Account"
            value={filters.accountId}
            onValueChange={(v) => setFilters((f) => ({ ...f, accountId: v }))}
            options={[
              { value: '', label: 'All accounts' },
              ...(accounts.data ?? [])
                .filter((a) => a.isActive)
                .map((a) => ({ value: a.id, label: a.name })),
            ]}
          />
        </div>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
          From
          <input
            type="date"
            value={filters.from}
            onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))}
            className="h-[var(--control-height-input)] rounded-md border border-[var(--border-default)] bg-[var(--control-bg,var(--surface))] px-3 text-sm"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
          To
          <input
            type="date"
            value={filters.to}
            onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))}
            className="h-[var(--control-height-input)] rounded-md border border-[var(--border-default)] bg-[var(--control-bg,var(--surface))] px-3 text-sm"
          />
        </label>
      </Card>

      {transactions.isError && <Alert tone="danger">{errorMessage(transactions.error)}</Alert>}
      {transactions.isPending && (
        <div className="skeleton" role="status" aria-label="Loading transactions" />
      )}

      {transactions.data?.pages[0]?.total === 0 && (
        <Card>
          <EmptyState
            icon={ArrowLeftRight}
            title="No transactions yet"
            description="Record your first expense, income or transfer."
          >
            <Button onClick={() => setDialog({ open: true, transaction: null })}>
              <Plus size={16} /> Add transaction
            </Button>
          </EmptyState>
        </Card>
      )}

      <Card className="p-0">
        <ul className="divide-y divide-slate-100">
          {items.map((tx) => {
            const Icon = TYPE_ICONS[tx.type];
            const positive = tx.type === 'income' || tx.type === 'refund';
            const category = categoryName(tx.categoryId);
            return (
              <li key={tx.id} className="flex items-center gap-3 px-4 py-3">
                <span
                  className="mini-icon"
                  style={{ color: positive ? 'var(--success, #059669)' : undefined }}
                >
                  <Icon size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {tx.payee || category || TYPE_LABELS[tx.type]}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {tx.occurredOn}
                    {category ? ` · ${category}` : ''}
                    {tx.type === 'transfer'
                      ? ` · ${accountName(tx.accountId)} → ${accountName(tx.transferAccountId ?? '')}`
                      : ` · ${accountName(tx.accountId)}`}
                    {tx.splits.length > 0 ? ` · ${tx.splits.length} splits` : ''}
                    {tx.labels.length > 0 ? ` · ${tx.labels.join(', ')}` : ''}
                    {tx.goalId
                      ? ` · → ${goals.data?.find((g) => g.id === tx.goalId)?.name ?? 'goal'}`
                      : ''}
                    {tx.tripId
                      ? ` · ${tripName(tx.tripId)}${tx.tripAssignment === 'exempted' ? ' (excluded)' : ''}`
                      : ''}
                    {tx.origin !== 'manual' ? ` · via ${tx.origin}` : ''}
                    {tx.receipts.length > 0
                      ? ` · ${tx.receipts.length} receipt${tx.receipts.length > 1 ? 's' : ''}`
                      : ''}
                    {tx.excludeFromStats ? ' · excluded from stats' : ''}
                    {tx.isReviewed ? ' · reviewed' : ''}
                    {tx.hasBillSplit ? ' · split' : ''}
                  </p>
                </div>
                <span
                  className={`text-sm font-semibold ${positive ? 'text-emerald-600' : 'text-slate-800'}`}
                >
                  {positive ? '+' : tx.type === 'transfer' ? '' : '−'}
                  {formatMinor(tx.amountMinor, tx.currency)}
                </span>
                <div className="flex shrink-0 gap-1">
                  {tx.type === 'expense' && (
                    <Link
                      href={`/transactions/${tx.id}/split`}
                      className="icon-button"
                      aria-label="Split bill"
                      title="Split bill"
                    >
                      <Users size={15} />
                    </Link>
                  )}
                  <button
                    className="icon-button"
                    aria-label="Edit transaction"
                    onClick={() => setDialog({ open: true, transaction: tx })}
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    className="icon-button"
                    aria-label="Delete transaction"
                    disabled={remove.isPending}
                    onClick={() => confirmDelete(tx)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
        <InfiniteScrollSentinel
          onLoadMore={() => transactions.fetchNextPage()}
          hasMore={transactions.hasNextPage ?? false}
          isLoading={transactions.isFetchingNextPage}
          itemsCount={items.length}
          endLabel="All transactions loaded"
        />
      </Card>

      <Dialog
        open={dialog.open}
        title={dialog.transaction ? 'Edit transaction' : 'New transaction'}
        onClose={() => setDialog({ open: false, transaction: null })}
      >
        {dialog.open && (
          <TransactionForm
            key={dialog.transaction?.id ?? 'new'}
            transaction={dialog.transaction}
            orgId={organizationId}
            workspaceId={workspaceId}
            accounts={accounts.data ?? []}
            categories={categories.data ?? []}
            goals={goals.data ?? []}
            trips={trips.data ?? []}
            payeeSuggestions={payeeSuggestions}
            onDone={() => setDialog({ open: false, transaction: null })}
          />
        )}
      </Dialog>
    </>
  );
}
