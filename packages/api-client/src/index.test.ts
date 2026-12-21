import { describe, expect, it, vi } from 'vitest';
import { ApiError, createApiClient } from './index.js';

function clientWith(response: Response) {
  const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () => response.clone());
  const client = createApiClient({
    baseUrl: 'http://gateway.test/api/',
    getAccessToken: () => 'token-123',
    fetch: fetchMock,
  });
  return { client, fetchMock };
}

describe('createApiClient', () => {
  it('sends the bearer token, JSON body and query string', async () => {
    const { client, fetchMock } = clientWith(Response.json({ id: 'org-1' }, { status: 201 }));
    await client.organizations.create({ name: 'Home' } as never);
    await client.organizations.list({ page: 2 });

    const [createUrl, createInit] = fetchMock.mock.calls[0]!;
    expect(createUrl).toBe('http://gateway.test/api/v1/organizations');
    expect(createInit).toMatchObject({ method: 'POST', body: '{"name":"Home"}' });
    expect(createInit!.headers).toMatchObject({
      authorization: 'Bearer token-123',
      'content-type': 'application/json',
    });
    expect(fetchMock.mock.calls[1]![0]).toBe('http://gateway.test/api/v1/organizations?page=2');
  });

  it('escapes path parameters', async () => {
    const { client, fetchMock } = clientWith(Response.json([]));
    await client.organizations.workspaces.list('a/b');
    expect(fetchMock.mock.calls[0]![0]).toBe(
      'http://gateway.test/api/v1/organizations/a%2Fb/workspaces',
    );
  });

  it('returns undefined for 204 responses', async () => {
    const { client } = clientWith(new Response(null, { status: 204 }));
    await expect(client.sessions.revoke('s1')).resolves.toBeUndefined();
  });

  it('throws ApiError carrying the standard error body', async () => {
    const { client } = clientWith(
      Response.json(
        { error: { code: 'ORGANIZATION_SLUG_TAKEN', message: 'Taken', correlationId: 'c-1' } },
        { status: 409 },
      ),
    );
    const error = await client.organizations.create({ name: 'Home' } as never).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 409,
      code: 'ORGANIZATION_SLUG_TAKEN',
      message: 'Taken',
      correlationId: 'c-1',
    });
  });

  it('still throws ApiError when the error body is not JSON', async () => {
    const { client } = clientWith(new Response('<html>Bad gateway</html>', { status: 502 }));
    await expect(client.users.me()).rejects.toMatchObject({
      status: 502,
      code: 'UNKNOWN_ERROR',
    });
  });
});
