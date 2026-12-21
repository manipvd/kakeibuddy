import { Inject, Injectable } from '@nestjs/common';
import type { ErrorCode } from '@kbuddy/types';
import type { CreateTransactionInput, Transaction, Workspace } from '@kbuddy/types';
import { AppError, ERROR_CODES } from '@kbuddy/utilities';

export const ORGANIZATION_API = Symbol('ORGANIZATION_API');
export const FINANCE_API = Symbol('FINANCE_API');
export interface ServiceApiOptions {
  baseUrl: string;
  fetch?: typeof fetch;
  /** Shared secret sent as x-service-key on /v1/internal/* calls. */
  serviceKey?: string;
  /** Error codes used when the upstream call fails; each client sets its own. */
  unavailableCode?: ErrorCode;
  errorCode?: ErrorCode;
}

async function request<T>(
  options: ServiceApiOptions,
  fetcher: typeof fetch,
  path: string,
  accessToken: string | undefined,
): Promise<T> {
  let response: Response;
  try {
    response = await fetcher(`${options.baseUrl.replace(/\/+$/, '')}${path}`, {
      headers: {
        accept: 'application/json',
        ...(accessToken && { authorization: `Bearer ${accessToken}` }),
      },
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    throw new AppError(
      502,
      options.unavailableCode ?? ERROR_CODES.ORGANIZATION_SERVICE_UNAVAILABLE,
      'Upstream service is unavailable',
    );
  }
  if (response.status === 404) throw AppError.notFound('Workspace or organization');
  if (response.status === 401) throw AppError.unauthorized();
  if (response.status === 403) throw AppError.forbidden();
  if (!response.ok) {
    throw new AppError(
      502,
      options.errorCode ?? ERROR_CODES.ORGANIZATION_SERVICE_ERROR,
      'Upstream service request failed',
    );
  }
  return response.json() as Promise<T>;
}

/** Service-to-service call against an upstream's /v1/internal/* namespace. */
async function internalRequest<T>(
  options: ServiceApiOptions,
  fetcher: typeof fetch,
  path: string,
  body: unknown,
): Promise<T> {
  if (!options.serviceKey) {
    throw new AppError(
      503,
      options.unavailableCode ?? ERROR_CODES.SERVICE_UNAVAILABLE,
      'Service key is not configured',
    );
  }
  let response: Response;
  try {
    response = await fetcher(`${options.baseUrl.replace(/\/+$/, '')}${path}`, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'x-service-key': options.serviceKey,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    throw new AppError(
      502,
      options.unavailableCode ?? ERROR_CODES.FINANCE_SERVICE_UNAVAILABLE,
      'Upstream service is unavailable',
    );
  }
  if (response.status === 404) throw AppError.notFound('Resource');
  if (!response.ok) {
    throw new AppError(
      502,
      options.errorCode ?? ERROR_CODES.FINANCE_SERVICE_ERROR,
      'Upstream service request failed',
    );
  }
  return response.json() as Promise<T>;
}

/** Confirms the caller belongs to the organization and that the workspace belongs to it. */
@Injectable()
export class AccessService {
  private readonly fetcher: typeof fetch;

  constructor(@Inject(ORGANIZATION_API) private readonly options: ServiceApiOptions) {
    this.fetcher = options.fetch ?? fetch;
  }

  async requireWorkspace(
    organizationId: string,
    workspaceId: string,
    accessToken: string,
  ): Promise<Workspace> {
    const workspaces = await request<Workspace[]>(
      this.options,
      this.fetcher,
      `/v1/organizations/${encodeURIComponent(organizationId)}/workspaces`,
      accessToken,
    );
    const workspace = workspaces.find((item) => item.id === workspaceId);
    if (!workspace) throw AppError.notFound('Workspace');
    return workspace;
  }
}

/**
 * Transaction writes into finance-service go through its internal endpoint — capture jobs
 * are confirmed by a user action but there is no per-transaction user token at that point,
 * so the shared service key authenticates and `createdBy` carries the submitter's subject.
 */
@Injectable()
export class FinanceApi {
  private readonly fetcher: typeof fetch;
  private readonly options: ServiceApiOptions;

  constructor(@Inject(FINANCE_API) options: ServiceApiOptions) {
    this.options = {
      ...options,
      unavailableCode: options.unavailableCode ?? ERROR_CODES.FINANCE_SERVICE_UNAVAILABLE,
      errorCode: options.errorCode ?? ERROR_CODES.FINANCE_SERVICE_ERROR,
    };
    this.fetcher = options.fetch ?? fetch;
  }

  createTransactionService(
    orgId: string,
    workspaceId: string,
    input: CreateTransactionInput,
    createdBy: string,
  ) {
    return internalRequest<Transaction>(
      this.options,
      this.fetcher,
      `/v1/internal/finance/organizations/${encodeURIComponent(orgId)}/workspaces/${encodeURIComponent(workspaceId)}/transactions`,
      { ...input, createdBy },
    );
  }
}
