import type { Config, Data, Layout, PlotData } from 'plotly.js';
import type { ChartSpec, Point, Series } from '../model/chartSpec';
import type { ColorOf } from '../model/colors';
import { formatSampleSize, formatValue, periodName, type Unit } from '../model/format';

export interface Figure {
  readonly data: Data[];
  readonly layout: Partial<Layout>;
  readonly config: Partial<Config>;
}

type Trace = Partial<PlotData>;

/** Plotly reads hover text as pseudo-HTML with `%{…}` substitutions; series labels are data. */
function escapeHover(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/%\{/g, '%&#123;');
}

function hoverOf(series: Series, point: Point, spec: ChartSpec, locale: string): string {
  if (point.y === null) return '';
  const period = periodName(point.start, point.end, locale);
  const lines = [
    `${escapeHover(series.label)}: ${formatValue(point.y, spec.unit, locale)}`,
    period,
  ];
  if (point.partial) lines.push(`Partial — ${period} is not complete`);
  if (point.sampleSize !== null && spec.sampleNoun !== undefined) {
    lines.push(formatSampleSize(point.sampleSize, spec.sampleNoun, locale));
  }
  return `${lines.join('<br>')}<extra></extra>`;
}

const isPartial = (point: Point | undefined): boolean =>
  point !== undefined && point.y !== null && point.partial;

/** Solid where both ends are complete; dashed, as separate segments, into or out of a partial value. */
function lineTraces(series: Series, color: string): Trace[] {
  const { points } = series;
  const solidY = points.map((point) => (point.y !== null && !point.partial ? point.y : null));
  const dashedX: (string | null)[] = [];
  const dashedY: (number | null)[] = [];
  points.forEach((point, index) => {
    const previous = points[index - 1];
    if (previous === undefined || previous.y === null || point.y === null) return;
    if (!isPartial(previous) && !isPartial(point)) return;
    if (dashedX.length > 0) {
      dashedX.push(null);
      dashedY.push(null);
    }
    dashedX.push(previous.start, point.start);
    dashedY.push(previous.y, point.y);
  });
  const common: Trace = {
    type: 'scatter',
    mode: 'lines',
    legendgroup: series.id,
    showlegend: false,
    connectgaps: false,
    hoverinfo: 'skip',
  };
  return [
    {
      ...common,
      x: points.map((point) => point.start),
      y: solidY,
      line: { color, dash: 'solid' },
    },
    { ...common, x: dashedX, y: dashedY, line: { color, dash: 'dash' } },
  ];
}

/** Invisible points on a hidden axis, so a missing value still hovers. */
function gapTrace(series: Series, color: string, locale: string): Trace {
  const gaps = series.points.filter((point) => point.y === null);
  return {
    type: 'scatter',
    mode: 'markers',
    yaxis: 'y2',
    legendgroup: series.id,
    showlegend: false,
    x: gaps.map((point) => point.start),
    y: gaps.map(() => 0.5),
    marker: { color, opacity: 0 },
    hovertemplate: gaps.map(
      (point) =>
        `${escapeHover(series.label)}: No data for ${periodName(point.start, point.end, locale)}<extra></extra>`,
    ),
  };
}

/** The series' legend entry and its values: markers on a line chart, bars on a bar chart. */
function valueTrace(series: Series, spec: ChartSpec, color: string, locale: string): Trace {
  const common: Trace = {
    name: series.label,
    legendgroup: series.id,
    showlegend: true,
    x: series.points.map((point) => point.start),
    y: series.points.map((point) => point.y),
    hovertemplate: series.points.map((point) => hoverOf(series, point, spec, locale)),
  };
  if (spec.kind === 'bar') {
    // plotly.js's types predate bar patterns.
    const marker = {
      color,
      pattern: { shape: series.points.map((point) => (isPartial(point) ? '/' : '')) },
    } as Partial<PlotData['marker']>;
    return { ...common, type: 'bar', marker };
  }
  return {
    ...common,
    type: 'scatter',
    mode: 'markers',
    marker: {
      color,
      size: 7,
      symbol: series.points.map((point) => (isPartial(point) ? 'circle-open' : 'circle')),
    },
  };
}

const DURATION_STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 180, 360, 720, 1440];

/** The smallest step at least `raw`: 1, 2, 5 × 10ⁿ, or a whole clock unit for durations. */
function niceStep(raw: number, unit: Unit): number {
  if (unit.kind === 'duration') {
    const step = DURATION_STEPS.find((candidate) => candidate >= raw);
    if (step !== undefined) return step;
    return niceStep(raw / 1440, { kind: 'count' }) * 1440;
  }
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].find((multiple) => multiple * magnitude >= raw) ?? 10;
  return step * magnitude;
}

const TARGET_INTERVALS = 4;

function valueTicks(spec: ChartSpec): number[] {
  const values = spec.series.flatMap((series) =>
    series.points.flatMap((point) => (point.y === null ? [] : [point.y])),
  );
  const max = Math.max(0, ...values);
  const step = max > 0 ? niceStep(max / TARGET_INTERVALS, spec.unit) : 1;
  const intervals = Math.max(1, Math.ceil(max / step));
  return Array.from({ length: intervals + 1 }, (_, index) => index * step);
}

/** The Plotly traces, layout, and config that draw a spec by the charting conventions. */
// @spec CHART-QUAL-001, CHART-QUAL-003, CHART-QUAL-004, CHART-QUAL-008, CHART-FMT-001, CHART-FMT-003, CHART-FMT-004, CHART-INT-001, CHART-INT-002, CHART-INT-003, CHART-INT-004, CHART-COLOR-001
export function toFigure(spec: ChartSpec, colorOf: ColorOf, locale: string): Figure {
  const data: Trace[] = spec.series.flatMap((series) => {
    const color = colorOf(series.id);
    return [
      ...(spec.kind === 'line' ? lineTraces(series, color) : []),
      valueTrace(series, spec, color, locale),
      gapTrace(series, color, locale),
    ];
  });
  const ticks = valueTicks(spec);
  return {
    data,
    layout: {
      autosize: true,
      margin: { t: 8, r: 8, b: 40, l: 72 },
      hovermode: 'x unified',
      dragmode: 'zoom',
      barmode: 'group',
      showlegend: true,
      legend: { orientation: 'h', itemclick: 'toggle', itemdoubleclick: 'toggleothers' },
      xaxis: { type: 'date', fixedrange: false },
      yaxis: {
        fixedrange: true,
        tickmode: 'array',
        tickvals: ticks,
        ticktext: ticks.map((tick) => formatValue(tick, spec.unit, locale)),
        range: [0, ticks[ticks.length - 1] ?? 1],
      },
      yaxis2: { overlaying: 'y', visible: false, range: [0, 1], fixedrange: true },
    },
    config: {
      displaylogo: false,
      responsive: true,
      modeBarButtons: [['toImage', 'resetScale2d']],
    },
  };
}
