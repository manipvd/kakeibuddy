import type { TransactionType } from './finance.js';

/** Where captured text came from. `receipt_image` is reserved for the OCR pipeline. */
export const CAPTURE_JOB_KINDS = ['sms', 'receipt_text', 'receipt_image'] as const;
export type CaptureJobKind = (typeof CAPTURE_JOB_KINDS)[number];

/** `pending` = parsed drafts awaiting user confirmation; `confirmed` = posted to finance. */
export const CAPTURE_JOB_STATUSES = ['pending', 'confirmed', 'failed'] as const;
export type CaptureJobStatus = (typeof CAPTURE_JOB_STATUSES)[number];

/** A parsed transaction candidate — not yet a ledger entry. */
export interface CaptureDraft {
  /** ISO calendar date the spend/income occurred. */
  occurredOn: string;
  amountMinor: number;
  /** ISO 4217 code when the text declared one; finance defaults to the account currency. */
  currency?: string;
  type: Extract<TransactionType, 'expense' | 'income'>;
  payee?: string;
  notes?: string;
}

export interface CaptureJob {
  id: string;
  workspaceId: string;
  kind: CaptureJobKind;
  status: CaptureJobStatus;
  drafts: CaptureDraft[];
  /** Finance transaction IDs produced by confirmation, in draft order. */
  transactionIds: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  confirmedAt: string | null;
}

export interface CreateCaptureJobInput {
  kind: CaptureJobKind;
  /** Raw SMS / receipt text. For `receipt_image`, a storage reference or extracted text. */
  text: string;
}

export interface ConfirmCaptureEntry {
  /** Index into the job's `drafts` array. */
  draftIndex: number;
  accountId: string;
  /** Overrides the draft's parsed category when provided. */
  categoryId?: string | null;
}

export interface ConfirmCaptureJobInput {
  entries: ConfirmCaptureEntry[];
}

export interface ConfirmCaptureJobResult {
  jobId: string;
  transactionIds: string[];
}
