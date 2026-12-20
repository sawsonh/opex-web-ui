import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { delay, http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { createApiClient, type ApiClient } from './createApiClient';
import type { SessionMode, TenantScope } from '../../shared/domain/session';
import type { SessionCredentials } from './sessionCredentials';
import type { paths } from './testing/fixturePaths';

const ORIGIN = 'http://localhost';
const API = `${ORIGIN}/v1`;
const TENANT_A = '6b0480d6e2f81b78584bc4d6';
const TENANT_B = '6b0480d6e2f81b78584bc4d7';
const DEMO_TENANT = '6b0480d6e2f81b78584bc4d8';
const DEMO_ROUTES = ['/tenants/{tenantId}/code-quality/overview'];

const sent: Request[] = [];
const server = setupServer(
  http.get(`${API}/tenants/:tenantId/code-quality/overview`, () => HttpResponse.json({ value: 1 })),
  http.get(`${API}/tenants/:tenantId/code-quality/overview/export`, () =>
    HttpResponse.json({ value: 2 }),
  ),
  http.get(`${API}/tenants/:tenantId/settings/github`, () => HttpResponse.json({ value: 3 })),
  http.put(`${API}/tenants/:tenantId/settings/github`, async ({ request }) =>
    HttpResponse.json(await request.json()),
  ),
  http.post(`${API}/access-requests`, () => HttpResponse.json({ accepted: true }, { status: 202 })),
  http.get(`${API}/demo-tenants`, () =>
    HttpResponse.json({ items: [{ tenantId: DEMO_TENANT, name: 'Acme demo' }] }),
  ),
  http.get(`${API}/admin/tenants`, () => HttpResponse.json({ items: [] })),
);
server.events.on('request:start', ({ request }) => {
  sent.push(request.clone());
});

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
afterEach(() => {
  server.resetHandlers();
  sent.length = 0;
});
afterAll(() => {
  server.close();
});

interface FakeCredentials extends SessionCredentials {
  readonly accessToken: ReturnType<typeof vi.fn<SessionCredentials['accessToken']>>;
  readonly sessionRejected: ReturnType<typeof vi.fn<() => void>>;
  readonly demoRejected: ReturnType<typeof vi.fn<() => void>>;
}

function credentials(mode: SessionMode, scope: TenantScope = { kind: 'all' }): FakeCredentials {
  return {
    mode: () => mode,
    accessToken: vi.fn<SessionCredentials['accessToken']>((options) =>
      Promise.resolve(options?.forceRefresh === true ? 'fresh-token' : 'stale-token'),
    ),
    tenantScope: () => scope,
    sessionRejected: vi.fn<() => void>(),
    demoRejected: vi.fn<() => void>(),
  };
}

function client(
  creds: SessionCredentials,
  timeoutMs?: number,
  correlationId?: () => string,
): ApiClient<paths> {
  return createApiClient<paths>({
    origin: ORIGIN,
    credentials: creds,
    demoReadRoutes: DEMO_ROUTES,
    ...(timeoutMs === undefined ? {} : { timeoutMs }),
    ...(correlationId === undefined ? {} : { correlationId }),
  });
}

/** Correlation ids `id-1`, `id-2`, … in the order sends ask for them. */
function sequentialIds(): () => string {
  let next = 0;
  return () => {
    next += 1;
    return `id-${String(next)}`;
  };
}

function correlationHeaders(): (string | null)[] {
  return sent.map((request) => request.headers.get('x-correlation-id'));
}

function readOverview(api: ApiClient<paths>, tenantId: string, signal?: AbortSignal) {
  return api.call(
    api.client.GET('/tenants/{tenantId}/code-quality/overview', {
      params: { path: { tenantId } },
      ...(signal === undefined ? {} : { signal }),
    }),
  );
}

function readExport(api: ApiClient<paths>, tenantId: string) {
  return api.call(
    api.client.GET('/tenants/{tenantId}/code-quality/overview/export', {
      params: { path: { tenantId } },
    }),
  );
}

function saveGithub(api: ApiClient<paths>, tenantId: string, items: string[]) {
  return api.call(
    api.client.PUT('/tenants/{tenantId}/settings/github', {
      params: { path: { tenantId } },
      body: { items },
    }),
  );
}

function submitAccessRequest(api: ApiClient<paths>) {
  return api.call(api.client.POST('/access-requests', { body: { email: 'a@example.com' } }));
}

function authorizationHeaders(): (string | null)[] {
  return sent.map((request) => request.headers.get('authorization'));
}

// @spec API-TRANS-001
describe('transport', () => {
  it('sends requests to /v1 on the given origin', async () => {
    await readOverview(client(credentials('signedIn')), TENANT_A);
    expect(sent[0]?.url).toBe(`${API}/tenants/${TENANT_A}/code-quality/overview`);
  });
});

// @spec API-TRANS-002
describe('timeout', () => {
  it('rejects as network with timedOut when the response takes too long', async () => {
    server.use(
      http.get(`${API}/tenants/:tenantId/code-quality/overview`, async () => {
        await delay(500);
        return HttpResponse.json({ value: 1 });
      }),
    );
    await expect(readOverview(client(credentials('signedIn'), 50), TENANT_A)).rejects.toMatchObject(
      { kind: 'network', details: { timedOut: true } },
    );
  });

  it('defaults to a 30-second timeout', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    try {
      server.use(
        http.get(`${API}/tenants/:tenantId/code-quality/overview`, async () => {
          await delay('infinite');
          return HttpResponse.json({ value: 1 });
        }),
      );
      const pending = readOverview(client(credentials('signedIn')), TENANT_A);
      const outcome = expect(pending).rejects.toMatchObject({ kind: 'network' });
      await vi.advanceTimersByTimeAsync(30_000);
      await outcome;
    } finally {
      vi.useRealTimers();
    }
  });
});

