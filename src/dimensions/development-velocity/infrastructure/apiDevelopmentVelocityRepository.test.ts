import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApiClient } from '../../../platform/api/createApiClient';
import { dataFailureOf } from '../../../platform/api/dataFailure';
import type { TenantId } from '../../../shared/domain/tenantId';
import { createDevelopmentVelocityRepository } from './apiDevelopmentVelocityRepository';
import type {
  DevelopmentVelocityPaths,
  MetricResponseDto,
  RepositoriesResponseDto,
} from './apiPaths';

const TENANT = 'aaaaaaaaaaaaaaaaaaaaaaaa' as TenantId;
const BASE = `http://localhost/v1/tenants/${TENANT}/development-velocity`;
const RANGE = { from: '2026-08-30', to: '2026-09-15' };

const received: URL[] = [];
const server = setupServer();
server.events.on('request:start', ({ request }) => {
  received.push(new URL(request.url));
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

function repository() {
  return createDevelopmentVelocityRepository(
    createApiClient<DevelopmentVelocityPaths>({
      origin: 'http://localhost',
      credentials: {
        mode: () => 'signedIn',
        accessToken: () => Promise.resolve('token'),
        tenantScope: () => ({ kind: 'all' }),
        sessionRejected: vi.fn(),
        demoRejected: vi.fn(),
      },
    }),
  );
}

const CYCLE_TIME: MetricResponseDto = {
  range: RANGE,
  granularity: 'WEEK',
  metric: { unit: 'MINUTES', statistic: 'MEAN', betterDirection: 'LOWER' },
  series: [
    {
      project: null,
      dataThrough: '2026-09-14',
      asOf: '2026-09-15T03:12:09Z',
      summary: { value: 812.4, sampleSize: 143, previousValue: 901, changePercent: -9.83 },
      points: [
        { start: '2026-08-30', end: '2026-08-30', value: 790.2, sampleSize: 2, partial: true },
        { start: '2026-08-31', end: '2026-09-06', value: null, sampleSize: 0, partial: false },
      ],
    },
    {
      project: 'acme/api',
      dataThrough: null,
      asOf: null,
      summary: { value: null, sampleSize: null, previousValue: null, changePercent: null },
      points: [
        { start: '2026-08-30', end: '2026-08-30', value: null, sampleSize: null, partial: false },
        { start: '2026-08-31', end: '2026-09-06', value: 45, sampleSize: 3, partial: false },
      ],
    },
  ],
};

function serveMetric(segment: string, body: MetricResponseDto) {
  server.use(http.get(`${BASE}/${segment}`, () => HttpResponse.json(body)));
}

// @spec DV-API-001
describe('requesting a metric', () => {
  it('sends the range, and no granularity or projects when none are chosen', async () => {
    serveMetric('pr-cycle-time', CYCLE_TIME);
    await repository().metric(TENANT, 'pr-cycle-time', {
      range: RANGE,
      granularity: null,
      projects: [],
    });
    expect(received[0]?.pathname).toBe(`/v1/tenants/${TENANT}/development-velocity/pr-cycle-time`);
    expect([...(received[0]?.searchParams ?? [])]).toEqual([
      ['from', '2026-08-30'],
      ['to', '2026-09-15'],
    ]);
  });

  it('sends the chosen granularity and the compared repositories, comma-separated', async () => {
    serveMetric('pr-changed-files', {
      ...CYCLE_TIME,
      metric: { unit: 'FILES', statistic: 'MEAN', betterDirection: 'LOWER' },
    });
    await repository().metric(TENANT, 'pr-changed-files', {
      range: RANGE,
      granularity: 'WEEK',
      projects: ['acme/api', 'acme/web'],
    });
    const query = received[0]?.searchParams;
    expect(query?.get('granularity')).toBe('WEEK');
    expect(query?.get('projects')).toBe('acme/api,acme/web');
  });
});

// @spec DV-API-002
describe('a metric response', () => {
  it('becomes the kit’s metric data, with gaps for missing values', async () => {
    serveMetric('pr-cycle-time', CYCLE_TIME);
    const data = await repository().metric(TENANT, 'pr-cycle-time', {
      range: RANGE,
      granularity: 'WEEK',
      projects: ['acme/api'],
    });
    expect(data).toEqual({
      range: RANGE,
      granularity: 'WEEK',
      series: [
        {
          project: null,
          dataThrough: '2026-09-14',
          asOf: '2026-09-15T03:12:09Z',
          summary: { value: 812.4, sampleSize: 143, changePercent: -9.83 },
          points: [
            { start: '2026-08-30', end: '2026-08-30', y: 790.2, partial: true, sampleSize: 2 },
            { start: '2026-08-31', end: '2026-09-06', y: null },
          ],
        },
        {
          project: 'acme/api',
          dataThrough: null,
          asOf: null,
          summary: { value: null, sampleSize: null, changePercent: null },
          points: [
            { start: '2026-08-30', end: '2026-08-30', y: null },
            { start: '2026-08-31', end: '2026-09-06', y: 45, partial: false, sampleSize: 3 },
          ],
        },
      ],
    });
  });
});

// @spec DV-API-003
describe('a metric response that contradicts the definition', () => {
  it.each([
    ['unit', { unit: 'HOURS', statistic: 'MEAN', betterDirection: 'LOWER' }],
    ['better direction', { unit: 'MINUTES', statistic: 'MEAN', betterDirection: 'HIGHER' }],
  ] as const)('fails as a defect when its %s differs', async (_label, metric) => {
    serveMetric('pr-cycle-time', { ...CYCLE_TIME, metric });
    const error: unknown = await repository()
      .metric(TENANT, 'pr-cycle-time', { range: RANGE, granularity: null, projects: [] })
      .then(
        () => null,
        (failure: unknown) => failure,
      );
    expect(error).not.toBeNull();
    expect(dataFailureOf(error)).toEqual({ kind: 'defect', description: 'MetricContractError' });
  });

  it('accepts no direction for the comment ratio', async () => {
    serveMetric('pr-complexity-comment-ratio', {
      ...CYCLE_TIME,
      metric: { unit: 'COMMENTS_PER_100_LINES', statistic: 'RATIO', betterDirection: null },
    });
    await expect(
      repository().metric(TENANT, 'pr-complexity-comment-ratio', {
        range: RANGE,
        granularity: null,
        projects: [],
      }),
    ).resolves.toMatchObject({ granularity: 'WEEK' });
  });
});

// @spec DV-API-004
describe('the repositories', () => {
  it('are requested for the range and become source items, ignoring unknown metrics', async () => {
    const body: RepositoriesResponseDto = {
      range: RANGE,
      items: [
        {
          project: 'acme/api',
          configured: true,
          dataThrough: '2026-09-14',
          metrics: [
            { metric: 'pr-cycle-time', value: 640.5, sampleSize: 51 },
            { metric: 'pr-review-count', value: 9, sampleSize: 51 },
            { metric: 'pr-changed-files', value: null, sampleSize: 0 },
          ],
        },
        { project: 'acme/old', configured: false, dataThrough: null, metrics: [] },
      ],
      nextCursor: null,
    };
    server.use(http.get(`${BASE}/repositories`, () => HttpResponse.json(body)));

    const items = await repository().repositories(TENANT, RANGE);

    expect([...(received[0]?.searchParams ?? [])]).toEqual([
      ['from', '2026-08-30'],
      ['to', '2026-09-15'],
    ]);
    expect(items).toEqual([
      {
        key: 'acme/api',
        configured: true,
        values: {
          'pr-cycle-time': { value: 640.5, sampleSize: 51 },
          'pr-changed-files': { value: null, sampleSize: 0 },
        },
      },
      { key: 'acme/old', configured: false, values: {} },
    ]);
  });
});
