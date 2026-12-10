import type { PlotData } from 'plotly.js';
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ITEMS, dimensionFixture, metricData } from '../../../test/dimensionFixture';
import { fakePlotly, fakeResizeObserver } from '../../../test/fakePlotly';
import {
  DEMO_D,
  TENANT_A,
  TENANT_B,
  editor,
  renderShell,
  testAreas,
} from '../../../test/renderShell';
import type { MetricRequest, SourceItemData } from '../index';

const plotly = vi.hoisted(() => ({ current: null as ReturnType<typeof fakePlotly> | null }));
vi.mock('../plotly/loadPlotly', () => ({
  loadPlotly: () => Promise.resolve(plotly.current?.api),
}));

beforeEach(() => {
  plotly.current = fakePlotly();
  fakeResizeObserver();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const PAGE = `/t/${TENANT_A}/code-quality`;
const RANGE = { from: '2026-08-16', to: '2026-08-22' };

function openPage(query = 'range=last-7-days', fixture = dimensionFixture(), path = PAGE) {
  const shell = renderShell({
    path: `${path}?${query}`,
    user: editor(),
    today: '2026-08-22',
    areas: testAreas({ 'code-quality': fixture.Page }),
  });
  return { ...shell, ...fixture };
}

const search = (shell: ReturnType<typeof openPage>) =>
  new URLSearchParams(shell.router.state.location.search);

function table() {
  return screen.getByRole('table', { name: 'Repositories' });
}

function rowTexts() {
  return within(table())
    .getAllByRole('row')
    .slice(1)
    .map((row) => [...row.querySelectorAll('th, td')].map((cell) => cell.textContent.trim()));
}

function tile(label: string) {
  return within(screen.getByRole('region', { name: 'Summary' })).getByRole('group', {
    name: label,
  });
}

/** The figure Plotly was asked to draw inside the panel titled `title`. */
async function drawnIn(title: string) {
  const panel = await screen.findByRole('region', { name: title });
  let traces: Partial<PlotData>[] = [];
  await waitFor(() => {
    const entry = [...(plotly.current?.drawn.entries() ?? [])].find(([element]) =>
      panel.contains(element),
    );
    expect(entry).toBeDefined();
    traces = (entry?.[1].data ?? []) as Partial<PlotData>[];
  });
  return traces;
}

const legendNames = (traces: Partial<PlotData>[]) =>
  traces.filter((trace) => trace.showlegend !== false).map((trace) => trace.name);

const lastRequest = (
  shell: ReturnType<typeof openPage>,
  metricId: string,
): MetricRequest | undefined =>
  shell.loadMetric.mock.calls.filter(([id]) => id === metricId).at(-1)?.[1];

function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

// @spec CHART-KIT-001
describe('the page', () => {
  it('shows the title line, granularity, tiles, panels, and source items, in that order', async () => {
    openPage();
    const heading = await screen.findByRole('heading', { level: 1, name: 'Code Quality' });
    const titleLine = await screen.findByText('Acme Payments · Aug 16 – 22, 2026');
    const parts = [
      heading,
      titleLine,
      screen.getByRole('group', { name: 'Granularity' }),
      screen.getByRole('region', { name: 'Summary' }),
      screen.getByRole('region', { name: 'PR Cycle Time' }),
      screen.getByRole('region', { name: 'PR Complexity' }),
      await screen.findByRole('table', { name: 'Repositories' }),
    ];
    parts.slice(1).forEach((part, index) => {
      expect(parts[index]?.compareDocumentPosition(part)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    });
  });
});

// @spec CHART-KIT-002
describe('the tiles', () => {
  it('show each metric’s range value, sample size, and change', async () => {
    openPage();
    await waitFor(() => {
      expect(tile('PR Cycle Time')).toHaveTextContent('3.2 h');
    });
    expect(tile('PR Cycle Time')).toHaveTextContent('based on 143 pull requests');
    expect(tile('PR Cycle Time')).toHaveTextContent('▼ −9.8% better');
    await waitFor(() => {
      expect(tile('PR Complexity')).toHaveTextContent('180.0 lines');
    });
    expect(tile('PR Complexity')).toHaveTextContent('▲ +12.5% up');
  });
});

// @spec CHART-KIT-003
describe('the tiles, whatever is compared', () => {
  it('show the tenant’s values, a dash for a missing value, and no indicator without a change', async () => {
    const fixture = dimensionFixture({
      loadMetric: (metricId, request) => {
        const data = metricData(metricId, request);
        if (metricId !== 'pr-complexity') return Promise.resolve(data);
        const [tenant, ...items] = data.series;
        return Promise.resolve({
          ...data,
          series: [
            ...(tenant
              ? [{ ...tenant, summary: { value: null, sampleSize: null, changePercent: null } }]
              : []),
            ...items,
          ],
        });
      },
    });
    openPage('range=last-7-days&compare=acme%2Fweb', fixture);

    await waitFor(() => {
      expect(tile('PR Cycle Time')).toHaveTextContent('3.2 h');
    });
    expect(tile('PR Cycle Time')).toHaveTextContent('based on 143 pull requests');
    await waitFor(() => {
      expect(tile('PR Complexity')).toHaveTextContent('—');
    });
    expect(tile('PR Complexity')).not.toHaveTextContent(/better|worse|up|down|No change|based on/);
  });
});

// @spec CHART-KIT-004
describe('the source-item table', () => {
  it('lists every item with its values, in the default sort, missing values last', async () => {
    openPage();
    await screen.findByRole('table', { name: 'Repositories' });
    expect(
      within(table())
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent.trim()),
    ).toEqual(['Compare', 'Repository', 'PR Cycle Time', 'PR Complexity']);
    expect(rowTexts()).toEqual([
      ['', 'acme/web', '1.3 d', '80.3 lines'],
      ['', 'acme/api', '10.7 h', '120.0 lines'],
      ['', 'acme/infra', '3.3 h', '40.0 lines'],
      ['', 'acme/android', '1.5 h', '12.0 lines'],
      ['', 'acme/ios', '30.0 min', '10.0 lines'],
      ['', 'acme/old Removed from configuration', '—', '300.0 lines'],
      ['', 'acme/empty', 'No data'],
    ]);
    expect(within(table()).getByRole('columnheader', { name: 'PR Cycle Time' })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
  });

  it('sorts by any column, descending first and then ascending, keeping missing values last', async () => {
    const shell = openPage();
    await screen.findByRole('table', { name: 'Repositories' });

    await shell.user.click(within(table()).getByRole('button', { name: 'PR Complexity' }));
    expect(rowTexts().map((row) => row[1])).toEqual([
      'acme/old Removed from configuration',
      'acme/api',
      'acme/web',
      'acme/infra',
      'acme/android',
      'acme/ios',
      'acme/empty',
    ]);
    expect(within(table()).getByRole('columnheader', { name: 'PR Complexity' })).toHaveAttribute(
      'aria-sort',
      'descending',
    );

    await shell.user.click(within(table()).getByRole('button', { name: 'PR Complexity' }));
    expect(rowTexts().map((row) => row[1])).toEqual([
      'acme/ios',
      'acme/android',
      'acme/infra',
      'acme/web',
      'acme/api',
      'acme/old Removed from configuration',
      'acme/empty',
    ]);

    await shell.user.click(within(table()).getByRole('button', { name: 'Repository' }));
    expect(rowTexts()[0]?.[1]).toBe('acme/web');
  });
});

// @spec CHART-KIT-005, CHART-KIT-015
describe('comparing a source item', () => {
  it('adds its series beside the tenant’s in every panel, from one request each, and removes it', async () => {
    const shell = openPage();
    await screen.findByRole('table', { name: 'Repositories' });
    expect(legendNames(await drawnIn('PR Cycle Time'))).toEqual(['All repositories']);

    shell.loadMetric.mockClear();
    await shell.user.click(screen.getByRole('checkbox', { name: 'Compare acme/web' }));

    await waitFor(async () => {
      expect(legendNames(await drawnIn('PR Cycle Time'))).toEqual(['All repositories', 'acme/web']);
    });
    expect(legendNames(await drawnIn('PR Complexity'))).toEqual(['All repositories', 'acme/web']);
    expect(shell.loadMetric.mock.calls.map(([id, request]) => [id, request.projects])).toEqual([
      ['pr-cycle-time', ['acme/web']],
      ['pr-complexity', ['acme/web']],
    ]);
    expect(search(shell).get('compare')).toBe('acme/web');

    await shell.user.click(screen.getByRole('checkbox', { name: 'Compare acme/web' }));
    await waitFor(async () => {
      expect(legendNames(await drawnIn('PR Cycle Time'))).toEqual(['All repositories']);
    });
    expect(search(shell).has('compare')).toBe(false);
  });

  it('keeps a source item’s color across panels, and the tenant’s apart from every item’s', async () => {
    openPage('range=last-7-days&compare=acme%2Fweb%2Cacme%2Fapi');
    const colors = async (title: string): Promise<Record<string, unknown>> =>
      Object.fromEntries(
        (await drawnIn(title))
          .filter((trace) => trace.showlegend !== false)
          .map((trace): [string, unknown] => [String(trace.name), trace.marker?.color as unknown]),
      );
    await waitFor(async () => {
      expect(Object.keys(await colors('PR Complexity'))).toHaveLength(3);
    });
    const cycle = await colors('PR Cycle Time');
    expect(await colors('PR Complexity')).toEqual(cycle);
    expect(new Set(Object.values(cycle)).size).toBe(3);
  });
});

// @spec CHART-KIT-006
describe('comparing five source items', () => {
  it('disables the other rows and says why', async () => {
    const shell = openPage(
      'range=last-7-days&compare=acme%2Fweb%2Cacme%2Fapi%2Cacme%2Finfra%2Cacme%2Fandroid',
    );
    await screen.findByRole('table', { name: 'Repositories' });
    expect(screen.queryByText('You can compare up to 5 repositories at a time.')).toBeNull();

    await shell.user.click(screen.getByRole('checkbox', { name: 'Compare acme/ios' }));

    expect(screen.getByText('You can compare up to 5 repositories at a time.')).toBeVisible();
    const other = screen.getByRole('checkbox', { name: 'Compare acme/old' });
    expect(other).toBeDisabled();
    expect(other).toHaveAccessibleDescription('You can compare up to 5 repositories at a time.');
    expect(screen.getByRole('checkbox', { name: 'Compare acme/ios' })).toBeEnabled();

    await shell.user.click(screen.getByRole('checkbox', { name: 'Compare acme/ios' }));
    expect(screen.getByRole('checkbox', { name: 'Compare acme/old' })).toBeEnabled();
  });
});

// @spec CHART-KIT-007
describe('the comparison selection', () => {
  it('is read from the link', async () => {
    openPage('range=last-7-days&compare=acme%2Fweb');
    expect(await screen.findByRole('checkbox', { name: 'Compare acme/web' })).toBeChecked();
  });

  it('is cleared when the user switches tenant', async () => {
    const shell = openPage('range=last-7-days&compare=acme%2Fweb');
    await screen.findByRole('checkbox', { name: 'Compare acme/web' });
    await shell.user.click(screen.getByRole('button', { name: 'Switch tenant' }));
    await shell.user.click(await screen.findByRole('link', { name: 'Beta Search' }));

    await waitFor(() => {
      expect(shell.router.state.location.pathname).toBe(`/t/${TENANT_B}/code-quality`);
    });
    expect(search(shell).has('compare')).toBe(false);
    expect(await screen.findByRole('checkbox', { name: 'Compare acme/web' })).not.toBeChecked();
  });

  it('is cleared when the user moves to another area', async () => {
    const shell = openPage('range=last-7-days&compare=acme%2Fweb');
    await screen.findByRole('checkbox', { name: 'Compare acme/web' });
    await shell.user.click(screen.getByRole('link', { name: 'Insights' }));
    expect(search(shell).has('compare')).toBe(false);
  });
});

// @spec CHART-KIT-008
describe('the granularity', () => {
  it('is left to the API until chosen, showing what the API used', async () => {
    const shell = openPage();
    const group = await screen.findByRole('group', { name: 'Granularity' });
    expect(
      within(group)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Day', 'Week', 'Month']);
    await waitFor(() => {
      expect(within(group).getByRole('button', { name: 'Day' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });
    expect(lastRequest(shell, 'pr-cycle-time')?.granularity).toBeNull();
  });

  it('is asked for once chosen, and kept in the link', async () => {
    const shell = openPage();
    await shell.user.click(await screen.findByRole('button', { name: 'Week' }));

    expect(search(shell).get('granularity')).toBe('week');
    await waitFor(() => {
      expect(lastRequest(shell, 'pr-cycle-time')?.granularity).toBe('WEEK');
    });
    expect(lastRequest(shell, 'pr-complexity')?.granularity).toBe('WEEK');
    expect(screen.getByRole('button', { name: 'Week' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Day' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('is read from the link and kept when switching tenant', async () => {
    const shell = openPage('range=last-7-days&granularity=month');
    await waitFor(() => {
      expect(lastRequest(shell, 'pr-cycle-time')?.granularity).toBe('MONTH');
    });
    await shell.user.click(screen.getByRole('button', { name: 'Switch tenant' }));
    await shell.user.click(await screen.findByRole('link', { name: 'Beta Search' }));
    expect(search(shell).get('granularity')).toBe('month');
  });
});

// @spec CHART-KIT-014
describe('an unknown granularity in a link', () => {
  it('is dropped and the link corrected, without a message', async () => {
    const shell = openPage('range=last-7-days&granularity=sprint');
    await waitFor(() => {
      expect(search(shell).has('granularity')).toBe(false);
    });
    expect(shell.router.state.historyAction).toBe('REPLACE');
    expect(search(shell).get('range')).toBe('last-7-days');
    expect(screen.queryByRole('status', { name: /granularity/i })).toBeNull();
    await waitFor(() => {
      expect(lastRequest(shell, 'pr-cycle-time')?.granularity).toBeNull();
    });
    expect(
      shell.loadMetric.mock.calls.some(([, request]) => String(request.granularity) === 'SPRINT'),
    ).toBe(false);
  });
});

// @spec CHART-KIT-009
describe('a tenant with no source items', () => {
  it('says so, and links to Settings for someone who may configure it', async () => {
    openPage('range=last-7-days', dimensionFixture({ loadSourceItems: () => Promise.resolve([]) }));
    expect(await screen.findByText('No repositories are configured for this tenant')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Go to Settings' })).toHaveAttribute(
      'href',
      `/t/${TENANT_A}/settings`,
    );
    expect(screen.queryByRole('table', { name: 'Repositories' })).toBeNull();
  });

  it('offers no link in the demo', async () => {
    const fixture = dimensionFixture({ loadSourceItems: () => Promise.resolve([]) });
    renderShell({
      path: `/demo/${DEMO_D}/code-quality`,
      areas: testAreas({ 'code-quality': fixture.Page }),
    });
    expect(await screen.findByText('No repositories are configured for this tenant')).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Go to Settings' })).toBeNull();
  });
});

// @spec CHART-KIT-011
describe('changing the comparison or granularity', () => {
  it('replaces the history entry, so Back leaves the page', async () => {
    const shell = openPage('range=last-7-days', dimensionFixture(), `/t/${TENANT_A}/insights`);
    await shell.user.click(await screen.findByRole('link', { name: 'Code Quality' }));
    await shell.user.click(await screen.findByRole('button', { name: 'Week' }));
    await shell.user.click(await screen.findByRole('checkbox', { name: 'Compare acme/web' }));
    expect(shell.router.state.historyAction).toBe('REPLACE');

    await shell.router.navigate(-1);
    await waitFor(() => {
      expect(shell.router.state.location.pathname).toBe(`/t/${TENANT_A}/insights`);
    });
  });
});

// @spec CHART-KIT-012
describe('a comparison link naming unknown or too many items', () => {
  it('keeps the first 5 known items and corrects the link without a message', async () => {
    const shell = openPage(
      `range=last-7-days&compare=${encodeURIComponent(
        'nope,acme/web,acme/api,acme/ios,acme/android,acme/infra,acme/old',
      )}`,
    );
    await waitFor(() => {
      expect(search(shell).get('compare')).toBe(
        'acme/web,acme/api,acme/ios,acme/android,acme/infra',
      );
    });
    expect(shell.router.state.historyAction).toBe('REPLACE');
    expect(screen.getByRole('checkbox', { name: 'Compare acme/old' })).not.toBeChecked();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

// @spec CHART-KIT-016
describe('panels with a comparison in the link', () => {
  it('wait for the source-item list and send only items it contains', async () => {
    const items = deferred<readonly SourceItemData[]>();
    const shell = openPage(
      `range=last-7-days&compare=${encodeURIComponent('nope,acme/web')}`,
      dimensionFixture({ loadSourceItems: () => items.promise }),
    );
    await screen.findByRole('region', { name: 'PR Cycle Time' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(shell.loadMetric).not.toHaveBeenCalled();

    items.resolve(ITEMS);
    await waitFor(() => {
      expect(shell.loadMetric).toHaveBeenCalledTimes(2);
    });
    expect(shell.loadMetric.mock.calls.map(([, request]) => request.projects)).toEqual([
      ['acme/web'],
      ['acme/web'],
    ]);
    expect(shell.loadMetric.mock.calls[0]?.[1].range).toEqual(RANGE);
  });

  it('do not wait when nothing is compared', async () => {
    const items = deferred<readonly SourceItemData[]>();
    const shell = openPage(
      'range=last-7-days',
      dimensionFixture({ loadSourceItems: () => items.promise }),
    );
    await waitFor(() => {
      expect(shell.loadMetric).toHaveBeenCalledTimes(2);
    });
    expect(shell.loadMetric.mock.calls[0]?.[1]).toEqual({
      range: RANGE,
      granularity: null,
      projects: [],
    });
  });
});

// @spec CHART-PANEL-002
describe('a panel whose metric fails to load', () => {
  it('shows the failure with a retry, while the others load', async () => {
    let fail = true;
    const fixture = dimensionFixture({
      loadMetric: (metricId, request) =>
        metricId === 'pr-complexity' && fail
          ? Promise.reject(new Error('down'))
          : Promise.resolve(metricData(metricId, request)),
    });
    const shell = openPage('range=last-7-days', fixture);
    const panel = await screen.findByRole('region', { name: 'PR Complexity' });
    expect(await within(panel).findByText("Couldn't load this data.")).toBeVisible();
    await drawnIn('PR Cycle Time');

    fail = false;
    await shell.user.click(within(panel).getByRole('button', { name: 'Retry' }));
    await drawnIn('PR Complexity');
  });
});

// @spec CHART-KIT-017
describe('a source-item list that fails to load', () => {
  it('shows the failure with a retry, and the panels load without a comparison', async () => {
    let fail = true;
    const shell = openPage(
      'range=last-7-days&compare=acme%2Fweb',
      dimensionFixture({
        loadSourceItems: () => (fail ? Promise.reject(new Error('down')) : Promise.resolve(ITEMS)),
      }),
    );
    expect(await screen.findByText("Couldn't load this data.")).toBeVisible();
    await waitFor(() => {
      expect(shell.loadMetric).toHaveBeenCalledTimes(2);
    });
    expect(shell.loadMetric.mock.calls.map(([, request]) => request.projects)).toEqual([[], []]);
    expect(legendNames(await drawnIn('PR Cycle Time'))).toEqual(['All repositories']);

    fail = false;
    await shell.user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('checkbox', { name: 'Compare acme/web' })).toBeChecked();
    await waitFor(async () => {
      expect(legendNames(await drawnIn('PR Cycle Time'))).toEqual(['All repositories', 'acme/web']);
    });
  });
});

// @spec CHART-KIT-010
describe('opening an RCA ticket from a panel', () => {
  it('links each panel to a new ticket on its metric for the whole tenant', async () => {
    const shell = openPage('range=last-7-days&compare=acme%2Fapi');
    const panel = await screen.findByRole('region', { name: 'PR Cycle Time' });
    const link = within(panel).getByRole('link', { name: 'Open RCA ticket for PR Cycle Time' });
    expect(link).toHaveAttribute(
      'href',
      `/t/${TENANT_A}/improvement?new=&area=code-quality&metric=pr-cycle-time`,
    );
    expect(screen.getByRole('link', { name: 'Open RCA ticket for PR Complexity' })).toHaveAttribute(
      'href',
      `/t/${TENANT_A}/improvement?new=&area=code-quality&metric=pr-complexity`,
    );
    expect(search(shell).get('compare')).toBe('acme/api');
  });

  it('offers no link to someone who may not write tickets', async () => {
    const fixture = dimensionFixture();
    renderShell({
      path: `/demo/${DEMO_D}/code-quality`,
      areas: testAreas({ 'code-quality': fixture.Page }),
    });
    await screen.findByRole('region', { name: 'PR Cycle Time' });
    expect(screen.queryByRole('link', { name: /Open RCA ticket/ })).toBeNull();
  });
});