// @spec API-TRANS-003
describe('caller abort', () => {
  it('rejects as aborted when the caller aborts', async () => {
    server.use(
      http.get(`${API}/tenants/:tenantId/code-quality/overview`, async () => {
        await delay(500);
        return HttpResponse.json({ value: 1 });
      }),
    );
    const controller = new AbortController();
    const pending = readOverview(client(credentials('signedIn')), TENANT_A, controller.signal);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ kind: 'aborted' });
  });
});

// @spec API-AUTHZ-001
describe('signed-in credentials', () => {
  it('sends the access token as a Bearer token', async () => {
    await readOverview(client(credentials('signedIn')), TENANT_A);
    expect(authorizationHeaders()).toEqual(['Bearer stale-token']);
  });
});

// @spec API-AUTHZ-002
describe('public requests', () => {
  it.each<SessionMode>(['none', 'demo', 'signedIn'])(
    'sends the access-request submission without Authorization in %s',
    async (mode) => {
      await submitAccessRequest(client(credentials(mode)));
      expect(authorizationHeaders()).toEqual([null]);
    },
  );

  it.each<SessionMode>(['none', 'demo', 'signedIn'])(
    'fetches the demo-tenant list without Authorization in %s',
    async (mode) => {
      await client(credentials(mode)).demoTenants();
      expect(authorizationHeaders()).toEqual([null]);
    },
  );
});

// @spec API-AUTHZ-003
describe('demo credentials', () => {
  it('sends demo reads without Authorization', async () => {
    const creds = credentials('demo');
    await readOverview(client(creds), DEMO_TENANT);
    expect(authorizationHeaders().every((header) => header === null)).toBe(true);
    expect(creds.accessToken).not.toHaveBeenCalled();
  });
});

// @spec API-AUTHZ-004
describe('token hygiene', () => {
  it('keeps tokens out of errors and logs', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    server.use(
      http.get(`${API}/tenants/:tenantId/code-quality/overview`, () =>
        HttpResponse.json({ detail: 'nope' }, { status: 403 }),
      ),
    );
    const failure: unknown = await readOverview(client(credentials('signedIn')), TENANT_A).catch(
      (caught: unknown) => caught,
    );
    const serialized = `${String(failure)} ${JSON.stringify(failure)} ${(failure as Error).stack ?? ''}`;
    expect(serialized).not.toContain('stale-token');
    const logged = [...log.mock.calls, ...warn.mock.calls, ...error.mock.calls].flat().map(String);
    expect(logged.join(' ')).not.toContain('stale-token');
    log.mockRestore();
    warn.mockRestore();
    error.mockRestore();
  });
});

