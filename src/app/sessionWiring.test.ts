import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApiClient } from '../platform/api/createApiClient';
import { createLocalGateway } from '../platform/auth/localGateway';
import { createTabSession } from '../platform/auth/tabSession';
import { fakeJwt } from '../test/jwt';
import { memoryStorage } from '../test/memoryStorage';

interface Paths {
  '/admin/tenants': { get: { responses: { 200: { content: { 'application/json': unknown } } } } };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

// @spec AUTH-STATE-005
describe('the tab session as the API client’s credentials', () => {
  it('refuses requests before sign-in and sends the access token after', async () => {
    const fetched: Request[] = [];
    vi.stubGlobal('fetch', (request: Request) => {
      fetched.push(request);
      return Promise.resolve(Response.json({ items: [] }));
    });
    const storage = memoryStorage();
    const token = fakeJwt({ sub: 'dev-admin' });
    const gateway = createLocalGateway({
      identities: [{ label: 'Administrator', pool: 'admin', token }],
      storage,
    });
    const session = createTabSession({
      gateway,
      storage,
      currentPath: () => '/',
      navigate: () => undefined,
      clearDrafts: () => undefined,
    });
    const api = createApiClient<Paths>({
      origin: 'http://localhost',
      credentials: session.credentials,
    });

    await session.start();
    await expect(api.call(api.client.GET('/admin/tenants'))).rejects.toMatchObject({
      kind: 'refused',
      details: { reason: 'no-session' },
    });
    expect(fetched).toEqual([]);

    session.signedIn(await gateway.signInAs('Administrator'));
    await api.call(api.client.GET('/admin/tenants'));
    expect(fetched[0]?.headers.get('authorization')).toBe(`Bearer ${token}`);
    session.close();
  });
});
