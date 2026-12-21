import { ERROR_CODES, type ErrorCode, type ErrorResponse, type Paginated } from '@kbuddy/types';

export { ERROR_CODES };
export type { ErrorCode };

export const CORRELATION_HEADER = 'x-correlation-id';

const CORRELATION_ID_PATTERN = /^[A-Za-z0-9._-]{8,128}$/;

export function resolveCorrelationId(incoming: unknown): string {
  return typeof incoming === 'string' && CORRELATION_ID_PATTERN.test(incoming)
    ? incoming
    : globalThis.crypto.randomUUID();
}

export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }

  static badRequest(code: ErrorCode, message: string, details?: unknown) {
    return new AppError(400, code, message, details);
  }
  static unauthorized(message = 'Authentication required') {
    return new AppError(401, ERROR_CODES.UNAUTHENTICATED, message);
  }
  static forbidden(message = 'You do not have permission to perform this action') {
    return new AppError(403, ERROR_CODES.FORBIDDEN, message);
  }
  static notFound(what: string) {
    return new AppError(404, ERROR_CODES.NOT_FOUND, `${what} not found`);
  }
  static conflict(code: ErrorCode, message: string) {
    return new AppError(409, code, message);
  }
}

export function toErrorResponse(
  code: ErrorCode,
  message: string,
  extra: { details?: unknown; correlationId?: string } = {},
): ErrorResponse {
  return {
    error: {
      code,
      message,
      ...(extra.details !== undefined && { details: extra.details }),
      ...(extra.correlationId && { correlationId: extra.correlationId }),
    },
  };
}

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export interface PageParams {
  page: number;
  pageSize: number;
  skip: number;
  take: number;
}

export function pageParams(page?: number, pageSize?: number): PageParams {
  const p = Number.isInteger(page) && page! > 0 ? page! : 1;
  const size =
    Number.isInteger(pageSize) && pageSize! > 0
      ? Math.min(pageSize!, MAX_PAGE_SIZE)
      : DEFAULT_PAGE_SIZE;
  return { page: p, pageSize: size, skip: (p - 1) * size, take: size };
}

export function paginated<T>(items: T[], total: number, params: PageParams): Paginated<T> {
  return { items, page: params.page, pageSize: params.pageSize, total };
}

export function slugify(input: string, maxLength = 48): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, maxLength)
    .replace(/^-+|-+$/g, '');
}