// @spec API-GUARD-001
describe('malformed tenant ids', () => {
  it.each<SessionMode>(['none', 'demo', 'signedIn'])(
    'refuses a malformed tenant id in %s without sending it',
    async (mode) => {
      await expect(readOverview(client(credentials(mode)), 'acme')).rejects.toMatchObject({
        kind: 'refused',
        details: { reason: 'tenant' },
      });
      expect(sent.filter((request) => request.url.includes('/tenants/'))).toHaveLength(0);
    },
  );
});

// @spec API-GUARD-002
describe('no session', () => {
  it('refuses tenant reads without sending them', async () => {
    await expect(readOverview(client(credentials('none')), TENANT_A)).rejects.toMatchObject({
      kind: 'refused',
      details: { reason: 'no-session' },
    });
    expect(sent).toHaveLength(0);
  });

  it('allows the access-request submission and the demo-tenant list', async () => {
    const api = client(credentials('none'));
    await expect(submitAccessRequest(api)).resolves.toEqual({ accepted: true });
    await expect(api.demoTenants()).resolves.toHaveLength(1);
  });
});

// @spec API-GUARD-003
describe('demo guard', () => {
  it('allows a listed demo read route for a demo tenant', async () => {
    await expect(readOverview(client(credentials('demo')), DEMO_TENANT)).resolves.toEqual({
      value: 1,
    });
  });

  it('refuses a demo read route for a tenant that is not a demo tenant', async () => {
    await expect(readOverview(client(credentials('demo')), TENANT_A)).rejects.toMatchObject({
      kind: 'refused',
      details: { reason: 'demo' },
    });
    expect(sent.filter((request) => request.url.includes('/tenants/'))).toHaveLength(0);
  });

  it('refuses writes for a demo tenant', async () => {
    await expect(saveGithub(client(credentials('demo')), DEMO_TENANT, [])).rejects.toMatchObject({
      kind: 'refused',
      details: { reason: 'demo' },
    });
  });

  it('refuses reads that are not demo read routes', async () => {
    const api = client(credentials('demo'));
    const settings = api.call(
      api.client.GET('/tenants/{tenantId}/settings/github', {
        params: { path: { tenantId: DEMO_TENANT } },
      }),
    );
    await expect(settings).rejects.toMatchObject({ kind: 'refused', details: { reason: 'demo' } });
    await expect(api.call(api.client.GET('/admin/tenants'))).rejects.toMatchObject({
      kind: 'refused',
      details: { reason: 'demo' },
    });
  });
});

// @spec API-GUARD-004
describe('demo route matching', () => {
  it('matches the OAS path template, so a longer URL under an allowed route is refused', async () => {
    await expect(readExport(client(credentials('demo')), DEMO_TENANT)).rejects.toMatchObject({
      kind: 'refused',
      details: { reason: 'demo' },
    });
  });
});

// @spec API-GUARD-005
describe('signed-in editor tenant containment', () => {
  const editor = () => credentials('signedIn', { kind: 'listed', tenants: [TENANT_A] });

  it('allows the editor’s listed tenants', async () => {
    await expect(readOverview(client(editor()), TENANT_A)).resolves.toEqual({ value: 1 });
  });

  it('refuses other tenants without sending the request', async () => {
    await expect(readOverview(client(editor()), TENANT_B)).rejects.toMatchObject({
      kind: 'refused',
      details: { reason: 'tenant' },
    });
    expect(sent).toHaveLength(0);
  });

  it('allows requests whose path names no tenant', async () => {
    const api = client(editor());
    await expect(api.call(api.client.GET('/admin/tenants'))).resolves.toEqual({ items: [] });
  });
});

// @spec API-GUARD-006
describe('administrator tenant scope', () => {
  it('allows any well-formed tenant', async () => {
    const api = client(credentials('signedIn', { kind: 'all' }));
    await expect(readOverview(api, TENANT_B)).resolves.toEqual({ value: 1 });
  });
});

