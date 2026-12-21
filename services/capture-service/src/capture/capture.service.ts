import { Inject, Injectable } from '@nestjs/common';
import type {
  CaptureDraft,
  CaptureJob,
  CaptureJobKind,
  ConfirmCaptureJobInput,
  ConfirmCaptureJobResult,
  CreateCaptureJobInput,
  CreateTransactionInput,
} from '@kbuddy/types';
import { EventPublisher, PiiService } from '@kbuddy/service-kit';
import { AppError, ERROR_CODES } from '@kbuddy/utilities';
import type { CaptureJob as CaptureJobRow } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma.service.js';
import { AccessService, FinanceApi } from './access.service.js';
import { RECEIPT_OCR, type ReceiptImage, type ReceiptOcr } from './ocr.js';
import { parseCaptureText } from './parser.js';

const toJob = (
  row: CaptureJobRow,
  pii: PiiService | null,
): Omit<CaptureJob, 'drafts'> & { drafts: CaptureDraft[] } => ({
  id: row.id,
  workspaceId: row.workspaceId,
  kind: row.kind as CaptureJob['kind'],
  status: row.status as CaptureJob['status'],
  drafts: parseDrafts(row.draftsJson, pii),
  transactionIds: row.transactionIds,
  createdBy: row.createdBy,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
  confirmedAt: row.confirmedAt?.toISOString() ?? null,
});

function parseDrafts(draftsJson: string, pii: PiiService | null): CaptureDraft[] {
  try {
    const plain = pii ? pii.decrypt(draftsJson) : draftsJson;
    const parsed = JSON.parse(plain) as CaptureDraft[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

@Injectable()
export class CaptureService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly finance: FinanceApi,
    private readonly events: EventPublisher,
    @Inject(PiiService) private readonly pii: PiiService | null,
    @Inject(RECEIPT_OCR) private readonly ocr: ReceiptOcr,
  ) {}

  private encrypt(value: string): string {
    return this.pii ? this.pii.encrypt(value) : value;
  }

  private requireWorkspace(orgId: string, workspaceId: string, accessToken: string) {
    return this.access.requireWorkspace(orgId, workspaceId, accessToken);
  }

  async createJob(
    orgId: string,
    workspaceId: string,
    accessToken: string,
    userId: string,
    input: CreateCaptureJobInput,
  ): Promise<CaptureJob> {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    const drafts = parseCaptureText(input.kind as CaptureJobKind, input.text);
    const row = await this.prisma.captureJob.create({
      data: {
        workspaceId,
        kind: input.kind,
        sourceText: this.encrypt(input.text),
        draftsJson: this.encrypt(JSON.stringify(drafts)),
        createdBy: userId,
      },
    });
    return toJob(row, this.pii);
  }

  /**
   * Receipt-photo capture: OCR extracts the text, then the same parser produces
   * drafts. The extracted text (not the image) is stored, PII-encrypted.
   */
  async createImageJob(
    orgId: string,
    workspaceId: string,
    accessToken: string,
    userId: string,
    image: ReceiptImage,
  ): Promise<CaptureJob> {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    const text = await this.ocr.extractText(image);
    const drafts = parseCaptureText('receipt_image', text);
    const row = await this.prisma.captureJob.create({
      data: {
        workspaceId,
        kind: 'receipt_image',
        sourceText: this.encrypt(text),
        draftsJson: this.encrypt(JSON.stringify(drafts)),
        createdBy: userId,
      },
    });
    return toJob(row, this.pii);
  }

  async listJobs(orgId: string, workspaceId: string, accessToken: string): Promise<CaptureJob[]> {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    const rows = await this.prisma.captureJob.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return rows.map((row) => toJob(row, this.pii));
  }

  async getJob(
    orgId: string,
    workspaceId: string,
    jobId: string,
    accessToken: string,
  ): Promise<CaptureJob> {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    const row = await this.prisma.captureJob.findFirst({
      where: { id: jobId, workspaceId },
    });
    if (!row) throw new AppError(404, ERROR_CODES.CAPTURE_JOB_NOT_FOUND, 'Capture job not found');
    return toJob(row, this.pii);
  }

  /**
   * Posts the selected drafts to finance-service as real transactions (origin 'capture').
   * Entries reference drafts by index; each picks the destination account.
   */
  async confirmJob(
    orgId: string,
    workspaceId: string,
    jobId: string,
    accessToken: string,
    correlationId: string | undefined,
    input: ConfirmCaptureJobInput,
  ): Promise<ConfirmCaptureJobResult> {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    const row = await this.prisma.captureJob.findFirst({
      where: { id: jobId, workspaceId },
    });
    if (!row) throw new AppError(404, ERROR_CODES.CAPTURE_JOB_NOT_FOUND, 'Capture job not found');
    if (row.status !== 'pending') {
      throw AppError.badRequest(
        ERROR_CODES.VALIDATION_FAILED,
        'Only pending capture jobs can be confirmed',
      );
    }
    const drafts = parseDrafts(row.draftsJson, this.pii);
    const seen = new Set<number>();
    for (const entry of input.entries) {
      if (entry.draftIndex >= drafts.length || seen.has(entry.draftIndex)) {
        throw AppError.badRequest(
          ERROR_CODES.VALIDATION_FAILED,
          'Each entry must reference a distinct draft index',
        );
      }
      seen.add(entry.draftIndex);
    }

    const transactionIds: string[] = [];
    for (const entry of input.entries) {
      const draft = drafts[entry.draftIndex]!;
      const txInput: CreateTransactionInput = {
        accountId: entry.accountId,
        categoryId: entry.categoryId ?? null,
        type: draft.type,
        amountMinor: draft.amountMinor,
        ...(draft.currency && { currency: draft.currency }),
        occurredOn: draft.occurredOn,
        ...(draft.payee && { payee: draft.payee }),
        origin: 'capture',
      };
      const tx = await this.finance.createTransactionService(
        orgId,
        workspaceId,
        txInput,
        row.createdBy,
      );
      transactionIds.push(tx.id);
    }

    const confirmedAt = new Date();
    await this.prisma.captureJob.update({
      where: { id: row.id },
      data: { status: 'confirmed', transactionIds, confirmedAt },
    });

    await this.events.publish(
      'capture.job_completed',
      {
        organizationId: orgId,
        workspaceId,
        jobId: row.id,
        kind: row.kind,
        transactionIds,
      },
      correlationId,
    );

    return { jobId: row.id, transactionIds };
  }
}
