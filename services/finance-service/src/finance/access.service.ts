import { Inject, Injectable } from '@nestjs/common';
import type { Workspace } from '@kbuddy/types';
import { AppError, ERROR_CODES } from '@kbuddy/utilities';

export const ORGANIZATION_API = Symbol('ORGANIZATION_API');
export interface OrganizationApiOptions {
  baseUrl: string;
  fetch?: typeof fetch;
}

@Injectable()
export class AccessService {
  private readonly fetcher: typeof fetch;

  constructor(@Inject(ORGANIZATION_API) private readonly options: OrganizationApiOptions) {
    this.fetcher = options.fetch ?? fetch;
  }

  private async request<T>(path: string, accessToken?: string): Promise<T> {
    let response: Response;
    try {
      response = await this.fetcher(`${this.options.baseUrl.replace(/\/+$/, '')}${path}`, {
        headers: {
          accept: 'application/json',
          ...(accessToken && { authorization: `Bearer ${accessToken}` }),
        },
        signal: AbortSignal.timeout(8_000),
      });
    } catch {
      throw new AppError(
        502,
        ERROR_CODES.ORGANIZATION_SERVICE_UNAVAILABLE,
        'Organization service is unavailable',
      );
    }
    if (response.status === 404) throw AppError.notFound('Workspace or organization');
    if (response.status === 401) throw AppError.unauthorized();
    if (response.status === 403) throw AppError.forbidden();
    if (!response.ok) {
      throw new AppError(
        502,
        ERROR_CODES.ORGANIZATION_SERVICE_ERROR,
        'Organization service request failed',
      );
    }
    return response.json() as Promise<T>;
  }

  /** Confirms the caller belongs to the organization and that the workspace belongs to it. */
  async requireWorkspace(
    organizationId: string,
    workspaceId: string,
    accessToken: string,
  ): Promise<Workspace> {
    const workspaces = await this.request<Workspace[]>(
      `/v1/organizations/${encodeURIComponent(organizationId)}/workspaces`,
      accessToken,
    );
    const workspace = workspaces.find((item) => item.id === workspaceId);
    if (!workspace) throw AppError.notFound('Workspace');
    return workspace;
  }
}