// @spec API-DEMO-001
describe('demo-tenant list', () => {
  it('fetches the list once and returns items in the API’s order', async () => {
    server.use(
      http.get(`${API}/demo-tenants`, () =>
        HttpResponse.json({
          items: [
            { tenantId: TENANT_B, name: 'Zeta' },
            { tenantId: TENANT_A, name: 'Alpha' },
          ],
        }),
      ),
    );
    const api = client(credentials('none'));
    const first = await api.demoTenants();
    const second = await api.demoTenants();
    expect(first.map((tenant) => tenant.name)).toEqual(['Zeta', 'Alpha']);
    expect(second).toEqual(first);
    expect(sent).toHaveLength(1);
  });

  it('reports a failed load as an ApiError and does not cache the failure', async () => {
    server.use(
      http.get(`${API}/demo-tenants`, () => new HttpResponse('unavailable', { status: 503 }), {
        once: true,
      }),
    );
    const api = client(credentials('none'));
    await expect(api.demoTenants()).rejects.toMatchObject({ kind: 'server' });
    await expect(api.demoTenants()).resolves.toHaveLength(1);
  });

  it('reports a network failure while loading as network', async () => {
    server.use(http.get(`${API}/demo-tenants`, () => HttpResponse.error()));
    await expect(client(credentials('none')).demoTenants()).rejects.toMatchObject({
      kind: 'network',
    });
  });
});

// @spec API-DEMO-002
describe('malformed demo tenants', () => {
  it('drops items whose tenant id is malformed', async () => {
    server.use(
      http.get(`${API}/demo-tenants`, () =>
        HttpResponse.json({
          items: [
            { tenantId: 'demo-acme', name: 'Bad' },
            { tenantId: DEMO_TENANT, name: 'Good' },
          ],
        }),
      ),
    );
    await expect(client(credentials('none')).demoTenants()).resolves.toEqual([
      { tenantId: DEMO_TENANT, name: 'Good' },
    ]);
  });
});

// @spec API-DEMO-003
describe('demo guard before the list has loaded', () => {
  it('loads the demo-tenant list first, then sends the read', async () => {
    await readOverview(client(credentials('demo')), DEMO_TENANT);
    expect(sent.map((request) => new URL(request.url).pathname)).toEqual([
      '/v1/demo-tenants',
      `/v1/tenants/${DEMO_TENANT}/code-quality/overview`,
    ]);
  });
});

// @spec API-DEMO-004
describe('invalidating the demo-tenant list', () => {
  it('fetches the list again after invalidation', async () => {
    const api = client(credentials('none'));
    await api.demoTenants();
    api.invalidateDemoTenants();
    await api.demoTenants();
    expect(sent).toHaveLength(2);
  });
});

// @spec API-401-001
describe('signed-in 401 recovery', () => {
  it('refreshes the token once and resends the request, body included', async () => {
    server.use(
      http.put(`${API}/tenants/:tenantId/settings/github`, async ({ request }) => {
        if (request.headers.get('authorization') !== 'Bearer fresh-token') {
          return new HttpResponse(null, { status: 401 });
        }
        return HttpResponse.json(await request.json());
      }),
    );
    const creds = credentials('signedIn');
    await expect(saveGithub(client(creds), TENANT_A, ['acme/api'])).resolves.toEqual({
      items: ['acme/api'],
    });
    expect(creds.accessToken).toHaveBeenCalledWith({ forceRefresh: true });
    expect(authorizationHeaders()).toEqual(['Bearer stale-token', 'Bearer fresh-token']);
    expect(creds.sessionRejected).not.toHaveBeenCalled();
  });
});

// @spec API-401-001
describe('401 recovery after the signed-in user changes', () => {
  it('never resends a request with a token refreshed for the previous user', async () => {
    const accepted = new Set(['first-user-fresh', 'second-user-fresh']);
    server.use(
      http.get(`${API}/tenants/:tenantId/code-quality/overview`, ({ request }) =>
        accepted.has(request.headers.get('authorization')?.replace('Bearer ', '') ?? '')
          ? HttpResponse.json({ value: 1 })
          : HttpResponse.json(null, { status: 401 }),
      ),
    );
    let user = 'first-user';
    const creds = credentials('signedIn');
    creds.accessToken.mockImplementation((options) =>
      Promise.resolve(`${user}-${options?.forceRefresh === true ? 'fresh' : 'stale'}`),
    );
    const api = client(creds);
    await readOverview(api, TENANT_A);

    user = 'second-user';
    sent.length = 0;
    await readOverview(api, TENANT_A);
    expect(authorizationHeaders()).toEqual([
      'Bearer second-user-stale',
      'Bearer second-user-fresh',
    ]);
  });
});

