import type { PlotData } from 'plotly.js';
import { describe, expect, it } from 'vitest';
import type { ChartSpec, Point } from '../model/chartSpec';
import { formatValue } from '../model/format';
import { toFigure } from './figure';

const colorOf = (id: string) => (id === 'tenant' ? '#111111' : '#222222');

const C = (start: string, y: number, sampleSize: number | null = 14): Point => ({
  start,
  end: start,
  y,
  partial: false,
  sampleSize,
});
const P = (start: string, y: number): Point => ({
  start,
  end: start,
  y,
  partial: true,
  sampleSize: 2,
});
const G = (start: string): Point => ({ start, end: start, y: null });

function spec(kind: 'line' | 'bar', ...points: Point[][]): ChartSpec {
  return {
    title: 'PR Cycle Time',
    kind,
    unit: { kind: 'duration' },
    range: { from: '2026-08-01', to: '2026-08-05' },
    series: points.map((seriesPoints, index) =>
      index === 0
        ? { id: 'tenant', label: 'All repositories', points: seriesPoints }
        : { id: 'acme/api', label: 'acme/api', points: seriesPoints },
    ),
    asOf: null,
    dataThrough: null,
    sampleNoun: { one: 'pull request', other: 'pull requests' },
  };
}

const traces = (figure: ReturnType<typeof toFigure>) => figure.data as Partial<PlotData>[];
const legendTrace = (figure: ReturnType<typeof toFigure>, label: string) =>
  traces(figure).find((trace) => trace.name === label && trace.showlegend !== false);
const lineTraces = (figure: ReturnType<typeof toFigure>, group: string, dash: string) =>
  traces(figure).filter(
    (trace) => trace.legendgroup === group && trace.mode === 'lines' && trace.line?.dash === dash,
  );

const DAYS = ['2026-08-01', '2026-08-02', '2026-08-03', '2026-08-04', '2026-08-05'];

// @spec CHART-QUAL-001, CHART-QUAL-003
describe('a missing value', () => {
  const figure = toFigure(
    spec('line', [C(DAYS[0] ?? '', 60), G(DAYS[1] ?? ''), C(DAYS[2] ?? '', 90)]),
    colorOf,
    'en-US',
  );

  it('is a gap: null, never zero, and lines are not joined across it', () => {
    expect(legendTrace(figure, 'All repositories')?.y).toEqual([60, null, 90]);
    for (const trace of traces(figure)) {
      if (trace.mode?.includes('lines')) expect(trace.connectgaps).toBe(false);
      if (trace.yaxis !== 'y2') expect(trace.y).not.toContain(0);
    }
  });

  it('hovers as "No data for {period}" without a visible mark', () => {
    const gapTrace = traces(figure).find((trace) => trace.yaxis === 'y2');
    expect(gapTrace?.x).toEqual([DAYS[1]]);
    expect(gapTrace?.hovertemplate).toEqual([
      'All repositories: No data for Aug 2, 2026<extra></extra>',
    ]);
    expect(gapTrace?.marker?.opacity).toBe(0);
    expect(gapTrace?.showlegend).toBe(false);
    expect(figure.layout.yaxis2).toMatchObject({ overlaying: 'y', visible: false, range: [0, 1] });
  });

  it('leaves no bar', () => {
    const bars = toFigure(spec('bar', [C(DAYS[0] ?? '', 6), G(DAYS[1] ?? '')]), colorOf, 'en-US');
    expect(legendTrace(bars, 'All repositories')).toMatchObject({ type: 'bar', y: [6, null] });
  });
});

// @spec CHART-QUAL-004
describe('a partial value', () => {
  it('has a hollow marker, a dashed segment into it, and a solid line elsewhere', () => {
    const figure = toFigure(
      spec('line', [
        P(DAYS[0] ?? '', 30),
        C(DAYS[1] ?? '', 60),
        C(DAYS[2] ?? '', 90),
        P(DAYS[3] ?? '', 20),
      ]),
      colorOf,
      'en-US',
    );

    expect(legendTrace(figure, 'All repositories')?.marker?.symbol).toEqual([
      'circle-open',
      'circle',
      'circle',
      'circle-open',
    ]);
    const [solid] = lineTraces(figure, 'tenant', 'solid');
    expect(solid?.y).toEqual([null, 60, 90, null]);
    const [dashed] = lineTraces(figure, 'tenant', 'dash');
    expect(dashed?.x).toEqual([DAYS[0], DAYS[1], null, DAYS[2], DAYS[3]]);
    expect(dashed?.y).toEqual([30, 60, null, 90, 20]);
    expect(dashed?.hoverinfo).toBe('skip');
  });

  it('is a hatched bar', () => {
    const figure = toFigure(
      spec('bar', [C(DAYS[0] ?? '', 6), P(DAYS[1] ?? '', 2)]),
      colorOf,
      'en-US',
    );
    const marker = legendTrace(figure, 'All repositories')?.marker as
      { pattern?: { shape?: unknown } } | undefined;
    expect(marker?.pattern?.shape).toEqual(['', '/']);
  });

  it('says so in the hover', () => {
    const figure = toFigure(spec('line', [P(DAYS[0] ?? '', 30)]), colorOf, 'en-US');
    expect(legendTrace(figure, 'All repositories')?.hovertemplate).toEqual([
      'All repositories: 30.0 min<br>Aug 1, 2026<br>Partial — Aug 1, 2026 is not complete<br>based on 2 pull requests<extra></extra>',
    ]);
  });
});

