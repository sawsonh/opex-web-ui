import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakePlotly, fakeResizeObserver } from '../../../test/fakePlotly';
import { formatInstant } from '../../ui/formatDate';
import type { ChartSpec, Point } from '../model/chartSpec';
import { CHART_HEIGHT, ChartPanel, type ChartPanelState } from './ChartPanel';

const plotly = vi.hoisted(() => ({ current: null as ReturnType<typeof fakePlotly> | null }));
vi.mock('../plotly/loadPlotly', () => ({
  loadPlotly: () => Promise.resolve(plotly.current?.api),
}));

beforeEach(() => {
  plotly.current = fakePlotly();
  fakeResizeObserver();
});

const colorOf = () => '#123456';
const C = (start: string, y: number): Point => ({
  start,
  end: start,
  y,
  partial: false,
  sampleSize: null,
});
const P = (start: string, y: number): Point => ({
  start,
  end: start,
  y,
  partial: true,
  sampleSize: null,
});
const G = (start: string): Point => ({ start, end: start, y: null });

function spec(overrides: Partial<ChartSpec> = {}): ChartSpec {
  return {
    title: 'PR Cycle Time',
    kind: 'line',
    unit: { kind: 'duration' },
    range: { from: '2026-08-01', to: '2026-08-05' },
    series: [
      {
        id: 'tenant',
        label: 'All repositories',
        points: [C('2026-08-01', 60), C('2026-08-02', 90)],
      },
    ],
    asOf: null,
    dataThrough: null,
    ...overrides,
  };
}

function panel(state: ChartPanelState) {
  return render(<ChartPanel title="PR Cycle Time" state={state} colorOf={colorOf} />);
}

const loaded = (overrides: Partial<ChartSpec> = {}): ChartPanelState => ({
  status: 'loaded',
  spec: spec(overrides),
});

// @spec CHART-PANEL-001
describe('while loading', () => {
  it('shows a skeleton at the chart’s size', () => {
    panel({ status: 'loading' });
    expect(screen.getByRole('heading', { name: 'PR Cycle Time' })).toBeVisible();
    const skeleton = screen.getByRole('status', { name: 'Loading PR Cycle Time' });
    expect(skeleton.style.height).toBe(`${String(CHART_HEIGHT)}px`);
  });
});

// @spec CHART-PANEL-002
describe('when loading fails', () => {
  it('shows the failure with a retry', async () => {
    const retry = vi.fn();
    panel({ status: 'failed', failure: { kind: 'unavailable' }, retry });
    expect(screen.getByText("Couldn't load this data.")).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(retry).toHaveBeenCalled();
  });

  it('shows nothing for a failure that shows nothing', () => {
    panel({ status: 'failed', failure: null, retry: vi.fn() });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('figure')).toBeNull();
  });
});

// @spec CHART-QUAL-005
describe('a chart with nothing to show', () => {
  it.each([
    ['no points', [] as Point[]],
    ['only gaps', [G('2026-08-01'), G('2026-08-02')]],
  ])('with %s, says so and draws nothing', async (_label, points) => {
    panel(loaded({ series: [{ id: 'tenant', label: 'All repositories', points }] }));
    expect(screen.getByText('No data for this date range')).toBeVisible();
    expect(screen.getByText('Aug 1 – 5, 2026')).toBeVisible();
    expect(screen.queryByRole('figure')).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(plotly.current?.react).not.toHaveBeenCalled();
  });
});

// @spec CHART-QUAL-002
describe('gaps', () => {
  it('are counted under the chart', () => {
    panel(
      loaded({
        series: [
          {
            id: 'tenant',
            label: 'All repositories',
            points: [C('2026-08-01', 1), G('2026-08-02'), G('2026-08-03')],
          },
        ],
      }),
    );
    expect(screen.getByText('2 periods without data')).toBeVisible();
  });

  it('are counted in the singular, and not mentioned when there are none', () => {
    const view = panel(
      loaded({
        series: [
          {
            id: 'tenant',
            label: 'All repositories',
            points: [C('2026-08-01', 1), G('2026-08-02')],
          },
        ],
      }),
    );
    expect(screen.getByText('1 period without data')).toBeVisible();
    view.unmount();
    panel(loaded());
    expect(screen.queryByText(/without data/)).toBeNull();
  });
});

// @spec CHART-QUAL-004, CHART-COLOR-004
describe('partial data', () => {
  it('is explained in words beside the legend, only when present', () => {
    const view = panel(
      loaded({
        series: [
          {
            id: 'tenant',
            label: 'All repositories',
            points: [C('2026-08-01', 1), P('2026-08-02', 1)],
          },
        ],
      }),
    );
    expect(screen.getByText('Hollow / hatched = partial')).toBeVisible();
    view.unmount();
    panel(loaded());
    expect(screen.queryByText('Hollow / hatched = partial')).toBeNull();
  });
});

// @spec CHART-QUAL-006, CHART-QUAL-007
describe('the footer', () => {
  it('states how far the data goes and when it was computed', () => {
    panel(loaded({ dataThrough: '2026-08-04', asOf: '2026-08-05T03:12:09Z' }));
    expect(screen.getByText('Data through Aug 4, 2026')).toBeVisible();
    expect(
      screen.getByText(`Computed ${formatInstant('2026-08-05T03:12:09Z', 'en-US')}`),
    ).toBeVisible();
  });

  it('says nothing the API did not provide', () => {
    panel(loaded());
    expect(screen.queryByText(/Data through/)).toBeNull();
    expect(screen.queryByText(/Computed/)).toBeNull();
  });
});

// @spec CHART-QUAL-008
describe('a chart without flags', () => {
  it('carries no data-quality warning', () => {
    panel(loaded({ dataThrough: '2026-07-01' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/out of date|stale|partial/i)).toBeNull();
  });
});

// @spec CHART-INT-008
describe('the chart', () => {
  it('is drawn, labeled with its title, date range, and series', async () => {
    panel(
      loaded({
        series: [
          { id: 'tenant', label: 'All repositories', points: [C('2026-08-01', 1)] },
          { id: 'acme/api', label: 'acme/api', points: [C('2026-08-01', 2)] },
        ],
      }),
    );
    expect(
      screen.getByRole('figure', {
        name: 'PR Cycle Time, Aug 1 – 5, 2026: All repositories, acme/api',
      }),
    ).toBeVisible();
    await waitFor(() => {
      expect(plotly.current?.react).toHaveBeenCalled();
    });
  });
});

// @spec CHART-INT-007
describe('Show table', () => {
  it('shows the same data as a table, and hides it again', async () => {
    const user = userEvent.setup();
    panel(
      loaded({
        series: [
          {
            id: 'tenant',
            label: 'All repositories',
            points: [P('2026-08-01', 60), G('2026-08-02')],
          },
        ],
      }),
    );
    const toggle = screen.getByRole('button', { name: 'Show table' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('table')).toBeNull();

    await user.click(toggle);
    const table = screen.getByRole('table', { name: 'PR Cycle Time' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Period', 'All repositories']);
    const rows = within(table).getAllByRole('row').slice(1);
    expect(
      rows.map((row) => [...row.querySelectorAll('th, td')].map((cell) => cell.textContent)),
    ).toEqual([
      ['Aug 1, 2026', '1.0 h (partial)'],
      ['Aug 2, 2026', 'No data'],
    ]);
    expect(screen.getByRole('button', { name: 'Hide table' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );

    await user.click(screen.getByRole('button', { name: 'Hide table' }));
    expect(screen.queryByRole('table')).toBeNull();
  });
});
