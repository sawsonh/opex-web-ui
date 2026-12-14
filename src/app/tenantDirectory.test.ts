import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApiClient } from '../platform/api/createApiClient';
import type { TenantPaths } from './tenantApiPaths';
import { apiTenantDirectory } from './tenantDirectory';

const API = 'http://localhost/v1';
const A = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const B = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const C = 'cccccccccccccccccccccccc';
const created = { by: 'admin', at: '2026-01-01T00:00:00Z' };

const sent: URL[] = [];
const server = setupServer();
server.events.on('request:start', ({ request }) => {
  sent.push(new URL(request.url));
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

function directory() {
  const api = createApiClient<TenantPaths>({
    origin: 'http://localhost',
    credentials: {
      mode: () => 'signedIn',
      accessToken: () => Promise.resolve('admin-token'),
      tenantScope: () => ({ kind: 'all' }),
      sessionRejected: vi.fn(),
      demoRejected: vi.fn(),
    },
  });
  return apiTenantDirectory(api);
}

// @spec SHELL-TENANT-012
describe('the tenant directory', () => {
  it('reads every page of the tenant list, 100 at a time, in the API’s order', async () => {
    server.use(
      http.get(`${API}/tenants`, ({ request }) => {
        const cursor = new URL(request.url).searchParams.get('cursor');
        return cursor === null
          ? HttpResponse.json({
              items: [
                { id: A, name: 'Acme Payments', type: 'CUSTOMER', created },
                { id: B, name: 'Beta Search', type: 'SANDBOX', created },
              ],
              nextCursor: 'page-2',
            })
          : HttpResponse.json({
              items: [{ id: C, name: 'Demo Shop', type: 'DEMO', created }],
              nextCursor: null,
            });
      }),
    );

    await expect(directory().allTenants()).resolves.toEqual([
      { tenantId: A, name: 'Acme Payments', type: 'CUSTOMER' },
      { tenantId: B, name: 'Beta Search', type: 'SANDBOX' },
      { tenantId: C, name: 'Demo Shop', type: 'DEMO' },
    ]);
    expect(sent.map((url) => url.search)).toEqual(['?limit=100', '?limit=100&cursor=page-2']);
  });

  it('reads one tenant’s details', async () => {
    server.use(
      http.get(`${API}/tenants/:tenantId`, ({ params }) =>
        HttpResponse.json({
          id: params.tenantId,
          name: 'Acme Payments',
          type: 'CUSTOMER',
          created,
        }),
      ),
    );

    await expect(directory().tenant(A)).resolves.toEqual({
      tenantId: A,
      name: 'Acme Payments',
      type: 'CUSTOMER',
    });
    expect(sent.map((url) => url.pathname)).toEqual([`/v1/tenants/${A}`]);
  });

  it('fails with the API’s error', async () => {
    server.use(
      http.get(`${API}/tenants`, () => HttpResponse.json({ status: 500 }, { status: 500 })),
      http.get(`${API}/tenants/:tenantId`, () =>
        HttpResponse.json({ status: 404 }, { status: 404 }),
      ),
    );

    await expect(directory().allTenants()).rejects.toMatchObject({ kind: 'server' });
    await expect(directory().tenant(A)).rejects.toMatchObject({ kind: 'notFound' });
  });
});
