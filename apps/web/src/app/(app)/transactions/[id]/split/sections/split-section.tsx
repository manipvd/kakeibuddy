'use client';

import { ApiError } from '@kbuddy/api-client';
import {
  MISC_SPLIT_ITEM_ID,
  SELF_SPLIT_PERSON_ID,
  type BillSplit,
  type SplitItemAssignment,
  type SplitPerson,
  type Transaction,
} from '@kbuddy/types';
import { Button, Card, buttonClasses, useToast } from '@kbuddy/ui-web';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Plus, Trash2, UserRound, Users } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PageHeading } from '@/components/common/page-heading';
import { EmptyState } from '@/components/common/empty-state';
import { usePortal } from '@/components/portal-shell';
import { api, errorMessage, queryKeys } from '@/lib/api';
import { formatMinor, parseMinor } from '@/lib/money';

type DraftPerson = SplitPerson & { isSelf?: boolean };
type DraftAssignment = {
  personIds: string[];
  mode: 'equal' | 'share';
  /** personId → major-unit string. */
  custom: Record<string, string>;
};

interface SplitEntry {
  id: string;
  name: string;
  totalMinor: number;
}

const splitEntries = (tx: Transaction): SplitEntry[] => {
  const entries: SplitEntry[] = tx.expenseItems.map((item, index) => ({
    id: String(index),
    name: item.name,
    totalMinor: item.priceMinor * item.quantity,
  }));
  const itemsTotal = entries.reduce((sum, e) => sum + e.totalMinor, 0);
  const misc = tx.amountMinor - itemsTotal;
  if (misc > 0) entries.push({ id: MISC_SPLIT_ITEM_ID, name: 'Misc', totalMinor: misc });
  return entries;
};

const newPersonId = () => `p-${Math.random().toString(36).slice(2, 10)}`;

/** Maps a draft person to API input; a former "me" gets a fresh id so it stops being self. */
const toPersonInput = (p: DraftPerson) => ({
  ...(p.isSelf ? {} : { id: p.id === SELF_SPLIT_PERSON_ID ? newPersonId() : p.id }),
  name: p.name.trim(),
  isSelf: p.isSelf || undefined,
});

function PersonEditor({
  people,
  onChange,
}: {
  people: DraftPerson[];
  onChange: (people: DraftPerson[]) => void;
}) {
  const update = (index: number, patch: Partial<DraftPerson>) =>
    onChange(people.map((p, i) => (i === index ? { ...p, ...patch } : p)));
  return (
    <div className="flex flex-col gap-2">
      {people.map((person, index) => (
        <div key={person.id} className="flex items-center gap-2">
          <input
            className="bf-input flex-1"
            value={person.name}
            placeholder="Name"
            onChange={(e) => update(index, { name: e.target.value })}
          />
          <label className="flex shrink-0 items-center gap-1 text-xs text-slate-600">
            <input
              type="radio"
              name="split-self"
              checked={!!person.isSelf}
              onChange={() =>
                onChange(people.map((p, i) => ({ ...p, isSelf: i === index ? true : undefined })))
              }
            />
            me
          </label>
          <button
            type="button"
            className="icon-button"
            aria-label="Remove person"
            onClick={() => onChange(people.filter((_, i) => i !== index))}
          >
            <Trash2 size={15} />
          </button>
        </div>
      ))}
      <Button
        type="button"
        variant="secondary"
        className="self-start"
        onClick={() =>
          onChange([...people, { id: newPersonId(), name: '', isSelf: people.length === 0 }])
        }
      >
        <Plus size={15} /> Add person
      </Button>
    </div>
  );
}

