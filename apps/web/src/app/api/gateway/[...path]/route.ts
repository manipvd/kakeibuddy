import type { NextRequest } from 'next/server';
import { ERROR_CODES, type ErrorCode } from '@kbuddy/types';
import { getTokens } from '@/lib/auth';
import { serverEnv } from '@/lib/env';
import { isAllowedOrigin } from '@/lib/tokens';

type Context = { params: Promise<{ path: string[] }> };

const fail = (status: number, code: ErrorCode, message: string) =>
  Response.json({ error: { code, message } }, { status });

/**
 * Backend-for-frontend proxy. The browser authenticates to the portal with its session cookie;
 * the access token is attached here, server-side, and never reaches client-side JavaScript.
 */
async function handle(request: NextRequest, context: Context) {
  const env = serverEnv();
  if (
    !isAllowedOrigin(
      request.method,
      request.headers.get('origin'),
      new URL(env.NEXTAUTH_URL).origin,
    )
  ) {
    return fail(403, ERROR_CODES.FORBIDDEN, 'Cross-origin requests are not allowed');
  }

  const { accessToken, sessionCookies, refreshFailed } = await getTokens();
  if (!accessToken)
    return fail(401, ERROR_CODES.UNAUTHENTICATED, 'Your session has expired; sign in again');
  if (refreshFailed) {
    // The access token is due for renewal but Keycloak could not be reached. Forwarding it
    // would surface as a bogus 401; a 503 lets the client retry instead of expiring the session.
    return fail(503, ERROR_CODES.UPSTREAM_UNAVAILABLE, 'The service is temporarily unavailable');
  }

  const { path } = await context.params;
  if (path.some((segment) => segment === '.' || segment === '..')) {
    return fail(404, ERROR_CODES.NOT_FOUND, 'Route not found');
  }
  const target = new URL(
    `/api/${path.map(encodeURIComponent).join('/')}${request.nextUrl.search}`,
    env.GATEWAY_URL,
  );
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const contentType = request.headers.get('content-type');

  const body = hasBody ? await request.arrayBuffer() : undefined;
  // In development the services restart when shared packages rebuild, and for a few seconds
  // they refuse connections or answer 502/503 through the gateway. Idempotent requests retry
  // through that window instead of flashing a spurious error on the page.
  const maxAttempts = request.method === 'GET' || request.method === 'HEAD' ? 3 : 1;
  let upstream: Response | undefined;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, attempt * 1200));
    upstream = undefined;
    try {
      upstream = await fetch(target, {
        method: request.method,
        headers: {
          authorization: `Bearer ${accessToken}`,
          accept: 'application/json',
          ...(hasBody && contentType && { 'content-type': contentType }),
        },
        body,
        cache: 'no-store',
        signal: AbortSignal.timeout(20_000),
      });
    } catch {
      continue;
    }
    if (upstream.status < 502 || upstream.status > 504) break;
  }
  if (!upstream) {
    return fail(502, ERROR_CODES.UPSTREAM_UNAVAILABLE, 'The service is temporarily unavailable');
  }

  const headers = new Headers({ 'cache-control': 'no-store' });
  for (const name of ['content-type', 'x-correlation-id', 'retry-after']) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  for (const cookie of sessionCookies) headers.append('set-cookie', cookie);
  return new Response(upstream.status === 204 ? null : upstream.body, {
    status: upstream.status,
    headers,
  });
}

export { handle as GET, handle as POST, handle as PATCH, handle as PUT, handle as DELETE };
