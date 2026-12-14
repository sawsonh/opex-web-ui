import type { CalendarDate, DateRange } from '../../domain/dateRange';
import type { BetterDirection } from '../model/change';
import type { Point } from '../model/chartSpec';
import type { SampleNoun, Unit } from '../model/format';

export type Granularity = 'DAY' | 'WEEK' | 'MONTH';

export interface DimensionMetric {
  /** The API's route segment, e.g. `pr-cycle-time`. */
  readonly id: string;
  readonly label: string;
  readonly kind: 'line' | 'bar';
  /** Fixed per route by the API's contract. */
  readonly unit: Unit;
  readonly betterDirection: BetterDirection;
  readonly sampleNoun?: SampleNoun;
}

export interface MetricSummary {
  readonly value: number | null;
  readonly sampleSize: number | null;
  readonly changePercent: number | null;
}

export interface MetricSeriesData {
  /** `null` for the tenant's series. */
  readonly project: string | null;
  readonly dataThrough: CalendarDate | null;
  readonly asOf: string | null;
  readonly summary: MetricSummary;
  readonly points: readonly Point[];
}

/** One metric over time, as the API serves it for every reporting area. */
export interface MetricData {
  readonly range: DateRange;
  readonly granularity: Granularity;
  /** The tenant's series first, then one per requested source item, in request order. */
  readonly series: readonly MetricSeriesData[];
}

export interface MetricRequest {
  readonly range: DateRange;
  /** `null` lets the API choose. */
  readonly granularity: Granularity | null;
  readonly projects: readonly string[];
}

export interface SourceItemData {
  readonly key: string;
  readonly configured: boolean;
  /** Range values by metric id. */
  readonly values: Readonly<
    Record<string, { readonly value: number | null; readonly sampleSize: number | null }>
  >;
}
