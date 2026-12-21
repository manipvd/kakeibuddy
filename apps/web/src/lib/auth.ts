import { AsyncLocalStorage } from 'node:async_hooks';
import NextAuth, { getServerSession, type NextAuthOptions } from 'next-auth';
import KeycloakProvider from 'next-auth/providers/keycloak';
import { connection, NextRequest } from 'next/server';
import { serverEnv } from './env';
import { isFresh, RefreshTokenDead, refreshTokens, type TokenSet } from './tokens';

declare module 'next-auth' {
  interface Session {
    error?: 'SessionExpired';
  }
}

declare module 'next-auth/jwt' {
  interface JWT extends Partial<TokenSet> {
    error?: 'SessionExpired';
  }
}

interface TokenCapture {
  accessToken?: string;
  idToken?: string;
  refreshed?: boolean;
  /** The refresh was due but failed transiently — the access token cannot be trusted. */
  refreshFailed?: boolean;
}

/**
 * Lets server code read the access token produced by the `jwt` callback without ever putting it
 * on the session object, which next-auth serves to the browser.
 */
const tokenCapture = new AsyncLocalStorage<TokenCapture>();

export function authOptions(): NextAuthOptions {
  const env = serverEnv();
  const client = {
    issuer: env.OIDC_ISSUER,
    clientId: env.OIDC_CLIENT_ID,
    clientSecret: env.OIDC_CLIENT_SECRET,
  };

  return {
    secret: env.NEXTAUTH_SECRET,
    session: { strategy: 'jwt', maxAge: env.SESSION_MAX_AGE_SECONDS },
    jwt: { maxAge: env.SESSION_MAX_AGE_SECONDS },
    pages: { signIn: '/', error: '/' },
    providers: [KeycloakProvider(client)],
    callbacks: {
      async jwt({ token, account }) {
        if (account) {
          token.accessToken = account.access_token;
          token.refreshToken = account.refresh_token;
          token.idToken = account.id_token;
          token.expiresAt = (account.expires_at ?? 0) * 1000;
          delete token.error;
        } else if (!token.error && !isFresh({ expiresAt: token.expiresAt ?? 0 })) {
          try {
            Object.assign(token, await refreshTokens(token as TokenSet, client));
            const capture = tokenCapture.getStore();
            if (capture) capture.refreshed = true;
          } catch (error) {
            if (error instanceof RefreshTokenDead) {
              // Keycloak definitively rejected the session — nothing left to save.
              token.error = 'SessionExpired';
              delete token.accessToken;
              delete token.refreshToken;
            } else {
              // Transient failure (network, Keycloak 5xx): keep the refresh token so the
              // next request retries, and tell the proxy not to forward the dying token.
              const capture = tokenCapture.getStore();
              if (capture) capture.refreshFailed = true;
            }
          }
        }
        const capture = tokenCapture.getStore();
        if (capture) {
          capture.accessToken = token.error ? undefined : token.accessToken;
          capture.idToken = token.idToken;
        }
        return token;
      },
      async session({ session, token }) {
        if (token.error) session.error = token.error;
        return session;
      },
    },
  };
}

/** The signed-in session, or null when there is none or it can no longer be renewed. */
export async function getSession() {
  await connection();
  const session = await getServerSession(authOptions());
  return session && !session.error ? session : null;
}

/**
 * Server-only, for route handlers: resolves (and if needed refreshes) the caller's tokens.
 *
 * `getServerSession` cannot write cookies in the App Router, so a refreshed token set would be
 * lost and every later request would refresh again with an ageing refresh token. Running the
 * session endpoint in-process instead yields the re-encrypted cookie, returned here as
 * `sessionCookies` for the caller to set on its response.
 */
export async function getTokens() {
  await connection();
  const capture: TokenCapture = {};
  const response: Response = await tokenCapture.run(capture, () =>
    NextAuth(authOptions())(
      new NextRequest(new URL('/api/auth/session', serverEnv().NEXTAUTH_URL)),
      {
        params: Promise.resolve({ nextauth: ['session'] }),
      },
    ),
  );
  return {
    accessToken: capture.accessToken,
    idToken: capture.idToken,
    sessionCookies: capture.refreshed ? response.headers.getSetCookie() : [],
    refreshFailed: capture.refreshFailed === true,
  };
}
