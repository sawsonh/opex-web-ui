import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../platform/api/apiError';
import { createApiClient } from '../../platform/api/createApiClient';
import type { TenantId } from '../../shared/domain/tenantId';
import type { ConfigurationDto, SourceSystemSectionDto, TenantDto } from './apiPaths';
import {
  TENANT_PAGE_SIZE,
  createTenantConfigurationRepository,
  createTenantRepository,
} from './apiRepositories';

const TENANT = 'aaaaaaaaaaaaaaaaaaaaaaaa' as TenantId;
const API = 'http://localhost/v1';

const received: Request[] = [];
const server = setupServer();
server.events.on('request:start', ({ request }) => {
  received.push(request.clone());
});
beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
afterEach(() => {
  server.resetHandlers();
  received.length = 0;
});
afterAll(() => {
  server.close();
});

function client() {
  return createApiClient<object>({
    origin: 'http://localhost',
    credentials: {
      mode: () => 'signedIn',
      accessToken: () => Promise.resolve('token'),
      tenantScope: () => ({ kind: 'all' }),
      sessionRejected: vi.fn(),
      demoRejected: vi.fn(),
    },
  });
}

const EMPTY: SourceSystemSectionDto = { items: [], version: 0, updated: null };
const RUN = {
  id: '3f6a',
  sourceSystem: 'github',
  sourceUnit: 'acme/api',
  periodStart: '2026-11-21',
  periodEnd: '2026-11-21',
  collectedAt: '2026-11-22T02:00:00Z',
  aggregatedAt: null,
  updatedAt: null,
};

// @spec ADMIN-SET-006, ADMIN-EDIT-001
describe('loading the configuration', () => {
  it('reads every source system once, with each item’s collection status', async () => {
    const body: ConfigurationDto = {
      github: {
        items: [
          {
            key: 'Acme/API',
            collection: {
              latestRun: {
                ...RUN,
                status: 'COLLECTION_REJECTED',
                failure: { code: 'NOT_FOUND', reason: 'Repository not found' },
              },
              collectedThrough: '2026-11-20',
            },
          },
          { key: 'acme/web', collection: { latestRun: null, collectedThrough: null } },
          { key: 'acme/new', collection: null },
        ],
        version: 3,
        updated: null,
      },
      sonarqube: EMPTY,
      jira: { items: [{ key: 'OPS', collection: null }], version: 1, updated: null },
      pagerduty: EMPTY,
    };
    server.use(http.get(`${API}/tenants/${TENANT}/configuration`, () => HttpResponse.json(body)));

    const configuration = await createTenantConfigurationRepository(client()).load(TENANT);

    expect(received).toHaveLength(1);
    expect(configuration).toEqual({
      github: {
        system: 'github',
        version: 3,
        items: [
          {
            key: 'Acme/API',
            collection: {
              latestStatus: 'COLLECTION_REJECTED',
              failureReason: 'Repository not found',
              collectedThrough: '2026-11-20',
            },
          },
          {
            key: 'acme/web',
            collection: { latestStatus: null, failureReason: null, collectedThrough: null },
          },
          { key: 'acme/new', collection: null },
        ],
      },
      sonarqube: { system: 'sonarqube', version: 0, items: [] },
      jira: { system: 'jira', version: 1, items: [{ key: 'OPS', collection: null }] },
      pagerduty: { system: 'pagerduty', version: 0, items: [] },
    });
  });
});

// @spec ADMIN-EDIT-014
describe('saving a source system', () => {
  it('puts the whole list, in order, with the version it started from', async () => {
    server.use(
      http.put(`${API}/tenants/${TENANT}/configuration/github`, () =>
        HttpResponse.json({
          items: [
            { key: 'acme/web', collection: null },
            { key: 'acme/api', collection: null },
          ],
          version: 4,
          updated: null,
        }),
      ),
    );

    const saved = await createTenantConfigurationRepository(client()).save(
      TENANT,
      'github',
      ['acme/web', 'acme/api'],
      3,
    );

    expect(received[0]?.method).toBe('PUT');
    expect(await received[0]?.json()).toEqual({ items: ['acme/web', 'acme/api'], version: 3 });
    expect(saved).toEqual({
      system: 'github',
      version: 4,
      items: [
        { key: 'acme/web', collection: null },
        { key: 'acme/api', collection: null },
      ],
    });
  });

  it('fails with a conflict when someone saved first', async () => {
    server.use(
      http.put(`${API}/tenants/${TENANT}/configuration/jira`, () =>
        HttpResponse.json(
          { type: 'urn:opex:problem:conflict', status: 409, title: 'Conflict' },
          { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    );
    const error: unknown = await createTenantConfigurationRepository(client())
      .save(TENANT, 'jira', [], 1)
      .then(
        () => null,
        (failure: unknown) => failure,
      );
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).kind).toBe('conflict');
  });
});

const tenant = (n: number, type: TenantDto['type'] = 'CUSTOMER'): TenantDto => ({
  id: String(n).repeat(24).slice(0, 24),
  name: `Tenant ${String(n)}`,
  type,
  created: null,
});

// @spec ADMIN-TEN-002
describe('listing tenants', () => {
  it('follows the cursor to the end, keeping the API’s order', async () => {
    server.use(
      http.get(`${API}/tenants`, ({ request }) => {
        const cursor = new URL(request.url).searchParams.get('cursor');
        return HttpResponse.json(
          cursor === 'next'
            ? { items: [tenant(3, 'DEMO')], nextCursor: null }
            : { items: [tenant(1), tenant(2, 'SANDBOX')], nextCursor: 'next' },
        );
      }),
    );

    const tenants = await createTenantRepository(client()).list();

    expect(received.map((request) => new URL(request.url).search)).toEqual([
      `?limit=${String(TENANT_PAGE_SIZE)}`,
      `?limit=${String(TENANT_PAGE_SIZE)}&cursor=next`,
    ]);
    expect(tenants).toEqual([
      { tenantId: tenant(1).id, name: 'Tenant 1', type: 'CUSTOMER' },
      { tenantId: tenant(2).id, name: 'Tenant 2', type: 'SANDBOX' },
      { tenantId: tenant(3).id, name: 'Tenant 3', type: 'DEMO' },
    ]);
  });
});

// @spec ADMIN-SET-003
describe('reading one tenant', () => {
  it('gives its name and type', async () => {
    server.use(
      http.get(`${API}/tenants/${TENANT}`, () => HttpResponse.json({ ...tenant(1), id: TENANT })),
    );
    expect(await createTenantRepository(client()).tenant(TENANT)).toEqual({
      tenantId: TENANT,
      name: 'Tenant 1',
      type: 'CUSTOMER',
    });
  });
});

// @spec ADMIN-TEN-007
describe('creating a tenant', () => {
  it('posts the name and type, and gives the created tenant', async () => {
    server.use(
      http.post(`${API}/tenants`, () =>
        HttpResponse.json({ ...tenant(4), name: 'Cargo', type: 'DEMO' }, { status: 201 }),
      ),
    );
    const created = await createTenantRepository(client()).create('Cargo', 'DEMO');
    expect(await received[0]?.json()).toEqual({ name: 'Cargo', type: 'DEMO' });
    expect(created).toEqual({ tenantId: tenant(4).id, name: 'Cargo', type: 'DEMO' });
  });
});