// @spec API-401-002
describe('concurrent 401s', () => {
  it('shares one forced refresh', async () => {
    server.use(
      http.get(`${API}/tenants/:tenantId/code-quality/overview`, ({ request }) =>
        request.headers.get('authorization') === 'Bearer fresh-token'
          ? HttpResponse.json({ value: 1 })
          : new HttpResponse(null, { status: 401 }),
      ),
    );
    const creds = credentials('signedIn');
    const api = client(creds);
    await Promise.all([readOverview(api, TENANT_A), readOverview(api, TENANT_B)]);
    const forced = creds.accessToken.mock.calls.filter(([options]) => options?.forceRefresh);
    expect(forced).toHaveLength(1);
  });
});

// @spec API-401-003
describe('rejected sessions', () => {
  it('reports the session as rejected when the resent request gets 401 again', async () => {
    server.use(
      http.get(`${API}/tenants/:tenantId/code-quality/overview`, () =>
        HttpResponse.json(null, { status: 401 }),
      ),
    );
    const creds = credentials('signedIn');
    await expect(readOverview(client(creds), TENANT_A)).rejects.toMatchObject({
      kind: 'unauthorized',
    });
    expect(sent).toHaveLength(2);
    expect(creds.sessionRejected).toHaveBeenCalledOnce();
  });
});

// @spec API-401-005
describe('an access token that cannot be obtained', () => {
  function failingCredentials(forcedOnly: boolean, sessionEnds: boolean) {
    const creds = credentials('signedIn');
    let mode: SessionMode = 'signedIn';
    creds.accessToken.mockImplementation((options) => {
      if (forcedOnly && options?.forceRefresh !== true) return Promise.resolve('stale-token');
      if (sessionEnds) mode = 'none';
      return Promise.reject(new Error('refresh failed'));
    });
    return { ...creds, mode: () => mode };
  }

  it.each([
    ['network', 'the session survives', false],
    ['unauthorized', 'the session has ended', true],
  ])('rejects as %s when %s', async (kind, _state, sessionEnds) => {
    const creds = failingCredentials(false, sessionEnds);
    await expect(readOverview(client(creds), TENANT_A)).rejects.toMatchObject({ kind });
    expect(sent).toEqual([]);
    expect(creds.sessionRejected).not.toHaveBeenCalled();
  });

  it.each([
    ['network', 'the session survives', false],
    ['unauthorized', 'the session has ended', true],
  ])('rejects a 401 as %s when the refresh fails and %s', async (kind, _state, sessionEnds) => {
    server.use(
      http.get(`${API}/tenants/:tenantId/code-quality/overview`, () =>
        HttpResponse.json(null, { status: 401 }),
      ),
    );
    const creds = failingCredentials(true, sessionEnds);
    await expect(readOverview(client(creds), TENANT_A)).rejects.toMatchObject({ kind });
    expect(sent).toHaveLength(1);
    expect(creds.sessionRejected).not.toHaveBeenCalled();
  });
});

// @spec API-401-004
describe('demo 401', () => {
  it('invalidates the demo-tenant list, reports the rejection, and does not retry', async () => {
    server.use(
      http.get(`${API}/tenants/:tenantId/code-quality/overview`, () =>
        HttpResponse.json(null, { status: 401 }),
      ),
    );
    const creds = credentials('demo');
    const api = client(creds);
    await expect(readOverview(api, DEMO_TENANT)).rejects.toMatchObject({ kind: 'unauthorized' });
    expect(creds.demoRejected).toHaveBeenCalledOnce();
    expect(sent.filter((request) => request.url.includes('/tenants/'))).toHaveLength(1);

    sent.length = 0;
    await api.demoTenants();
    expect(sent).toHaveLength(1);
  });
});

