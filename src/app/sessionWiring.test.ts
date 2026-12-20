import { QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { createApiClient } from '../platform/api/createApiClient';
import { createLocalGateway } from '../platform/auth/localGateway';
import { createTabSession } from '../platform/auth/tabSession';
import { fakeJwt } from '../test/jwt';
import { memoryStorage } from '../test/memoryStorage';
import type { RouterTarget } from './routerNavigation';
import { wireSession } from './sessionWiring';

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

const ORIGIN = 'http://localhost';
const DEMO = 'dddddddddddddddddddddddd';
const TENANT = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const editorToken = fakeJwt({
  sub: 'dev-editor',
  'cognito:groups': ['opex-editor', `tenant-${TENANT}`],
});

interface WiredPaths {
  '/tenants/{tenantId}/code-quality/overview': {
    get: {
      parameters: { path: { tenantId: string } };
      responses: { 200: { content: { 'application/json': unknown } } };
    };
  };
}

/** The wiring over a LOCAL gateway, with `fetch` answering from `respond`. */
function wired(path: string, respond: (request: Request) => Response) {
  const fetched: Request[] = [];
  vi.stubGlobal('fetch', (request: Request) => {
    fetched.push(request);
    return Promise.resolve(respond(request));
  });
  const storage = memoryStorage();
  const queryClient = new QueryClient();
  const gateway = createLocalGateway({
    identities: [{ label: 'Editor', pool: 'main', token: editorToken }],
    storage,
  });
  const navigate = vi.fn<(target: RouterTarget) => void>();
  const current = { path };
  const { session, api } = wireSession<WiredPaths>({
    gateway,
    storage,
    queryClient,
    origin: ORIGIN,
    currentPath: () => current.path,
    navigate,
    demoReadRoutes: ['/tenants/{tenantId}/code-quality/overview'],
  });
  onTestFinished(() => {
    session.close();
  });
  const readOverview = (tenantId: string) =>
    api.call(
      api.client.GET('/tenants/{tenantId}/code-quality/overview', {
        params: { path: { tenantId } },
      }),
    );
  return { fetched, storage, queryClient, gateway, navigate, session, api, readOverview };
}

function demoListing(request: Request): Response | undefined {
  return request.url.endsWith('/v1/demo-tenants')
    ? Response.json({ items: [{ tenantId: DEMO, name: 'Demo Shop' }] })
    : undefined;
}

// @spec AUTH-END-004
describe('a demo read the API rejects', () => {
  it('reloads the demo-tenant list and sends the visitor to /demo with a notice', async () => {
    const { fetched, navigate, session, api, readOverview } = wired(
      `/demo/${DEMO}/code-quality`,
      (request) => demoListing(request) ?? new Response(null, { status: 401 }),
    );
    await session.start();
    await api.demoTenants();

    await expect(readOverview(DEMO)).rejects.toMatchObject({ kind: 'unauthorized' });

    expect(navigate).toHaveBeenCalledWith({
      to: '/demo',
      state: { notice: 'That demo is no longer available' },
    });
    fetched.length = 0;
    await api.demoTenants();
    expect(fetched.map((request) => new URL(request.url).pathname)).toEqual(['/v1/demo-tenants']);
    expect(session.credentials.mode()).toBe('demo');
  });
});

// @spec AUTH-END-003, AUTH-LOCAL-003
describe('a session the API rejects', () => {
  it('clears the query cache and the tokens, keeps drafts, and returns to sign-in', async () => {
    const { storage, queryClient, navigate, session, gateway, readOverview } = wired(
      `/t/${TENANT}/code-quality?range=last-7-days`,
      () => new Response(null, { status: 401 }),
    );
    await session.start();
    session.signedIn(await gateway.signInAs('Editor'));
    storage.setItem('opex:draft:settings', '{"repos":[]}');
    queryClient.setQueryData(['tenants', 'list'], ['cached']);

    await expect(readOverview(TENANT)).rejects.toMatchObject({ kind: 'unauthorized' });

    expect(navigate).toHaveBeenCalledWith({
      to: `/sign-in?${new URLSearchParams({ returnTo: `/t/${TENANT}/code-quality?range=last-7-days` }).toString()}`,
      state: {
        notice:
          'This development token is no longer accepted: it expired, or the local stack restarted with new keys. Sign in again; if that fails, restart the local stack with `local/start.sh up`.',
      },
    });
    expect(queryClient.getQueryData(['tenants', 'list'])).toBeUndefined();
    expect(storage.getItem('opex:draft:settings')).toBe('{"repos":[]}');
    expect(session.viewer()).toBeNull();
  });
});

// @spec AUTH-END-005
describe('a 403 from the API', () => {
  it('keeps the session', async () => {
    const { navigate, session, gateway, readOverview } = wired(`/t/${TENANT}/code-quality`, () =>
      Response.json({ detail: 'Not permitted' }, { status: 403 }),
    );
    await session.start();
    const user = await gateway.signInAs('Editor');
    session.signedIn(user);

    await expect(readOverview(TENANT)).rejects.toMatchObject({ kind: 'forbidden' });

    expect(session.viewer()).toEqual(user);
    expect(navigate).not.toHaveBeenCalled();
  });
});

// @spec AUTH-END-001
describe('signing out', () => {
  it('deletes the tab’s drafts and nothing else, clears the cache, and goes to the landing page', async () => {
    const { storage, queryClient, navigate, session, gateway } = wired(
      `/t/${TENANT}/code-quality`,
      () => Response.json({}),
    );
    await session.start();
    session.signedIn(await gateway.signInAs('Editor'));
    storage.setItem('opex:draft:settings', '{}');
    storage.setItem('opex:draft:ticket', '{}');
    storage.setItem('unrelated', 'kept');
    queryClient.setQueryData(['tenants', 'list'], ['cached']);

    await session.signOut();

    expect(storage.getItem('opex:draft:settings')).toBeNull();
    expect(storage.getItem('opex:draft:ticket')).toBeNull();
    expect(storage.getItem('unrelated')).toBe('kept');
    expect(queryClient.getQueryData(['tenants', 'list'])).toBeUndefined();
    expect(navigate).toHaveBeenCalledWith({ to: '/', state: null });
  });
});

// @spec AUTH-END-002
describe('another tab signing out', () => {
  it('deletes this tab’s drafts and sends a signed-in tab to the landing page', async () => {
    const { storage, navigate, session, gateway } = wired(`/t/${TENANT}/code-quality`, () =>
      Response.json({}),
    );
    await session.start();
    session.signedIn(await gateway.signInAs('Editor'));
    storage.setItem('opex:draft:settings', '{}');

    const otherTab = new BroadcastChannel('opex-session');
    otherTab.postMessage({ type: 'signed-out' });
    otherTab.close();

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith({ to: '/', state: null });
    });
    expect(storage.getItem('opex:draft:settings')).toBeNull();
    expect(session.viewer()).toBeNull();
  });
});
