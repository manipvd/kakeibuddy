import { describe, expect, it, vi } from 'vitest';
import { isAllowedOrigin, isFresh, RefreshTokenDead, refreshTokens, type TokenSet } from './tokens';

const client = {
  issuer: 'http://idp.test/realms/kbuddy/',
  clientId: 'portal',
  clientSecret: 'secret',
};
const current: TokenSet = {
  accessToken: 'old-access',
  refreshToken: 'old-refresh',
  idToken: 'old-id',
  expiresAt: 1_000,
};

describe('isFresh', () => {
  it('treats tokens inside the expiry margin as stale', () => {
    expect(isFresh({ expiresAt: 100_000 }, 60_000)).toBe(true);
    expect(isFresh({ expiresAt: 100_000 }, 75_000)).toBe(false);
    expect(isFresh({ expiresAt: 100_000 }, 200_000)).toBe(false);
  });
});

describe('refreshTokens', () => {
  it('posts the refresh grant and returns the rotated token set', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        access_token: 'new-access',
        refresh_token: 'new-refresh',
        expires_in: 300,
      }),
    );
    const result = await refreshTokens(current, client, fetchMock, 10_000);

    expect(result).toEqual({
      accessToken: 'new-access',
      refreshToken: 'new-refresh',
      idToken: 'old-id',
      expiresAt: 310_000,
    });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('http://idp.test/realms/kbuddy/protocol/openid-connect/token');
    expect(Object.fromEntries(init!.body as URLSearchParams)).toEqual({
      grant_type: 'refresh_token',
      refresh_token: 'old-refresh',
      client_id: 'portal',
      client_secret: 'secret',
    });
  });

  it('keeps the old refresh token when the provider does not rotate it', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ access_token: 'new-access', expires_in: 300 }));
    expect((await refreshTokens(current, client, fetchMock)).refreshToken).toBe('old-refresh');
  });

  it('throws when the provider rejects the refresh token', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ error: 'invalid_grant' }, { status: 400 }));
    await expect(refreshTokens(current, client, fetchMock)).rejects.toThrow('status 400');
  });

  it('throws without calling the provider when there is no refresh token', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    await expect(
      refreshTokens({ ...current, refreshToken: undefined }, client, fetchMock),
    ).rejects.toThrow('No refresh token');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shares one upstream call between concurrent refreshes of the same token', async () => {
    let resolveUpstream!: (response: Response) => void;
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveUpstream = resolve;
        }),
    );
    const first = refreshTokens(current, client, fetchMock, 10_000);
    const second = refreshTokens(current, client, fetchMock, 10_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    resolveUpstream(Response.json({ access_token: 'shared-access', expires_in: 300 }));
    const [a, b] = await Promise.all([first, second]);
    expect(a.accessToken).toBe('shared-access');
    expect(b.accessToken).toBe('shared-access');
  });

  it('distinguishes definitive rejection from transient failure', async () => {
    const dead = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ error: 'invalid_grant' }, { status: 400 }));
    await expect(refreshTokens(current, client, dead)).rejects.toBeInstanceOf(RefreshTokenDead);

    const transient = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ error: 'temporarily unavailable' }, { status: 503 }));
    const error = await refreshTokens(current, client, transient).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(RefreshTokenDead);
  });
});

describe('isAllowedOrigin', () => {
  const own = 'http://localhost:3000';
  it('allows reads from anywhere and writes only from the portal itself', () => {
    expect(isAllowedOrigin('GET', null, own)).toBe(true);
    expect(isAllowedOrigin('POST', own, own)).toBe(true);
    expect(isAllowedOrigin('POST', 'http://evil.test', own)).toBe(false);
    expect(isAllowedOrigin('DELETE', null, own)).toBe(false);
    expect(isAllowedOrigin('PATCH', 'http://localhost:3000.evil.test', own)).toBe(false);
  });
});
