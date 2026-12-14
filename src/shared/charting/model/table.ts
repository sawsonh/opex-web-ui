import type { ChartSpec } from './chartSpec';
import { formatValue, periodName } from './format';

export interface ChartTable {
  /** Series labels, in the spec's order. */
  readonly columns: readonly string[];
  readonly rows: readonly { readonly period: string; readonly cells: readonly string[] }[];
}

/** The chart's data as text: a row per bucket, a column per series. */
// @spec CHART-INT-007
export function tableOf(spec: ChartSpec, locale: string): ChartTable {
  const buckets = new Map<string, { start: string; end: string }>();
  for (const series of spec.series) {
    for (const point of series.points) {
      if (!buckets.has(point.start)) buckets.set(point.start, point);
    }
  }
  const ordered = [...buckets.values()].sort((a, b) => a.start.localeCompare(b.start));
  return {
    columns: spec.series.map((series) => series.label),
    rows: ordered.map((bucket) => ({
      period: periodName(bucket.start, bucket.end, locale),
      cells: spec.series.map((series) => {
        const point = series.points.find((candidate) => candidate.start === bucket.start);
        if (point === undefined || point.y === null) return 'No data';
        const value = formatValue(point.y, spec.unit, locale);
        return point.partial ? `${value} (partial)` : value;
      }),
    })),
  };
}
