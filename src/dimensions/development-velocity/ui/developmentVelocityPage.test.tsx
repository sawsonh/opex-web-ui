import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakePlotly, fakeResizeObserver } from '../../../test/fakePlotly';
import {
  DEMO_D,
  DEVELOPMENT_VELOCITY_AREA,
  TENANT_A,
  TEST_ORIGIN,
  editor,
  renderShell,
} from '../../../test/renderShell';
import type { MetricResponseDto, RepositoriesResponseDto } from '../infrastructure/apiPaths';

const plotly = vi.hoisted(() => ({ current: null as ReturnType<typeof fakePlotly> | null }));
vi.mock('../../../shared/charting/plotly/loadPlotly', () => ({
  loadPlotly: () => Promise.resolve(plotly.current?.api),
}));

const UNITS: Readonly<Record<string, MetricResponseDto['metric']>> = {
  'pr-cycle-time': { unit: 'MINUTES', statistic: 'MEAN', betterDirection: 'LOWER' },
  'pr-time-to-first-engagement': { unit: 'MINUTES', statistic: 'MEAN', betterDirection: 'LOWER' },
  'pr-first-engagement-to-merge': { unit: 'MINUTES', statistic: 'MEAN', betterDirection: 'LOWER' },
  'pr-complexity': { unit: 'LINES', statistic: 'MEAN', betterDirection: 'LOWER' },
  'pr-changed-files': { unit: 'FILES', statistic: 'MEAN', betterDirection: 'LOWER' },
  'pr-complexity-comment-ratio': {
    unit: 'COMMENTS_PER_100_LINES',
    statistic: 'RATIO',
    betterDirection: null,
  },
};

function metricBody(segment: string, from: string, to: string): MetricResponseDto {
  return {
    range: { from, to },
    granularity: 'DAY',
    metric: UNITS[segment] ?? { unit: 'UNKNOWN', statistic: 'MEAN', betterDirection: null },
    series: [
      {
        project: null,
        dataThrough: to,
        asOf: null,
        summary: { value: 192, sampleSize: 40, previousValue: 200, changePercent: -4 },
        points: [{ start: from, end: from, value: 192, sampleSize: 40, partial: false }],
      },
    ],
  };
}

function repositoriesBody(from: string, to: string): RepositoriesResponseDto {
  return {
    range: { from, to },
    items: [
      {
        project: 'acme/api',
        configured: true,
        dataThrough: to,
        metrics: [{ metric: 'pr-cycle-time', value: 640.5, sampleSize: 51 }],
      },
      {
        project: 'acme/web',
        configured: true,
        dataThrough: to,
        metrics: [{ metric: 'pr-cycle-time', value: 1800, sampleSize: 20 }],
      },
    ],
    nextCursor: null,
  };
}

const received: Request[] = [];
const server = setupServer(
  http.get(`${TEST_ORIGIN}/v1/demo-tenants`, () =>
    HttpResponse.json({ items: [{ tenantId: DEMO_D, name: 'Demo Shop' }] }),
  ),
  http.get(
    `${TEST_ORIGIN}/v1/tenants/:tenantId/development-velocity/:segment`,
    ({ request, params }) => {
      const query = new URL(request.url).searchParams;
      const [from, to] = [query.get('from') ?? '', query.get('to') ?? ''];
      const segment = String(params.segment);
      return HttpResponse.json(
        segment === 'repositories' ? repositoriesBody(from, to) : metricBody(segment, from, to),
      );
    },
  ),
);
server.events.on('request:start', ({ request }) => {
  received.push(request.clone());
});
beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
beforeEach(() => {
  plotly.current = fakePlotly();
  fakeResizeObserver();
});
afterEach(() => {
  server.resetHandlers();
  received.length = 0;
  vi.unstubAllGlobals();
});
afterAll(() => {
  server.close();
});

const LABELS = [
  'PR Cycle Time (mean)',
  'Time to First Engagement (mean)',
  'First Engagement → Merge (mean)',
  'PR Complexity: Lines Changed (mean)',
  'PR Complexity: Files Changed (mean)',
  'Comments per 100 Lines',
];