// @spec API-ERR-001
describe('error mapping', () => {
  it.each([
    [403, 'forbidden'],
    [404, 'notFound'],
    [409, 'conflict'],
    [400, 'validation'],
    [422, 'validation'],
    [429, 'rateLimited'],
    [500, 'server'],
    [503, 'server'],
  ])('maps %i to %s', async (status, kind) => {
    server.use(
      http.get(`${API}/tenants/:tenantId/code-quality/overview`, () =>
        HttpResponse.json({ detail: 'x' }, { status }),
      ),
    );
    await expect(readOverview(client(credentials('signedIn')), TENANT_A)).rejects.toMatchObject({
      kind,
    });
  });

  it('maps a network failure to network', async () => {
    server.use(
      http.get(`${API}/tenants/:tenantId/code-quality/overview`, () => HttpResponse.error()),
    );
    await expect(readOverview(client(credentials('signedIn')), TENANT_A)).rejects.toMatchObject({
      kind: 'network',
      details: { timedOut: false },
    });
  });
});

// @spec API-ERR-002
describe('validation details', () => {
  function rejectWith(body: Record<string, unknown>) {
    server.use(
      http.put(`${API}/tenants/:tenantId/settings/github`, () =>
        HttpResponse.json(body as never, {
          status: 400,
          headers: { 'Content-Type': 'application/problem+json' },
        }),
      ),
    );
    return saveGithub(client(credentials('signedIn')), TENANT_A, ['acme/missing']);
  }

  it('maps each error to its pointer or parameter, in order', async () => {
    await expect(
      rejectWith({
        type: 'urn:opex:problem:validation',
        title: 'The request is invalid.',
        status: 400,
        detail: 'Invalid items',
        errors: [
          { pointer: '/items/0', code: 'NOT_ALLOWED', detail: 'Repository not found.' },
          { pointer: '/items/0', code: 'TOO_LONG', detail: 'Too long.' },
          { parameter: 'tenantId', code: 'INVALID_FORMAT', detail: 'Not a tenant id.' },
          { pointer: '/items/1', parameter: 'ignored', code: 'REQUIRED', detail: 'Required.' },
        ],
      }),
    ).rejects.toMatchObject({
      kind: 'validation',
      details: {
        detail: 'Invalid items',
        fieldErrors: {
          '/items/0': ['Repository not found.', 'Too long.'],
          tenantId: ['Not a tenant id.'],
          '/items/1': ['Required.'],
        },
      },
    });
  });

  it('leaves out entries with no detail or no place, and odd shapes', async () => {
    const error: unknown = await rejectWith({
      status: 400,
      errors: [
        { pointer: '/a', code: 'REQUIRED' },
        { code: 'REQUIRED', detail: 'Nowhere.' },
        'not an object',
        { pointer: 7, detail: 'Bad pointer.' },
        { pointer: '/b', code: 'REQUIRED', detail: 'Kept.' },
      ],
    }).catch((caught: unknown) => caught);
    expect(error).toMatchObject({
      kind: 'validation',
      details: { fieldErrors: { '/b': ['Kept.'] } },
    });
  });

  it('carries no field errors when the body has no errors array', async () => {
    const error: unknown = await rejectWith({ status: 400, errors: { name: ['x'] } }).catch(
      (caught: unknown) => caught,
    );
    expect(error).toMatchObject({ kind: 'validation' });
    expect((error as { details: object }).details).not.toHaveProperty('fieldErrors');
  });
});

// @spec API-ERR-003
describe('Retry-After', () => {
  it('includes Retry-After seconds on rateLimited', async () => {
    server.use(
      http.get(`${API}/tenants/:tenantId/code-quality/overview`, () =>
        HttpResponse.json({}, { status: 429, headers: { 'Retry-After': '120' } }),
      ),
    );
    await expect(readOverview(client(credentials('signedIn')), TENANT_A)).rejects.toMatchObject({
      kind: 'rateLimited',
      details: { retryAfterSeconds: 120 },
    });
  });
});

// @spec API-ERR-004
describe('non-JSON error bodies', () => {
  it('maps the error without detail', async () => {
    server.use(
      http.get(
        `${API}/tenants/:tenantId/code-quality/overview`,
        () => new HttpResponse('<html>Bad gateway</html>', { status: 502 }),
      ),
    );
    const failure: unknown = await readOverview(client(credentials('signedIn')), TENANT_A).catch(
      (caught: unknown) => caught,
    );
    expect(failure).toMatchObject({ kind: 'server', details: { status: 502 } });
    expect((failure as { details: { detail?: string } }).details.detail).toBeUndefined();
  });
});

