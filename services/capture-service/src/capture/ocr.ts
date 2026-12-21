import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Tesseract from 'tesseract.js';
import { AppError, ERROR_CODES } from '@kbuddy/utilities';

export interface ReceiptImage {
  buffer: Buffer;
  mimeType: string;
}

export interface ReceiptOcr {
  /** Extracts plain text from a receipt photo. */
  extractText(image: ReceiptImage): Promise<string>;
}

export const RECEIPT_OCR = Symbol('RECEIPT_OCR');

const SUPPORTED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);

/**
 * Tesseract.js OCR. The worker (and `eng.traineddata`, fetched from the
 * jsDelivr CDN on first use) is created lazily and kept for the process
 * lifetime — the first recognition pays a multi-second startup cost.
 */
@Injectable()
export class TesseractReceiptOcr implements ReceiptOcr, OnModuleDestroy {
  private worker: Promise<Tesseract.Worker> | null = null;

  private getWorker() {
    this.worker ??= Tesseract.createWorker('eng');
    return this.worker;
  }

  async extractText(image: ReceiptImage): Promise<string> {
    if (!SUPPORTED_MIME.has(image.mimeType)) {
      throw AppError.badRequest(
        ERROR_CODES.VALIDATION_FAILED,
        `Unsupported image type "${image.mimeType}" — use PNG, JPEG or WebP`,
      );
    }
    try {
      const worker = await this.getWorker();
      const { data } = await worker.recognize(image.buffer as unknown as Tesseract.ImageLike);
      const text = data.text.trim();
      if (!text) throw new Error('OCR produced no text');
      return text;
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(
        503,
        ERROR_CODES.CAPTURE_SERVICE_UNAVAILABLE,
        'Could not extract text from the image — try a clearer photo',
      );
    }
  }

  async onModuleDestroy() {
    const worker = await this.worker?.catch(() => null);
    await worker?.terminate().catch(() => {});
    this.worker = null;
  }
}
