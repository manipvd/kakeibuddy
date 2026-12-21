import { Inject, Injectable } from '@nestjs/common';
import { AppError, ERROR_CODES } from '@kbuddy/utilities';

export const KEYCLOAK_ADMIN_OPTIONS = Symbol('KEYCLOAK_ADMIN_OPTIONS');

export interface KeycloakAdminOptions {
  baseUrl: string;
  realm: string;
  clientId: string;
  clientSecret: string;
  fetch?: typeof fetch;
}

export interface KeycloakSession {
  id: string;
  userId: string;
  ipAddress?: string;
  start: number;
  lastAccess: number;
  clients?: Record<string, string>;
}

const TIMEOUT_MS = 5000;
const EXPIRY_MARGIN_MS = 10_000;

/** Minimal Keycloak Admin REST client authenticated with the service's own client credentials. */
@Injectable()
export class KeycloakAdminClient {
  private token?: { value: string; expiresAt: number };
  private readonly baseUrl: string;
  private readonly fetch: typeof fetch;

  constructor(@Inject(KEYCLOAK_ADMIN_OPTIONS) private readonly options: KeycloakAdminOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.fetch = options.fetch ?? fetch;
  }

  async listUserSessions(userId: string): Promise<KeycloakSession[]> {
    const response = await this.request('GET', `/users/${encodeURIComponent(userId)}/sessions`);
    if (response.status === 404) return [];
    if (!response.ok) throw this.unavailable(response.status);
    return (await response.json()) as KeycloakSession[];
  }

  async deleteSession(sessionId: string): Promise<void> {
    const response = await this.request('DELETE', `/sessions/${encodeURIComponent(sessionId)}`);
    if (!response.ok && response.status !== 404) throw this.unavailable(response.status);
  }

  /** Finds a user by exact email — used to block taking an address already registered. */
  async findUserIdByEmail(email: string): Promise<string | null> {
    const response = await this.request(
      'GET',
      `/users?email=${encodeURIComponent(email)}&exact=true`,
    );
    if (!response.ok) throw this.unavailable(response.status);
    const users = (await response.json()) as { id: string }[];
    return users[0]?.id ?? null;
  }

  /**
   * Changes the sign-in email. The realm uses the email as the username
   * (`registrationEmailAsUsername`), so both must move together.
   */
  async updateUserEmail(userId: string, email: string): Promise<void> {
    const response = await this.request(
      'PUT',
      `/users/${encodeURIComponent(userId)}`,
      JSON.stringify({ email, username: email, emailVerified: true }),
    );
    if (!response.ok) throw this.unavailable(response.status);
  }

  async resetUserPassword(userId: string, password: string): Promise<void> {
    const response = await this.request(
      'PUT',
      `/users/${encodeURIComponent(userId)}/reset-password`,
      JSON.stringify({ type: 'password', value: password, temporary: false }),
    );
    if (!response.ok) throw this.unavailable(response.status);
  }

  /** Ends every session — applied after a password change so stolen cookies die with it. */
  async logoutUser(userId: string): Promise<void> {
    const response = await this.request('POST', `/users/${encodeURIComponent(userId)}/logout`);
    if (!response.ok && response.status !== 404) throw this.unavailable(response.status);
  }

  private async request(
    method: string,
    path: string,
    body?: string,
    retry = true,
  ): Promise<Response> {
    const token = await this.accessToken();
    const response = await this.send(
      `${this.baseUrl}/admin/realms/${encodeURIComponent(this.options.realm)}${path}`,
      {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          accept: 'application/json',
          ...(body && { 'content-type': 'application/json' }),
        },
        ...(body && { body }),
      },
    );
    if (response.status === 401 && retry) {
      this.token = undefined;
      return this.request(method, path, body, false);
    }
    return response;
  }

  private async accessToken(): Promise<string> {
    if (this.token && this.token.expiresAt > Date.now()) return this.token.value;
    const response = await this.send(
      `${this.baseUrl}/realms/${encodeURIComponent(this.options.realm)}/protocol/openid-connect/token`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'client_credentials',
          client_id: this.options.clientId,
          client_secret: this.options.clientSecret,
        }),
      },
    );
    if (!response.ok) throw this.unavailable(response.status);
    const body = (await response.json()) as { access_token: string; expires_in: number };
    this.token = {
      value: body.access_token,
      expiresAt: Date.now() + body.expires_in * 1000 - EXPIRY_MARGIN_MS,
    };
    return this.token.value;
  }

  private async send(url: string, init: RequestInit): Promise<Response> {
    try {
      return await this.fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (cause) {
      throw Object.assign(this.unavailable(), { cause });
    }
  }

  private unavailable(status?: number) {
    return new AppError(
      503,
      ERROR_CODES.IDENTITY_PROVIDER_UNAVAILABLE,
      'The identity provider could not complete the request',
      status ? { providerStatus: status } : undefined,
    );
  }
}
