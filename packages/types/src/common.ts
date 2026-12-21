import type { ErrorCode } from './errors.js';

export interface ErrorBody {
  code: ErrorCode;
  message: string;
  details?: unknown;
  correlationId?: string;
}

export interface ErrorResponse {
  error: ErrorBody;
}

export interface PageQuery {
  page?: number;
  pageSize?: number;
}

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}