const tile = (label: string) =>
  within(screen.getByRole('region', { name: 'Summary' })).getByRole('group', { name: label });

const dimensionRequests = () =>
  received.filter((request) => request.url.includes('/development-velocity/'));

// @spec DV-PAGE-001, DV-PAGE-002, DV-002
describe('the Development Velocity page', () => {
  it('is the dimension page kit over repositories, sorted by cycle time', async () => {
    renderShell({
      path: `/t/${TENANT_A}/development-velocity?range=last-7-days`,
      user: editor(),
      today: '2026-08-22',
      areas: [DEVELOPMENT_VELOCITY_AREA],
    });

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Development Velocity' }),
    ).toBeVisible();
    const table = await screen.findByRole('table', { name: 'Repositories' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent.trim()),
    ).toEqual(['Compare', 'Repository', ...LABELS]);
    expect(
      within(table).getByRole('columnheader', { name: 'PR Cycle Time (mean)' }),
    ).toHaveAttribute('aria-sort', 'descending');
    expect(
      within(table)
        .getAllByRole('rowheader')
        .map((cell) => cell.textContent.trim()),
    ).toEqual(['acme/web', 'acme/api']);

    for (const label of LABELS) {
      expect(screen.getByRole('region', { name: label })).toBeVisible();
    }
    await waitFor(() => {
      expect(tile('Time to First Engagement (mean)')).toHaveTextContent(
        'based on 40 engaged pull requests',
      );
    });
    expect(tile('PR Cycle Time (mean)')).toHaveTextContent('based on 40 pull requests');
  });
});

// @spec DV-PAGE-004
describe('the page’s ticket links', () => {
  it('name the Development Velocity dimension', async () => {
    renderShell({
      path: `/t/${TENANT_A}/development-velocity?range=last-7-days`,
      user: editor(),
      today: '2026-08-22',
      areas: [DEVELOPMENT_VELOCITY_AREA],
    });
    expect(
      await screen.findByRole('link', { name: 'Open RCA ticket for PR Cycle Time (mean)' }),
    ).toHaveAttribute(
      'href',
      `/t/${TENANT_A}/improvement?new=&area=development-velocity&metric=pr-cycle-time`,
    );
  });
});

// @spec DV-PAGE-003
describe('the page’s reads', () => {
  it('are for the active tenant, one per metric and one for the repositories', async () => {
    renderShell({
      path: `/t/${TENANT_A}/development-velocity?range=last-7-days`,
      user: editor(),
      today: '2026-08-22',
      areas: [DEVELOPMENT_VELOCITY_AREA],
    });
    await screen.findByRole('table', { name: 'Repositories' });
    await waitFor(() => {
      expect(dimensionRequests()).toHaveLength(7);
    });
    for (const request of dimensionRequests()) {
      const url = new URL(request.url);
      expect(url.pathname.startsWith(`/v1/tenants/${TENANT_A}/development-velocity/`)).toBe(true);
      expect(url.searchParams.get('from')).toBe('2026-08-16');
      expect(url.searchParams.get('to')).toBe('2026-08-22');
    }
  });
});

// @spec DV-REG-002
describe('the page in the demo', () => {
  it('loads every read without signing in', async () => {
    renderShell({
      path: `/demo/${DEMO_D}/development-velocity?range=last-7-days`,
      today: '2026-08-22',
      areas: [DEVELOPMENT_VELOCITY_AREA],
    });
    await screen.findByRole('table', { name: 'Repositories' });
    await waitFor(() => {
      expect(tile('Comments per 100 Lines')).toHaveTextContent('192.0 comments per 100 lines');
    });
    expect(screen.queryByText("Couldn't load this data.")).toBeNull();
    expect(screen.queryByText('Something went wrong.')).toBeNull();
    expect(dimensionRequests()).toHaveLength(7);
    for (const request of dimensionRequests()) {
      expect(request.headers.get('Authorization')).toBeNull();
    }
  });
});
