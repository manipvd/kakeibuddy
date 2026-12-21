import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';

export interface AuthUser {
  /** Stable subject identifier issued by the identity provider. Used as the user ID platform-wide. */
  id: string;
  email: string;
  emailVerified: boolean;
  name: string;
  sessionId?: string;
  realmRoles: string[];
}

export interface TokenVerifierOptions {
  issuer: string;
  audience: string;
  /** Defaults to the Keycloak certs endpoint derived from the issuer. */
  jwksUri?: string;
  /** Overrides remote JWKS resolution; intended for tests. */
  keyResolver?: JWTVerifyGetKey;
}

export interface TokenVerifier {
  verify(token: string): Promise<AuthUser>;
}

export class InvalidTokenError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'InvalidTokenError';
  }
}

export function createTokenVerifier(options: TokenVerifierOptions): TokenVerifier {
  const issuer = options.issuer.replace(/\/+$/, '');
  const keys =
    options.keyResolver ??
    createRemoteJWKSet(new URL(options.jwksUri ?? `${issuer}/protocol/openid-connect/certs`));

  return {
    async verify(token) {
      let payload;
      try {
        ({ payload } = await jwtVerify(token, keys, {
          issuer,
          audience: options.audience,
          algorithms: ['RS256', 'ES256', 'PS256'],
        }));
      } catch (cause) {
        throw new InvalidTokenError('Access token is invalid or expired', { cause });
      }
      if (!payload.sub) throw new InvalidTokenError('Access token has no subject');

      const email = typeof payload.email === 'string' ? payload.email : '';
      const realmAccess = payload.realm_access as { roles?: unknown } | undefined;
      return {
        id: payload.sub,
        email,
        emailVerified: payload.email_verified === true,
        name:
          (typeof payload.name === 'string' && payload.name) ||
          (typeof payload.preferred_username === 'string' && payload.preferred_username) ||
          email,
        sessionId: typeof payload.sid === 'string' ? payload.sid : undefined,
        realmRoles: Array.isArray(realmAccess?.roles)
          ? realmAccess.roles.filter((r): r is string => typeof r === 'string')
          : [],
      };
    },
  };
}

export function extractBearerToken(header: string | undefined): string | undefined {
  const match = header?.match(/^Bearer\s+(\S+)$/i);
  return match?.[1];
}
