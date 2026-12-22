'use client';

import type { KakeiboMonth, KakeiboSummary, UpsertKakeiboMonthInput } from '@kbuddy/types';
import { KAKEIBO_PILLARS } from '@kbuddy/types';
import { Button, Dialog, useToast } from '@kbuddy/ui-web';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api, errorMessage, queryKeys } from '@/lib/api';
import { formatMinor, parseMinor } from '@/lib/money';
import { pillarLabel, useKakeiboJapanese } from '@/lib/preferences';

const STEPS = ['Income', 'Fixed costs', 'Savings goal'] as const;

/** availableToSpend split across pillars, mirroring the service-side setup logic. */
const pillarPreview = (availableMinor: number) => {
  const share = Math.floor(availableMinor / KAKEIBO_PILLARS.length);
  return KAKEIBO_PILLARS.map((pillar) => ({
    pillar,
    minor:
      pillar === 'unexpected'
        ? Math.max(0, availableMinor - share * (KAKEIBO_PILLARS.length - 1))
        : Math.max(0, share),
  }));
};

export function KakeiboSetupDialog({
  open,
  onClose,
  orgId,
  workspaceId,
  month,
  currency,
}: {
  open: boolean;
  onClose: () => void;
  orgId: string;
  workspaceId: string;
  month: string;
  currency: string;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [showJa] = useKakeiboJapanese();
  const [step, setStep] = useState(0);
  const [targetMonth, setTargetMonth] = useState(month);
  const [income, setIncome] = useState('');
  const [fixed, setFixed] = useState('');
  const [savings, setSavings] = useState('');
  const [copyForward, setCopyForward] = useState('12');

  const incomeMinor = parseMinor(income) ?? 0;
  const fixedMinor = parseMinor(fixed) ?? 0;
  const savingsMinor = parseMinor(savings) ?? 0;
  const availableMinor = incomeMinor - fixedMinor - savingsMinor;
  const preview = pillarPreview(availableMinor);

  const reset = () => {
    setStep(0);
    setTargetMonth(month);
    setIncome('');
    setFixed('');
    setSavings('');
    setCopyForward('12');
  };

  const save = useMutation({
    mutationFn: () => {
      const input: UpsertKakeiboMonthInput = {
        month: targetMonth,
        incomeMinor,
        fixedExpensesMinor: fixedMinor,
        savingsGoalMinor: savingsMinor,
        currency,
        copyForwardMonths: Math.min(24, Math.max(0, Number(copyForward) || 0)),
      };
      return api.budget.upsertKakeiboMonth(orgId, workspaceId, input);
    },
    onSuccess: () => {
      toast('Kakeibo setup saved — pillar budgets created', { tone: 'success' });
      void queryClient.invalidateQueries({ queryKey: ['budget', orgId, workspaceId] });
      reset();
      onClose();
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  const stepValid =
    step === 0
      ? /^\d{4}-(0[1-9]|1[0-2])$/.test(targetMonth) && parseMinor(income) != null
      : step === 1
        ? parseMinor(fixed) != null
        : parseMinor(savings) != null;

  const field = (
    label: string,
    value: string,
    setValue: (v: string) => void,
    placeholder = '0.00',
  ) => (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-slate-600">{label}</span>
      <input
        className="bf-input"
        inputMode="decimal"
        placeholder={placeholder}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
    </label>
  );

  return (
    <Dialog
      open={open}
      title="Kakeibo setup"
      onClose={() => !save.isPending && (reset(), onClose())}
    >
      {open && (
        <div className="flex flex-col gap-4">
          <ol className="flex gap-2 text-xs font-medium">
            {STEPS.map((label, i) => (
              <li
                key={label}
                className={
                  i === step
                    ? 'rounded-full bg-teal-600 px-3 py-1 text-white'
                    : i < step
                      ? 'rounded-full bg-teal-100 px-3 py-1 text-teal-800'
                      : 'rounded-full bg-slate-100 px-3 py-1 text-slate-500'
                }
              >
                {i + 1}. {label}
              </li>
            ))}
          </ol>

          {step === 0 && (
            <div className="flex flex-col gap-3">
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-slate-600">Month</span>
                <input
                  type="month"
                  className="bf-input"
                  value={targetMonth}
                  onChange={(e) => setTargetMonth(e.target.value)}
                />
              </label>
              {field(`Expected income (${currency})`, income, setIncome)}
            </div>
          )}
          {step === 1 && field(`Fixed costs (${currency})`, fixed, setFixed)}
          {step === 2 && (
            <div className="flex flex-col gap-3">
              {field(`Savings goal (${currency})`, savings, setSavings)}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
                <p className="flex justify-between">
                  <span className="text-slate-600">Available to spend</span>
                  <span
                    className={`font-semibold ${availableMinor < 0 ? 'text-rose-600' : 'text-teal-700'}`}
                  >
                    {formatMinor(availableMinor, currency)}
                  </span>
                </p>
                {availableMinor > 0 && (
                  <div className="mt-2 flex flex-col gap-1 border-t border-slate-200 pt-2">
                    {preview.map(({ pillar, minor }) => (
                      <p key={pillar} className="flex justify-between text-xs text-slate-600">
                        <span>{pillarLabel(pillar, showJa)}</span>
                        <span>{formatMinor(minor, currency)}</span>
                      </p>
                    ))}
                  </div>
                )}
                {availableMinor < 0 && (
                  <p className="mt-2 text-xs text-rose-600">
                    Income doesn&apos;t cover fixed costs and savings — pillar budgets will be
                    skipped.
                  </p>
                )}
              </div>
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-slate-600">Copy setup to following months</span>
                <input
                  className="bf-input"
                  inputMode="numeric"
                  value={copyForward}
                  onChange={(e) => setCopyForward(e.target.value.replace(/\D/g, ''))}
                />
                <span className="text-xs text-slate-400">
                  Creates the same pillar budgets for the next N months (0–24).
                </span>
              </label>
            </div>
          )}

          <div className="flex justify-between gap-3">
            <Button
              type="button"
              variant="ghost"
              onClick={() => (step === 0 ? (reset(), onClose()) : setStep((s) => s - 1))}
              disabled={save.isPending}
            >
              {step === 0 ? 'Cancel' : 'Back'}
            </Button>
            {step < STEPS.length - 1 ? (
              <Button type="button" onClick={() => setStep((s) => s + 1)} disabled={!stepValid}>
                Next
              </Button>
            ) : (
              <Button
                type="button"
                onClick={() => save.mutate()}
                loading={save.isPending}
                disabled={!stepValid}
              >
                Save setup
              </Button>
            )}
          </div>
        </div>
      )}
    </Dialog>
  );
}

export function KakeiboReflectionDialog({
  open,
  onClose,
  orgId,
  workspaceId,
  month,
  summary,
}: {
  open: boolean;
  onClose: () => void;
  orgId: string;
  workspaceId: string;
  month: string;
  summary: KakeiboSummary | null;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [showJa] = useKakeiboJapanese();
  const [notes, setNotes] = useState('');
  const [loaded, setLoaded] = useState<string | null>(null);

  const months = useQuery({
    queryKey: queryKeys.budget.kakeiboMonths(orgId, workspaceId),
    queryFn: () => api.budget.kakeiboMonths(orgId, workspaceId),
    enabled: open,
  });
  const kMonth: KakeiboMonth | undefined = months.data?.find((m) => m.month === month);

  // Seed the textarea once the month's setup row loads.
  useEffect(() => {
    if (!months.data || loaded === month) return;
    setLoaded(month);
    setNotes(kMonth?.reflectionNotes ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [months.data, month]);

  const save = useMutation({
    mutationFn: () =>
      api.budget.updateKakeiboMonth(orgId, workspaceId, month, {
        reflectionNotes: notes.trim() || null,
        isReflectionComplete: true,
      }),
    onSuccess: () => {
      toast('Reflection saved', { tone: 'success' });
      void queryClient.invalidateQueries({ queryKey: ['budget', orgId, workspaceId] });
      onClose();
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  const currency = summary?.currency ?? 'USD';

  return (
    <Dialog
      open={open}
      title={`Monthly reflection — ${month}`}
      onClose={() => !save.isPending && onClose()}
    >
      {open && (
        <div className="flex flex-col gap-4">
          {months.isPending && <div className="skeleton" role="status" aria-label="Loading" />}
          {months.isError && <p className="text-sm text-rose-600">{errorMessage(months.error)}</p>}
          {months.data && !kMonth && (
            <p className="text-sm text-slate-600">
              No kakeibo setup for {month} yet — run &quot;Kakeibo setup&quot; first.
            </p>
          )}
          {kMonth && summary && (
            <>
              <div className="grid gap-2 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="text-xs text-slate-500">Q1 · Money available</p>
                  <p className="text-lg font-semibold">
                    {formatMinor(kMonth.incomeMinor, currency)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="text-xs text-slate-500">Q2 · Wanted to save</p>
                  <p className="text-lg font-semibold">
                    {formatMinor(kMonth.savingsGoalMinor, currency)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="text-xs text-slate-500">Q3 · Actually spent</p>
                  <p className="text-lg font-semibold">
                    {formatMinor(
                      KAKEIBO_PILLARS.reduce((sum, p) => sum + summary.pillars[p].spentMinor, 0),
                      currency,
                    )}
                  </p>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">
                  Spending by pillar
                </p>
                <div className="flex flex-col gap-1.5">
                  {KAKEIBO_PILLARS.map((pillar) => {
                    const data = summary.pillars[pillar];
                    return (
                      <div key={pillar} className="flex items-center justify-between text-sm">
                        <span className="text-slate-600">{pillarLabel(pillar, showJa)}</span>
                        <span className="font-medium">
                          {formatMinor(data.spentMinor, currency)}
                          {data.budgetedMinor != null && (
                            <span className="ml-1 text-xs text-slate-400">
                              / {formatMinor(data.budgetedMinor, currency)}
                            </span>
                          )}
                        </span>
                      </div>
                    );
                  })}
                  <div className="mt-1 flex items-center justify-between border-t border-slate-100 pt-1.5 text-sm font-semibold">
                    <span>Actual savings</span>
                    <span
                      className={summary.savingsMinor >= 0 ? 'text-emerald-600' : 'text-rose-600'}
                    >
                      {summary.savingsMinor >= 0 ? '+' : ''}
                      {formatMinor(summary.savingsMinor, currency)}
                    </span>
                  </div>
                </div>
              </div>
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-slate-600">Q4 · How can you improve?</span>
                <textarea
                  className="bf-input"
                  rows={4}
                  placeholder="What went well? What will you do differently next month?"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </label>
              {kMonth.isReflectionComplete && (
                <p className="text-xs text-teal-700">This month&apos;s reflection is complete.</p>
              )}
              <div className="flex justify-end gap-3">
                <Button type="button" variant="ghost" onClick={onClose} disabled={save.isPending}>
                  Cancel
                </Button>
                <Button type="button" onClick={() => save.mutate()} loading={save.isPending}>
                  Save reflection
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </Dialog>
  );
}
