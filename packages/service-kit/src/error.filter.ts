import {
  Catch,
  HttpException,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { InvalidTokenError } from '@kbuddy/auth';
import { ERROR_CODES, AppError, toErrorResponse, type ErrorCode } from '@kbuddy/utilities';
import type { Response } from 'express';
import type { ServiceRequest } from './auth.js';

const STATUS_CODES: Record<number, ErrorCode> = {
  400: ERROR_CODES.BAD_REQUEST,
  401: ERROR_CODES.UNAUTHENTICATED,
  403: ERROR_CODES.FORBIDDEN,
  404: ERROR_CODES.NOT_FOUND,
  405: ERROR_CODES.METHOD_NOT_ALLOWED,
  409: ERROR_CODES.CONFLICT,
  413: ERROR_CODES.PAYLOAD_TOO_LARGE,
  415: ERROR_CODES.UNSUPPORTED_MEDIA_TYPE,
  422: ERROR_CODES.UNPROCESSABLE_ENTITY,
  429: ERROR_CODES.RATE_LIMITED,
  503: ERROR_CODES.SERVICE_UNAVAILABLE,
};

interface Normalized {
  status: number;
  code: ErrorCode;
  message: string;
  details?: unknown;
}

function normalize(exception: unknown): Normalized {
  if (exception instanceof AppError) {
    return {
      status: exception.status,
      code: exception.code,
      message: exception.message,
      details: exception.details,
    };
  }
  if (exception instanceof InvalidTokenError) {
    return {
      status: 401,
      code: ERROR_CODES.UNAUTHENTICATED,
      message: exception.message,
    };
  }
  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const body = exception.getResponse();
    const bodyMessage = typeof body === 'object' ? (body as { message?: unknown }).message : body;
    if (status === 400 && Array.isArray(bodyMessage)) {
      return {
        status,
        code: ERROR_CODES.VALIDATION_FAILED,
        message: 'Request validation failed',
        details: bodyMessage,
      };
    }
    return {
      status,
      code:
        STATUS_CODES[status] ??
        (status >= 500 ? ERROR_CODES.INTERNAL_ERROR : ERROR_CODES.REQUEST_FAILED),
      message:
        status === 503
          ? 'Service temporarily unavailable'
          : status >= 500
            ? 'An unexpected error occurred'
            : typeof bodyMessage === 'string'
              ? bodyMessage
              : exception.message,
    };
  }
  return {
    status: 500,
    code: ERROR_CODES.INTERNAL_ERROR,
    message: 'An unexpected error occurred',
  };
}

@Catch()
export class ErrorResponseFilter implements ExceptionFilter {
  private readonly logger = new Logger('ErrorResponseFilter');

  catch(exception: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const request = http.getRequest<ServiceRequest>();
    const response = http.getResponse<Response>();
    const { status, code, message, details } = normalize(exception);

    if (status >= 500) {
      this.logger.error(
        { err: exception, correlationId: request.id },
        `Unhandled error on ${request.method} ${request.url}`,
      );
    }
    response
      .status(status)
      .json(toErrorResponse(code, message, { details, correlationId: request.id }));
  }
}
