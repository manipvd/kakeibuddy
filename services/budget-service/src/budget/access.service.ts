import { Inject, Injectable } from '@nestjs/common';
import type { ErrorCode } from '@kbuddy/types';
import type {
  Account,
  Category,
  CreateTransactionInput,
  MonthSpending,
  Transaction,
  Workspace,
} from '@kbuddy/types';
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

/** Service-to-service GET against an upstream's /v1/internal/* namespace. */
async function internalRequest<T>(
  options: ServiceApiOptions,
  fetcher: typeof fetch,
  path: string,
  init?: { method?: string; body?: unknown },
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
      method: init?.method ?? 'GET',
      headers: {
        accept: 'application/json',
        'x-service-key': options.serviceKey,
        ...(init?.body !== undefined && { 'content-type': 'application/json' }),
      },
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    throw new AppError(
      502,
      options.unavailableCode ?? ERROR_CODES.ORGANIZATION_SERVICE_UNAVAILABLE,
      'Upstream service is unavailable',
    );
  }
  if (response.status === 404) throw AppError.notFound('Resource');
  if (!response.ok) {
    throw new AppError(
      502,
      options.errorCode ?? ERROR_CODES.ORGANIZATION_SERVICE_ERROR,
      'Upstream service request failed',
    );
  }
  return response.json() as Promise<T>;
}

async function request<T>(
  options: ServiceApiOptions,
  fetcher: typeof fetch,
  path: string,
  accessToken: string | undefined,
  init?: { method?: string; body?: unknown },
): Promise<T> {
  let response: Response;
  try {
    response = await fetcher(`${options.baseUrl.replace(/\/+$/, '')}${path}`, {
      method: init?.method ?? 'GET',
      headers: {
        accept: 'application/json',
        ...(accessToken && { authorization: `Bearer ${accessToken}` }),
        ...(init?.body !== undefined && { 'content-type': 'application/json' }),
      },
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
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
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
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

  /** Service-to-service: resolve the organization that owns a workspace (scheduler use). */
  workspaceOrganization(workspaceId: string) {
    return internalRequest<{ organizationId: string }>(
      this.options,
      this.fetcher,
      `/v1/internal/workspaces/${encodeURIComponent(workspaceId)}`,
    );
  }
}

/** Typed calls into finance-service, always forwarding the caller's token. */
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

  private base(orgId: string, workspaceId: string) {
    return `/v1/finance/organizations/${encodeURIComponent(orgId)}/workspaces/${encodeURIComponent(workspaceId)}`;
  }

  spending(orgId: string, workspaceId: string, accessToken: string, month: string) {
    return request<MonthSpending>(
      this.options,
      this.fetcher,
      `${this.base(orgId, workspaceId)}/spending?month=${encodeURIComponent(month)}`,
      accessToken,
    );
  }

  accounts(orgId: string, workspaceId: string, accessToken: string) {
    return request<Account[]>(
      this.options,
      this.fetcher,
      `${this.base(orgId, workspaceId)}/accounts`,
      accessToken,
    );
  }

  categories(orgId: string, workspaceId: string, accessToken: string) {
    return request<Category[]>(
      this.options,
      this.fetcher,
      `${this.base(orgId, workspaceId)}/categories`,
      accessToken,
    );
  }

  createTransaction(
    orgId: string,
    workspaceId: string,
    accessToken: string,
    input: CreateTransactionInput,
  ) {
    return request<Transaction>(
      this.options,
      this.fetcher,
      `${this.base(orgId, workspaceId)}/transactions`,
      accessToken,
      { method: 'POST', body: input },
    );
  }

  /** Deletes a transaction on behalf of the caller — used to reverse loan payments. */
  deleteTransaction(
    orgId: string,
    workspaceId: string,
    accessToken: string,
    transactionId: string,
  ) {
    return request<void>(
      this.options,
      this.fetcher,
      `${this.base(orgId, workspaceId)}/transactions/${encodeURIComponent(transactionId)}`,
      accessToken,
      { method: 'DELETE' },
    );
  }

  /**
   * Service-to-service transaction create for the recurring scheduler — no user token,
   * authenticated with the shared service key. `createdBy` attributes the row.
   */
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
      { method: 'POST', body: { ...input, createdBy } },
    );
  }
}
