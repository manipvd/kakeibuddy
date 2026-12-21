'use client';

import {
  CAPTURE_JOB_KINDS,
  type Account,
  type CaptureDraft,
  type CaptureJob,
  type CaptureJobKind,
  type Category,
} from '@kbuddy/types';
import { Button, buttonClasses, Card, useToast } from '@kbuddy/ui-web';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, Inbox, ScanText } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { EmptyState } from '@/components/common/empty-state';
import { PageHeading } from '@/components/common/page-heading';
import { usePortal } from '@/components/portal-shell';
import { api, errorMessage, queryKeys } from '@/lib/api';
import { formatMinor } from '@/lib/money';

const KIND_LABELS: Record<CaptureJobKind, string> = {
  sms: 'Bank SMS',
  receipt_text: 'Receipt text',
  receipt_image: 'Receipt image',
};

const STATUS_LABELS: Record<CaptureJob['status'], string> = {
  pending: 'Awaiting review',
  confirmed: 'Posted',
  failed: 'Failed',
};

interface DraftSelection {
  include: boolean;
  accountId: string;
  categoryId: string;
}

export function ImportSection() {
  const { organizationId, workspaceId } = usePortal();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<CaptureJobKind>('sms');
  const [text, setText] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [job, setJob] = useState<CaptureJob | null>(null);
  const [selections, setSelections] = useState<Record<number, DraftSelection>>({});

  const enabled = !!organizationId && !!workspaceId;
  const jobs = useQuery({
    queryKey: queryKeys.capture.jobs(organizationId, workspaceId),
    queryFn: () => api.capture.jobs(organizationId, workspaceId),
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

  const activeAccounts = (accounts.data ?? []).filter((a) => a.isActive);

  const openJob = (next: CaptureJob) => {
    setJob(next);
    const nextSelections: Record<number, DraftSelection> = {};
    next.drafts.forEach((_, index) => {
      nextSelections[index] = {
        include: next.status === 'pending',
        accountId: activeAccounts[0]?.id ?? '',
        categoryId: '',
      };
    });
    setSelections(nextSelections);
  };

  const parse = useMutation({
    mutationFn: () =>
      api.capture.createJob(organizationId, workspaceId, { kind, text: text.trim() }),
    onSuccess: (created) => {
      toast(
        created.drafts.length > 0
          ? `Found ${created.drafts.length} transaction${created.drafts.length === 1 ? '' : 's'}`
          : 'No amounts found in that text',
        { tone: created.drafts.length > 0 ? 'success' : 'warning' },
      );
      openJob(created);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.capture.jobs(organizationId, workspaceId),
      });
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  const scanImage = useMutation({
    mutationFn: () => {
      if (!imageFile) throw new Error('Choose a receipt photo first');
      return api.capture.createImageJob(organizationId, workspaceId, imageFile);
    },
    onSuccess: (created) => {
      toast(
        created.drafts.length > 0
          ? `OCR found ${created.drafts.length} transaction${created.drafts.length === 1 ? '' : 's'}`
          : 'No amounts found in that image',
        { tone: created.drafts.length > 0 ? 'success' : 'warning' },
      );
      openJob(created);
      setImageFile(null);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.capture.jobs(organizationId, workspaceId),
      });
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  const confirm = useMutation({
    mutationFn: () => {
      if (!job) throw new Error('No job selected');
      const entries = job.drafts
        .map((draft, draftIndex) => ({ draft, draftIndex, sel: selections[draftIndex] }))
        .filter(({ sel }) => sel?.include && sel.accountId)
        .map(({ draftIndex, sel }) => ({
          draftIndex,
          accountId: sel!.accountId,
          categoryId: sel!.categoryId || null,
        }));
      if (entries.length === 0) throw new Error('Pick an account for at least one draft');
      return api.capture.confirmJob(organizationId, workspaceId, job.id, { entries });
    },
    onSuccess: (result) => {
      toast(`${result.transactionIds.length} transaction(s) added to your ledger`, {
        tone: 'success',
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.capture.jobs(organizationId, workspaceId),
      });
      void queryClient.invalidateQueries({
        queryKey: ['finance', organizationId, workspaceId, 'transactions'],
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.finance.accounts(organizationId, workspaceId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.finance.balances(organizationId, workspaceId),
      });
      setJob(null);
      setText('');
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  const review = useMutation({
    mutationFn: (jobId: string) => api.capture.getJob(organizationId, workspaceId, jobId),
    onSuccess: openJob,
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  const setSelection = (index: number, patch: Partial<DraftSelection>) =>
    setSelections((prev) => ({
      ...prev,
      [index]: { ...prev[index]!, ...patch },
    }));

  if (!organizationId || !workspaceId) {
    return (
      <>
        <PageHeading
          eyebrow="Capture"
          title="Import."
          description="Turn bank SMS and receipt text into transactions."
        />
        <Card>
          <EmptyState
            icon={Inbox}
            title="No workspace selected"
            description="Pick a household and workspace above to import transactions."
          >
            <Link href="/organizations/new" className={buttonClasses('secondary')}>
              Create a household
            </Link>
          </EmptyState>
        </Card>
      </>
    );
  }

  const categoryOptions = (type: CaptureDraft['type']) =>
    (categories.data ?? [])
      .filter((c: Category) => c.isActive && c.type === type)
      .map((c) => ({ value: c.id, label: c.name }));

  const includedCount = job
    ? job.drafts.filter((_, i) => selections[i]?.include && selections[i]?.accountId).length
    : 0;

  return (
    <>
      <PageHeading
        eyebrow="Capture"
        title="Import."
        description="Paste a bank SMS or receipt text — review the parsed drafts, then post them."
      />

      <Card>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-xs font-medium text-slate-500">Source</span>
              <select
                className="bf-input"
                value={kind}
                onChange={(e) => setKind(e.target.value as CaptureJobKind)}
              >
                {CAPTURE_JOB_KINDS.filter((k) => k !== 'receipt_image').map((k) => (
                  <option key={k} value={k}>
                    {KIND_LABELS[k]}
                  </option>
                ))}
              </select>
            </label>
            <Button
              className="ml-auto"
              onClick={() => parse.mutate()}
              loading={parse.isPending}
              disabled={!text.trim()}
            >
              <ScanText size={16} /> Parse text
            </Button>
          </div>
          <textarea
            className="bf-input"
            rows={5}
            placeholder={
              kind === 'sms'
                ? 'Paste the bank SMS here, e.g. "debited Rs 1,250.00 … on 21-12-2026 to BIGBAZaar"'
                : 'Paste receipt text here — the parser picks the total and merchant.'
            }
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-xs font-medium text-slate-500">Receipt photo</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-slate-700 hover:file:bg-slate-200"
                onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
              />
            </label>
            <Button
              className="ml-auto"
              variant="secondary"
              onClick={() => scanImage.mutate()}
              loading={scanImage.isPending}
              disabled={!imageFile}
            >
              <Camera size={16} /> Scan image
            </Button>
          </div>
          <p className="text-xs text-slate-500">
            Photos are OCR'd on the server (PNG, JPEG or WebP up to 8 MB); only the extracted text
            is stored.
          </p>
        </div>
      </Card>

      {job && (
        <Card>
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">
                {KIND_LABELS[job.kind]} · {job.drafts.length} draft
                {job.drafts.length === 1 ? '' : 's'}
              </h2>
              <span className="text-xs text-slate-500">{STATUS_LABELS[job.status]}</span>
            </div>
            {job.status === 'pending' ? (
              <>
                {job.drafts.map((draft, index) => {
                  const sel = selections[index]!;
                  const income = draft.type === 'income';
                  return (
                    <div
                      key={index}
                      className={`flex flex-wrap items-center gap-3 rounded-lg border p-3 ${sel.include ? '' : 'opacity-50'}`}
                    >
                      <input
                        type="checkbox"
                        aria-label={`Include draft ${index + 1}`}
                        checked={sel.include}
                        onChange={(e) => setSelection(index, { include: e.target.checked })}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {draft.payee || (income ? 'Income' : 'Expense')}
                        </p>
                        <p className="text-xs text-slate-500">
                          {draft.occurredOn} · {income ? 'income' : 'expense'}
                          {draft.currency ? ` · ${draft.currency}` : ''}
                        </p>
                      </div>
                      <span
                        className={`text-sm font-semibold ${income ? 'text-emerald-600' : 'text-slate-800'}`}
                      >
                        {income ? '+' : '−'}
                        {formatMinor(draft.amountMinor, draft.currency ?? 'USD')}
                      </span>
                      <select
                        className="bf-input bf-input-auto"
                        aria-label="Account"
                        value={sel.accountId}
                        onChange={(e) => setSelection(index, { accountId: e.target.value })}
                      >
                        <option value="">Account…</option>
                        {activeAccounts.map((a: Account) => (
                          <option key={a.id} value={a.id}>
                            {a.name} ({a.currency})
                          </option>
                        ))}
                      </select>
                      <select
                        className="bf-input bf-input-auto"
                        aria-label="Category"
                        value={sel.categoryId}
                        onChange={(e) => setSelection(index, { categoryId: e.target.value })}
                      >
                        <option value="">Uncategorized</option>
                        {categoryOptions(draft.type).map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
                <div className="flex justify-end">
                  <Button
                    onClick={() => confirm.mutate()}
                    loading={confirm.isPending}
                    disabled={includedCount === 0}
                  >
                    Post {includedCount} transaction{includedCount === 1 ? '' : 's'}
                  </Button>
                </div>
              </>
            ) : (
              <p className="text-sm text-slate-500">
                {job.transactionIds.length} transaction
                {job.transactionIds.length === 1 ? '' : 's'} posted
                {job.confirmedAt ? ` on ${job.confirmedAt.slice(0, 10)}` : ''}.
              </p>
            )}
          </div>
        </Card>
      )}

      <Card>
        <h2 className="mb-3 text-sm font-semibold">Recent imports</h2>
        {jobs.isPending && <div className="skeleton" role="status" aria-label="Loading imports" />}
        {jobs.data?.length === 0 && <p className="text-sm text-slate-500">No imports yet.</p>}
        <div className="flex flex-col gap-2">
          {jobs.data?.map((item) => (
            <div key={item.id} className="flex items-center justify-between gap-3 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium">
                  {KIND_LABELS[item.kind]} · {item.drafts.length} draft
                  {item.drafts.length === 1 ? '' : 's'}
                </p>
                <p className="text-xs text-slate-500">
                  {item.createdAt.slice(0, 10)} · {STATUS_LABELS[item.status]}
                </p>
              </div>
              {item.status === 'pending' && (
                <Button variant="secondary" onClick={() => review.mutate(item.id)}>
                  Review
                </Button>
              )}
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}
