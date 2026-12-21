import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  canManageRole,
  createTokenVerifier,
  extractBearerToken,
  hasOrgPermission,
  InvalidTokenError,
  type TokenVerifier,
} from './index.js';

const issuer = 'http://idp.test/realms/kbuddy';
const audience = 'kbuddy-api';

let verifier: TokenVerifier;
let sign: (
  claims: Record<string, unknown>,
  overrides?: { iss?: string; exp?: string },
) => Promise<string>;

beforeAll(async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'test', alg: 'RS256' };
  verifier = createTokenVerifier({
    issuer,
    audience,
    keyResolver: createLocalJWKSet({ keys: [jwk] }),
  });
  sign = (claims, overrides = {}) =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: 'RS256', kid: 'test' })
      .setIssuer(overrides.iss ?? issuer)
      .setIssuedAt()
      .setExpirationTime(overrides.exp ?? '5m')
      .sign(privateKey);
});

describe('createTokenVerifier', () => {
  it('maps a valid token to an AuthUser', async () => {
    const token = await sign({
      sub: 'user-1',
      aud: ['account', audience],
      email: 'ada@example.com',
      email_verified: true,
      name: 'Ada Lovelace',
      sid: 'session-1',
      realm_access: { roles: ['offline_access'] },
    });
    await expect(verifier.verify(token)).resolves.toEqual({
      id: 'user-1',
      email: 'ada@example.com',
      emailVerified: true,
      name: 'Ada Lovelace',
      sessionId: 'session-1',
      realmRoles: ['offline_access'],
    });
  });

  it.each([
    ['wrong audience', { sub: 'u', aud: 'another-api' }, {}],
    ['wrong issuer', { sub: 'u', aud: audience }, { iss: 'http://evil.test/realms/kbuddy' }],
    ['expired', { sub: 'u', aud: audience }, { exp: '-1m' }],
    ['missing subject', { aud: audience }, {}],
  ])('rejects a token with %s', async (_name, claims, overrides) => {
    await expect(verifier.verify(await sign(claims, overrides))).rejects.toBeInstanceOf(
      InvalidTokenError,
    );
  });

  it('rejects garbage', async () => {
    await expect(verifier.verify('not-a-jwt')).rejects.toBeInstanceOf(InvalidTokenError);
  });
});

describe('extractBearerToken', () => {
  it('parses only well-formed bearer headers', () => {
    expect(extractBearerToken('Bearer abc.def')).toBe('abc.def');
    expect(extractBearerToken('bearer abc')).toBe('abc');
    expect(extractBearerToken('Basic abc')).toBeUndefined();
    expect(extractBearerToken(undefined)).toBeUndefined();
  });
});

describe('organization permissions', () => {
  it('grants by role', () => {
    expect(hasOrgPermission('member', 'organization:read')).toBe(true);
    expect(hasOrgPermission('member', 'invitation:manage')).toBe(false);
    expect(hasOrgPermission('admin', 'invitation:manage')).toBe(true);
    expect(hasOrgPermission('admin', 'organization:delete')).toBe(false);
    expect(hasOrgPermission('owner', 'organization:delete')).toBe(true);
  });

  it('only lets a role manage roles beneath it, except owners', () => {
    expect(canManageRole('admin', 'member')).toBe(true);
    expect(canManageRole('admin', 'admin')).toBe(false);
    expect(canManageRole('admin', 'owner')).toBe(false);
    expect(canManageRole('owner', 'owner')).toBe(true);
    expect(canManageRole('member', 'member')).toBe(false);
  });
});
