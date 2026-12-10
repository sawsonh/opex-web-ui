import type { CalendarDate, DateRange } from '../../domain/dateRange';
import type { SampleNoun, Unit } from './format';

/** One API bucket, clipped to the range: a value, or nothing to compute. */
export type Point =
  | {
      readonly start: CalendarDate;
      readonly end: CalendarDate;
      readonly y: number;
      readonly partial: boolean;
      readonly sampleSize: number | null;
    }
  | { readonly start: CalendarDate; readonly end: CalendarDate; readonly y: null };

export interface Series {
  /** Stable: `TENANT_SERIES_ID` or the source item's key; drives color. */
  readonly id: string;
  readonly label: string;
  readonly points: readonly Point[];
}

/** What a chart shows, free of Plotly, React, and the DOM. */
// @spec CHART-MODEL-001
export interface ChartSpec {
  readonly title: string;
  readonly kind: 'line' | 'bar';
  readonly unit: Unit;
  readonly range: DateRange;
  readonly series: readonly Series[];
  /** The tenant series' `asOf`, an instant. */
  readonly asOf: string | null;
  readonly dataThrough: CalendarDate | null;
  readonly sampleNoun?: SampleNoun;
}

export const TENANT_SERIES_ID = 'tenant';

/** The number of buckets in which any series has no data. */
// @spec CHART-QUAL-002
export function periodsWithoutData(spec: ChartSpec): number {
  const starts = new Set<CalendarDate>();
  for (const series of spec.series) {
    for (const point of series.points) {
      if (point.y === null) starts.add(point.start);
    }
  }
  return starts.size;
}

/** Whether any series has a value anywhere. */
// @spec CHART-QUAL-005
export function hasData(spec: ChartSpec): boolean {
  return spec.series.some((series) => series.points.some((point) => point.y !== null));
}

// @spec CHART-QUAL-004
export function hasPartial(spec: ChartSpec): boolean {
  return spec.series.some((series) =>
    series.points.some((point) => point.y !== null && point.partial),
  );
}