// @spec API-ERR-005
describe('the Problem Details body', () => {
  it('travels with the error, extension members included', async () => {
    const problem = {
      type: 'urn:opex:problem:insights-paused',
      title: 'Insights are paused.',
      status: 409,
      detail: 'Insights are paused until 2027-01-01.',
      resumesOn: '2027-01-01',
    };
    server.use(
      http.get(`${API}/tenants/:tenantId/code-quality/overview`, () =>
        HttpResponse.json(problem, { status: 409 }),
      ),
    );
    await expect(readOverview(client(credentials('signedIn')), TENANT_A)).rejects.toMatchObject({
      kind: 'conflict',
      details: { problem },
    });
  });

  it('is absent when the body is not a JSON object', async () => {
    server.use(
      http.get(`${API}/tenants/:tenantId/code-quality/overview`, () =>
        HttpResponse.json(['not', 'an', 'object'], { status: 409 }),
      ),
    );
    const failure: unknown = await readOverview(client(credentials('signedIn')), TENANT_A).catch(
      (caught: unknown) => caught,
    );
    expect((failure as { details: { problem?: unknown } }).details.problem).toBeUndefined();
  });
});

// @spec API-TRANS-004
describe('correlation ids', () => {
  it('sends a new X-Correlation-Id on every send', async () => {
    const api = client(credentials('signedIn'), undefined, sequentialIds());
    await readOverview(api, TENANT_A);
    await readOverview(api, TENANT_A);
    await submitAccessRequest(api);
    expect(correlationHeaders()).toEqual(['id-1', 'id-2', 'id-3']);
  });

  it('sends a new id with the replay after a 401', async () => {
    server.use(
      http.get(`${API}/tenants/:tenantId/code-quality/overview`, ({ request }) =>
        request.headers.get('authorization') === 'Bearer fresh-token'
          ? HttpResponse.json({ value: 1 })
          : new HttpResponse(null, { status: 401 }),
      ),
    );
    await readOverview(client(credentials('signedIn'), undefined, sequentialIds()), TENANT_A);
    expect(correlationHeaders()).toEqual(['id-1', 'id-2']);
  });

  it('defaults to a random UUID per send', async () => {
    const api = client(credentials('signedIn'));
    await readOverview(api, TENANT_A);
    await readOverview(api, TENANT_A);
    const [first, second] = correlationHeaders();
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    expect(first).toMatch(uuid);
    expect(second).toMatch(uuid);
    expect(first).not.toEqual(second);
  });
});