// @spec CHART-QUAL-008
describe('a chart whose data has no flags', () => {
  it('marks nothing partial or missing', () => {
    const figure = toFigure(
      spec('line', [C(DAYS[0] ?? '', 30), C(DAYS[1] ?? '', 40)]),
      colorOf,
      'en-US',
    );
    expect(legendTrace(figure, 'All repositories')?.marker?.symbol).toEqual(['circle', 'circle']);
    expect(lineTraces(figure, 'tenant', 'dash')[0]?.x ?? []).toEqual([]);
    expect(traces(figure).find((trace) => trace.yaxis === 'y2')?.x ?? []).toEqual([]);
  });
});

// @spec CHART-FMT-003, CHART-FMT-005
describe('the hover', () => {
  it('gives the series, the formatted value, the period, and the sample size', () => {
    const figure = toFigure(
      spec('line', [
        { start: '2026-08-31', end: '2026-09-06', y: 192, partial: false, sampleSize: 1 },
      ]),
      colorOf,
      'en-US',
    );
    expect(legendTrace(figure, 'All repositories')?.hovertemplate).toEqual([
      'All repositories: 3.2 h<br>Aug 31 – Sep 6, 2026<br>based on 1 pull request<extra></extra>',
    ]);
  });

  it('leaves the sample size out when the API gives none', () => {
    const figure = toFigure(spec('line', [C(DAYS[0] ?? '', 30, null)]), colorOf, 'en-US');
    expect(legendTrace(figure, 'All repositories')?.hovertemplate).toEqual([
      'All repositories: 30.0 min<br>Aug 1, 2026<extra></extra>',
    ]);
  });
});

// @spec CHART-FMT-001
describe('the value axis', () => {
  it('labels its ticks in the metric’s unit', () => {
    const figure = toFigure(
      spec('line', [C(DAYS[0] ?? '', 30), C(DAYS[1] ?? '', 400)]),
      colorOf,
      'en-US',
    );
    const { tickvals, ticktext } = figure.layout.yaxis ?? {};
    expect(Array.isArray(tickvals) && tickvals.length).toBeGreaterThanOrEqual(3);
    (tickvals as number[]).forEach((tick, index) => {
      expect((ticktext as string[])[index]).toBe(formatValue(tick, { kind: 'duration' }, 'en-US'));
    });
    expect(Math.max(...(tickvals as number[]))).toBeGreaterThanOrEqual(400);
    expect(Math.min(...(tickvals as number[]))).toBe(0);
  });
});

// @spec CHART-FMT-004
describe('the time axis', () => {
  it('places buckets at their calendar start dates, unconverted', () => {
    const figure = toFigure(
      spec('line', [C('2026-08-01', 1), C('2026-08-02', 2)]),
      colorOf,
      'en-US',
    );
    expect(legendTrace(figure, 'All repositories')?.x).toEqual(['2026-08-01', '2026-08-02']);
    expect(figure.layout.xaxis).toMatchObject({ type: 'date' });
  });
});

// @spec CHART-INT-001, CHART-INT-002, CHART-INT-003
describe('interaction', () => {
  const figure = toFigure(spec('line', [C(DAYS[0] ?? '', 1)]), colorOf, 'en-US');

  it('hovers once per bucket', () => {
    expect(figure.layout.hovermode).toBe('x unified');
  });

  it('toggles a series from its legend entry and isolates it on double-click', () => {
    expect(figure.layout.legend).toMatchObject({
      itemclick: 'toggle',
      itemdoubleclick: 'toggleothers',
    });
  });

  it('zooms the time axis only', () => {
    expect(figure.layout.dragmode).toBe('zoom');
    expect(figure.layout.xaxis?.fixedrange).toBe(false);
    expect(figure.layout.yaxis?.fixedrange).toBe(true);
  });
});

// @spec CHART-INT-004
describe('the mode bar', () => {
  it('offers only Download PNG and Reset axes, with no logo', () => {
    const { config } = toFigure(spec('line', [C(DAYS[0] ?? '', 1)]), colorOf, 'en-US');
    expect(config).toMatchObject({
      displaylogo: false,
      responsive: true,
      modeBarButtons: [['toImage', 'resetScale2d']],
    });
  });
});

// @spec CHART-COLOR-001
describe('colors', () => {
  it('come from the page’s assignment, and each series’ traces share a legend group', () => {
    const figure = toFigure(
      spec('line', [C(DAYS[0] ?? '', 1)], [C(DAYS[0] ?? '', 2)]),
      colorOf,
      'en-US',
    );
    expect(legendTrace(figure, 'All repositories')?.marker?.color).toBe('#111111');
    expect(legendTrace(figure, 'acme/api')?.marker?.color).toBe('#222222');
    for (const trace of traces(figure)) {
      expect(['tenant', 'acme/api']).toContain(trace.legendgroup);
    }
  });
});