export function SplitSection({ transactionId }: { transactionId: string }) {
  const { organizationId: orgId, workspaceId } = usePortal();
  const toast = useToast();
  const queryClient = useQueryClient();
  const enabled = !!orgId && !!workspaceId;

  const tx = useQuery({
    queryKey: queryKeys.finance.transaction(orgId, workspaceId, transactionId),
    queryFn: () => api.finance.transaction(orgId, workspaceId, transactionId),
    enabled,
  });
  const split = useQuery({
    queryKey: queryKeys.finance.billSplit(orgId, workspaceId, transactionId),
    queryFn: async (): Promise<BillSplit | null> => {
      try {
        return await api.finance.billSplit(orgId, workspaceId, transactionId);
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
    enabled,
    retry: false,
  });

  // Draft state — initialized once per split, preserved across share-settle refetches.
  const [people, setPeople] = useState<DraftPerson[] | null>(null);
  const [drafts, setDrafts] = useState<Record<string, DraftAssignment>>({});
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [dirty, setDirty] = useState(false);
  const initializedFor = useRef<string | null>(null);

  useEffect(() => {
    const data = split.data;
    if (!data || initializedFor.current === `${data.id}:${data.updatedAt}` || dirty) return;
    initializedFor.current = `${data.id}:${data.updatedAt}`;
    const selfId = data.people.find((p) => p.id === SELF_SPLIT_PERSON_ID)?.id;
    setPeople(data.people.map((p) => ({ ...p, isSelf: p.id === selfId })));
    const next: Record<string, DraftAssignment> = {};
    for (const a of data.assignments) {
      next[a.receiptItemId] = {
        personIds: a.personIds,
        mode: a.splitMode,
        custom: Object.fromEntries(
          Object.entries(a.customAmounts ?? {}).map(([id, minor]) => [id, String(minor / 100)]),
        ),
      };
    }
    setDrafts(next);
    setExcluded(new Set(data.excludedItemIds));
    setDirty(false);
  }, [split.data, dirty]);

  const invalidate = () =>
    queryClient.invalidateQueries({
      queryKey: queryKeys.finance.billSplit(orgId, workspaceId, transactionId),
    });

  const create = useMutation({
    mutationFn: (list: DraftPerson[]) =>
      api.finance.createBillSplit(orgId, workspaceId, transactionId, {
        people: list.filter((p) => p.name.trim()).map(toPersonInput),
      }),
    onSuccess: () => {
      toast('Bill split created', { tone: 'success' });
      void invalidate();
      void queryClient.invalidateQueries({
        queryKey: queryKeys.finance.transactions(orgId, workspaceId, {}),
      });
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  const save = useMutation({
    mutationFn: () => {
      const all = (people ?? []).map((p) => p.id);
      const assignments: SplitItemAssignment[] = Object.entries(drafts)
        .filter(([, d]) => d.personIds.length > 0 && d.personIds.length < all.length)
        .map(([receiptItemId, d]) => ({
          receiptItemId,
          personIds: d.personIds,
          splitMode: d.mode,
          ...(d.mode === 'share' && {
            customAmounts: Object.fromEntries(
              Object.entries(d.custom)
                .map(([id, v]) => [id, parseMinor(v)] as const)
                .filter((e): e is readonly [string, number] => e[1] != null),
            ),
          }),
        }))
        // Share-mode assignments are kept even when everyone is selected.
        .concat(
          Object.entries(drafts)
            .filter(([, d]) => d.mode === 'share' && d.personIds.length === all.length)
            .map(([receiptItemId, d]) => ({
              receiptItemId,
              personIds: d.personIds,
              splitMode: 'share' as const,
              customAmounts: Object.fromEntries(
                Object.entries(d.custom)
                  .map(([id, v]) => [id, parseMinor(v)] as const)
                  .filter((e): e is readonly [string, number] => e[1] != null),
              ),
            })),
        );
      return api.finance.updateBillSplit(orgId, workspaceId, transactionId, {
        people: (people ?? []).filter((p) => p.name.trim()).map(toPersonInput),
        assignments,
        excludedItemIds: [...excluded],
      });
    },
    onSuccess: () => {
      toast('Split saved', { tone: 'success' });
      setDirty(false);
      void invalidate();
      void queryClient.invalidateQueries({
        queryKey: queryKeys.finance.transactions(orgId, workspaceId, {}),
      });
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  const settle = useMutation({
    mutationFn: ({ personId, settled }: { personId: string; settled: boolean }) =>
      api.finance.setBillSplitShare(orgId, workspaceId, transactionId, personId, { settled }),
    onSuccess: invalidate,
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  const copySummary = useMutation({
    mutationFn: (personId: string) =>
      api.finance.billSplitShareSummary(orgId, workspaceId, transactionId, personId),
    onSuccess: async (res) => {
      await navigator.clipboard.writeText(res.text);
      toast('Share message copied', { tone: 'success' });
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  const remove = useMutation({
    mutationFn: () => api.finance.deleteBillSplit(orgId, workspaceId, transactionId),
    onSuccess: () => {
      toast('Bill split removed', { tone: 'success' });
      initializedFor.current = null;
      setPeople(null);
      setDrafts({});
      setExcluded(new Set());
      void invalidate();
      void queryClient.invalidateQueries({
        queryKey: queryKeys.finance.transactions(orgId, workspaceId, {}),
      });
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  const transaction = tx.data;
  const data = split.data;
  const entries = useMemo(() => (transaction ? splitEntries(transaction) : []), [transaction]);
  const currency = transaction?.currency ?? data?.currency ?? 'USD';
  const allIds = (people ?? []).map((p) => p.id);

  const draftFor = (entryId: string): DraftAssignment =>
    drafts[entryId] ?? { personIds: allIds, mode: 'equal', custom: {} };

  const togglePerson = (entryId: string, personId: string) => {
    const current = draftFor(entryId);
    const selected = current.personIds.includes(personId)
      ? current.personIds.filter((id) => id !== personId)
      : [...current.personIds, personId];
    setDrafts({ ...drafts, [entryId]: { ...current, personIds: selected } });
    setDirty(true);
  };

  const setMode = (entryId: string, mode: 'equal' | 'share') => {
    const current = draftFor(entryId);
    setDrafts({ ...drafts, [entryId]: { ...current, mode } });
    setDirty(true);
  };

  const setCustom = (entryId: string, personId: string, value: string) => {
    const current = draftFor(entryId);
    setDrafts({
      ...drafts,
      [entryId]: { ...current, custom: { ...current.custom, [personId]: value } },
    });
    setDirty(true);
  };

  const toggleExcluded = (entryId: string) => {
    const next = new Set(excluded);
    if (next.has(entryId)) next.delete(entryId);
    else next.add(entryId);
    setExcluded(next);
    setDirty(true);
  };

  if (!orgId || !workspaceId) {
    return (
      <>
        <PageHeading
          eyebrow="Transactions"
          title="Split bill."
          description="Divide this expense across people."
        />
        <Card>
          <EmptyState
            icon={Users}
            title="No workspace selected"
            description="Pick a household and workspace above to split a bill."
          >
            <Link href="/organizations/new" className={buttonClasses('secondary')}>
              Create a household
            </Link>
          </EmptyState>
        </Card>
      </>
    );
  }

  if (tx.isPending || split.isPending) {
    return (
      <>
        <PageHeading
          eyebrow="Transactions"
          title="Split bill."
          description="Divide this expense across people."
        />
        <div className="skeleton" role="status" aria-label="Loading" />
      </>
    );
  }

  if (tx.isError || split.isError) {
    return (
      <>
        <PageHeading
          eyebrow="Transactions"
          title="Split bill."
          description="Divide this expense across people."
        />
        <Card>
          <p className="text-sm text-rose-600">{errorMessage(tx.error ?? split.error)}</p>
        </Card>
      </>
    );
  }

  if (!transaction || transaction.type !== 'expense') {
    return (
      <>
        <PageHeading
          eyebrow="Transactions"
          title="Split bill."
          description="Divide this expense across people."
        />
        <Card>
          <EmptyState
            icon={Users}
            title="Can't split this transaction"
            description="Only expense transactions can be split across people."
          >
            <Link href="/transactions" className={buttonClasses('secondary')}>
              Back to transactions
            </Link>
          </EmptyState>
        </Card>
      </>
    );
  }

  // ---- create flow: no split yet ----
  if (!data) {
    const draftPeople = people ?? [{ id: newPersonId(), name: '', isSelf: true }];
    return (
      <>
        <PageHeading
          eyebrow="Transactions"
          title={`Split ${formatMinor(transaction.amountMinor, currency)}.`}
          description={`${transaction.payee ?? 'Bill'} · ${transaction.occurredOn}`}
        />
        <Card className="max-w-xl">
          <h2 className="mb-3 text-sm font-semibold">Who shared this bill?</h2>
          <PersonEditor
            people={draftPeople}
            onChange={(p) => {
              setPeople(p);
            }}
          />
          <div className="mt-4 flex justify-end gap-3">
            <Link href="/transactions" className={buttonClasses('ghost')}>
              Cancel
            </Link>
            <Button
              onClick={() => create.mutate(draftPeople)}
              loading={create.isPending}
              disabled={draftPeople.filter((p) => p.name.trim()).length === 0}
            >
              Start split
            </Button>
          </div>
        </Card>
      </>
    );
  }

  // ---- editor ----
  if (people === null) {
    return (
      <>
        <PageHeading
          eyebrow="Transactions"
          title="Split bill."
          description="Divide this expense across people."
        />
        <div className="skeleton" role="status" aria-label="Loading" />
      </>
    );
  }
  const personName = (id: string) => people.find((p) => p.id === id)?.name ?? id;

  return (
    <>
      <PageHeading
        eyebrow="Transactions"
        title={`Split ${formatMinor(transaction.amountMinor, currency)}.`}
        description={`${transaction.payee ?? 'Bill'} · ${transaction.occurredOn}`}
        action={
          <Button
            variant="secondary"
            onClick={() => {
              if (window.confirm('Remove this bill split?')) remove.mutate();
            }}
            loading={remove.isPending}
          >
            <Trash2 size={15} /> Remove split
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Card>
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <Users size={16} /> People
            </h2>
            <PersonEditor
              people={people ?? []}
              onChange={(p) => {
                setPeople(p);
                setDirty(true);
              }}
            />
          </Card>

          <Card>
            <h2 className="mb-1 text-sm font-semibold">Items</h2>
            <p className="mb-3 text-xs text-slate-500">
              Choose who each item belongs to. Unchecked items split across everyone.
            </p>
            <div className="flex flex-col gap-3">
              {entries.map((entry) => {
                const draft = draftFor(entry.id);
                const isExcluded = excluded.has(entry.id);
                const effectiveIds =
                  draft.personIds.length === allIds.length ? allIds : draft.personIds;
                return (
                  <div
                    key={entry.id}
                    className={`rounded-xl border p-3 ${isExcluded ? 'border-slate-200 opacity-60' : 'border-slate-200'}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="min-w-0 truncate text-sm font-medium">{entry.name}</p>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-sm font-semibold">
                          {formatMinor(entry.totalMinor, currency)}
                        </span>
                        <label className="flex items-center gap-1 text-xs text-slate-500">
                          <input
                            type="checkbox"
                            checked={isExcluded}
                            onChange={() => toggleExcluded(entry.id)}
                          />
                          exclude
                        </label>
                      </div>
                    </div>
                    {!isExcluded && (
                      <>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {(people ?? []).map((person) => {
                            const selected = effectiveIds.includes(person.id);
                            return (
                              <button
                                key={person.id}
                                type="button"
                                onClick={() => togglePerson(entry.id, person.id)}
                                className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                                  selected
                                    ? 'bg-teal-600 text-white'
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                }`}
                              >
                                {person.name || 'Unnamed'}
                              </button>
                            );
                          })}
                        </div>
                        <div className="mt-2 flex items-center gap-2 text-xs">
                          <span className="text-slate-500">Mode:</span>
                          {(['equal', 'share'] as const).map((mode) => (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => setMode(entry.id, mode)}
                              className={`rounded-full px-2.5 py-0.5 font-medium ${
                                draft.mode === mode
                                  ? 'bg-teal-100 text-teal-800'
                                  : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {mode === 'equal' ? 'Equal' : 'Custom amounts'}
                            </button>
                          ))}
                        </div>
                        {draft.mode === 'share' && (
                          <div className="mt-2 grid gap-2 sm:grid-cols-2">
                            {effectiveIds.map((personId) => (
                              <label key={personId} className="flex flex-col gap-1 text-xs">
                                <span className="text-slate-500">{personName(personId)}</span>
                                <input
                                  className="bf-input"
                                  inputMode="decimal"
                                  placeholder="0.00"
                                  value={draft.custom[personId] ?? ''}
                                  onChange={(e) => setCustom(entry.id, personId, e.target.value)}
                                />
                              </label>
                            ))}
                            <p className="text-xs text-slate-400 sm:col-span-2">
                              Any remainder splits equally among selected people.
                            </p>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          <Card>
            <h2 className="mb-3 text-sm font-semibold">Who owes what</h2>
            <div className="flex flex-col gap-2">
              {(data.shares ?? []).map((share) => {
                const person = data.people.find((p) => p.id === share.personId);
                const isSelf = share.personId === SELF_SPLIT_PERSON_ID;
                return (
                  <div
                    key={share.personId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <UserRound size={16} className="shrink-0 text-slate-400" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {person?.name ?? share.personId}
                          {isSelf ? ' (you)' : ''}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatMinor(share.amountMinor, currency)}
                          {share.settled ? ' · settled' : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {!isSelf && !share.settled && (
                        <button
                          type="button"
                          className="icon-button"
                          aria-label="Copy share message"
                          onClick={() => copySummary.mutate(share.personId)}
                        >
                          <Copy size={15} />
                        </button>
                      )}
                      <label className="flex items-center gap-1 text-xs text-slate-600">
                        <input
                          type="checkbox"
                          checked={share.settled}
                          disabled={isSelf || settle.isPending}
                          onChange={(e) =>
                            settle.mutate({ personId: share.personId, settled: e.target.checked })
                          }
                        />
                        <Check size={14} />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-slate-400">
              Shares update after you save item assignments. Mark people as settled once they repay
              you.
            </p>
          </Card>

          <div className="flex justify-end gap-3">
            <Link href="/transactions" className={buttonClasses('ghost')}>
              Back
            </Link>
            <Button
              onClick={() => {
                const invalid = Object.values(drafts).some(
                  (d) =>
                    d.mode === 'share' &&
                    Object.values(d.custom).some((v) => v.trim() !== '' && parseMinor(v) == null),
                );
                if (invalid) {
                  toast('Check the custom amounts — use numbers like 12.50', { tone: 'danger' });
                  return;
                }
                save.mutate();
              }}
              loading={save.isPending}
              disabled={!dirty}
            >
              Save split
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