// @spec API-ERR-006
describe('error references', () => {
  it("carries the response's X-Correlation-Id", async () => {
    server.use(
      http.get(`${API}/tenants/:tenantId/code-quality/overview`, () =>
        HttpResponse.json(
          { detail: 'x' },
          { status: 500, headers: { 'X-Correlation-Id': 'from-the-api' } },
        ),
      ),
    );
    await expect(
      readOverview(client(credentials('signedIn'), undefined, sequentialIds()), TENANT_A),
    ).rejects.toMatchObject({ kind: 'server', details: { reference: 'from-the-api' } });
  });

  it('carries the id it sent when the response has none', async () => {
    server.use(
      http.get(`${API}/tenants/:tenantId/code-quality/overview`, () =>
        HttpResponse.json({ detail: 'x' }, { status: 404 }),
      ),
    );
    await expect(
      readOverview(client(credentials('signedIn'), undefined, sequentialIds()), TENANT_A),
    ).rejects.toMatchObject({ kind: 'notFound', details: { reference: 'id-1' } });
  });

  it('carries the id of the replay that failed after a 401', async () => {
    server.use(
      http.get(`${API}/tenants/:tenantId/code-quality/overview`, ({ request }) =>
        request.headers.get('authorization') === 'Bearer fresh-token'
          ? HttpResponse.json({ detail: 'x' }, { status: 404 })
          : new HttpResponse(null, { status: 401 }),
      ),
    );
    await expect(
      readOverview(client(credentials('signedIn'), undefined, sequentialIds()), TENANT_A),
    ).rejects.toMatchObject({ kind: 'notFound', details: { reference: 'id-2' } });
  });

  it('carries the id it sent for a network failure', async () => {
    server.use(
      http.get(`${API}/tenants/:tenantId/code-quality/overview`, () => HttpResponse.error()),
    );
    await expect(
      readOverview(client(credentials('signedIn'), undefined, sequentialIds()), TENANT_A),
    ).rejects.toMatchObject({ kind: 'network', details: { reference: 'id-1' } });
  });

  it('carries the id it sent for a timeout', async () => {
    server.use(
      http.get(`${API}/tenants/:tenantId/code-quality/overview`, async () => {
        await delay(200);
        return HttpResponse.json({ value: 1 });
      }),
    );
    await expect(
      readOverview(client(credentials('signedIn'), 20, sequentialIds()), TENANT_A),
    ).rejects.toMatchObject({ kind: 'network', details: { timedOut: true, reference: 'id-1' } });
  });

  it('carries no reference for a request it refused without sending', async () => {
    const error: unknown = await readOverview(client(credentials('none')), TENANT_A).catch(
      (e: unknown) => e,
    );
    expect(error).toMatchObject({ kind: 'refused' });
    expect((error as { details: { reference?: string } }).details.reference).toBeUndefined();
  });

  it('carries no reference or request for an aborted request', async () => {
    server.use(
      http.get(`${API}/tenants/:tenantId/code-quality/overview`, async () => {
        await delay(200);
        return HttpResponse.json({ value: 1 });
      }),
    );
    const controller = new AbortController();
    const pending = readOverview(client(credentials('signedIn')), TENANT_A, controller.signal);
    controller.abort();
    const error: unknown = await pending.catch((e: unknown) => e);
    expect(error).toMatchObject({ kind: 'aborted' });
    const { details } = error as { details: { reference?: string; request?: unknown } };
    expect(details.reference).toBeUndefined();
    expect(details.request).toBeUndefined();
  });
});

// @spec API-ERR-007
describe('error requests', () => {
  it('names the method and the path, with the /v1 base path and without the query string', async () => {
    server.use(
      http.get(`${API}/tenants/:tenantId/insights/reports`, () =>
        HttpResponse.json({ detail: 'x' }, { status: 404 }),
      ),
    );
    const api = client(credentials('signedIn'));
    const error: unknown = await api
      .call(
        api.client.GET('/tenants/{tenantId}/insights/reports', {
          params: { path: { tenantId: TENANT_A }, query: { from: '2026-11-01' } },
        }),
      )
      .catch((e: unknown) => e);
    expect(error).toMatchObject({
      kind: 'notFound',
      details: {
        request: { method: 'GET', path: `/v1/tenants/${TENANT_A}/insights/reports`, status: 404 },
      },
    });
    expect(JSON.stringify(error)).not.toContain('2026-11-01');
  });

  it('names the request of a write that failed', async () => {
    server.use(
      http.put(`${API}/tenants/:tenantId/settings/github`, () =>
        HttpResponse.json({ detail: 'x' }, { status: 500 }),
      ),
    );
    await expect(
      saveGithub(client(credentials('signedIn')), TENANT_A, ['acme/api']),
    ).rejects.toMatchObject({
      details: { request: { method: 'PUT', path: `/v1/tenants/${TENANT_A}/settings/github` } },
    });
  });

  it('names the request it refused', async () => {
    await expect(readOverview(client(credentials('none')), TENANT_A)).rejects.toMatchObject({
      kind: 'refused',
      details: {
        request: { method: 'GET', path: `/v1/tenants/${TENANT_A}/code-quality/overview` },
      },
    });
  });

  it('carries no header or body', async () => {
    server.use(
      http.put(`${API}/tenants/:tenantId/settings/github`, () =>
        HttpResponse.json({ detail: 'x' }, { status: 500 }),
      ),
    );
    const error: unknown = await saveGithub(client(credentials('signedIn')), TENANT_A, [
      'secret/repo',
    ]).catch((e: unknown) => e);
    const request = (error as { details: { request?: Record<string, unknown> } }).details.request;
    expect(Object.keys(request ?? {}).sort()).toEqual(['method', 'path', 'status']);
    expect(JSON.stringify(error)).not.toContain('secret/repo');
    expect(JSON.stringify(error)).not.toContain('stale-token');
  });
});
