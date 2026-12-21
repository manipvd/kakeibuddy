export interface TokenSet {
  accessToken: string;
  refreshToken?: string;
  idToken?: string;
  /** Epoch milliseconds. */
  expiresAt: number;
}

export interface OidcClient {
  issuer: string;
  clientId: string;
  clientSecret: string;
}

const EXPIRY_MARGIN_MS = 30_000;

export const isFresh = (tokens: Pick<TokenSet, 'expiresAt'>, now = Date.now()) =>
  now < tokens.expiresAt - EXPIRY_MARGIN_MS;

export const issuerUrl = (issuer: string, path: string) => `${issuer.replace(/\/+$/, '')}${path}`;

/**
 * Exchanges the refresh token for a new token set. Concurrent calls with the same refresh
 * token share one upstream request — a page firing parallel queries must not stampede Keycloak.
 *
 * Throws `RefreshTokenDead` only when Keycloak definitively rejects the session (invalid_grant);
 * network errors and 5xx are transient and must not destroy the session.
 */
export class RefreshTokenDead extends Error {}

const inFlight = new Map<string, Promise<TokenSet>>();

export async function refreshTokens(
  current: TokenSet,
  client: OidcClient,
  doFetch: typeof fetch = fetch,
  now = Date.now(),
): Promise<TokenSet> {
  if (!current.refreshToken) throw new RefreshTokenDead('No refresh token available');
  const key = current.refreshToken;
  const existing = inFlight.get(key);
  if (existing) return existing;
  const attempt = exchangeRefreshToken(current, client, doFetch, now).finally(() => {
    inFlight.delete(key);
  });
  inFlight.set(key, attempt);
  return attempt;
}

async function exchangeRefreshToken(
  current: TokenSet,
  client: OidcClient,
  doFetch: typeof fetch,
  now: number,
): Promise<TokenSet> {
  const response = await doFetch(issuerUrl(client.issuer, '/protocol/openid-connect/token'), {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: current.refreshToken!,
      client_id: client.clientId,
      client_secret: client.clientSecret,
    }),
    cache: 'no-store',
  });
  if (!response.ok) {
    if (response.status === 400 || response.status === 401) {
      throw new RefreshTokenDead(`Token refresh rejected with status ${response.status}`);
    }
    throw new Error(`Token refresh failed with status ${response.status}`);
  }
  const body = (await response.json()) as {
    access_token: string;
    refresh_token?: string;
    id_token?: string;
    expires_in: number;
  };
  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token ?? current.refreshToken,
    idToken: body.id_token ?? current.idToken,
    expiresAt: now + body.expires_in * 1000,
  };
}

/** Mutating requests must come from the portal's own pages. */
export function isAllowedOrigin(method: string, origin: string | null, ownOrigin: string): boolean {
  if (method === 'GET' || method === 'HEAD') return true;
  return origin === ownOrigin;
}
