import { vi } from 'vitest';
import type {
  DimensionMetric,
  MetricData,
  MetricRequest,
  SourceItemData,
} from '../shared/charting';
import { DimensionPage } from '../shared/charting';
import type { Point } from '../shared/charting/model/chartSpec';
import type { CalendarDate, DateRange } from '../shared/domain/dateRange';

const PRS = { one: 'pull request', other: 'pull requests' };

export const METRICS: readonly DimensionMetric[] = [
  {
    id: 'pr-cycle-time',
    label: 'PR Cycle Time',
    kind: 'line',
    unit: { kind: 'duration' },
    betterDirection: 'LOWER',
    sampleNoun: PRS,
  },
  {
    id: 'pr-complexity',
    label: 'PR Complexity',
    kind: 'bar',
    unit: { kind: 'number', label: 'lines' },
    betterDirection: null,
    sampleNoun: PRS,
  },
];

export const ITEMS: readonly SourceItemData[] = [
  item('acme/api', 640.5, 120),
  item('acme/web', 1800, 80.25),
  item('acme/old', null, 300, false),
  item('acme/empty', null, null),
  item('acme/ios', 30, 10),
  item('acme/android', 90, 12),
  item('acme/infra', 200, 40),
];

function item(
  key: string,
  cycle: number | null,
  complexity: number | null,
  configured = true,
): SourceItemData {
  return {
    key,
    configured,
    values: {
      'pr-cycle-time': { value: cycle, sampleSize: cycle === null ? null : 10 },
      'pr-complexity': { value: complexity, sampleSize: complexity === null ? null : 10 },
    },
  };
}

function days(range: DateRange): CalendarDate[] {
  const result: CalendarDate[] = [];
  for (
    let day = new Date(`${range.from}T00:00:00Z`);
    day <= new Date(`${range.to}T00:00:00Z`);
    day.setUTCDate(day.getUTCDate() + 1)
  ) {
    result.push(day.toISOString().slice(0, 10));
  }
  return result;
}

/** A metric response like the API's: daily buckets, the tenant first, then each project. */
export function metricData(metricId: string, request: MetricRequest): MetricData {
  const base = metricId === 'pr-cycle-time' ? 192 : 180;
  const points = (offset: number): Point[] =>
    days(request.range).map((day, index) => ({
      start: day,
      end: day,
      y: base + offset + index,
      partial: false,
      sampleSize: 14,
    }));
  return {
    range: request.range,
    granularity: request.granularity ?? 'DAY',
    series: [null, ...request.projects].map((project, index) => ({
      project,
      dataThrough: request.range.to,
      asOf: null,
      summary:
        project === null
          ? {
              value: base,
              sampleSize: 143,
              changePercent: metricId === 'pr-cycle-time' ? -9.83 : 12.5,
            }
          : { value: base + index, sampleSize: 3, changePercent: null },
      points: points(index * 10),
    })),
  };
}

export interface DimensionFixtureOptions {
  readonly loadMetric?: (metricId: string, request: MetricRequest) => Promise<MetricData>;
  readonly loadSourceItems?: (range: DateRange) => Promise<readonly SourceItemData[]>;
}

/** A dimension page over fake loaders, for testing the kit through the shell. */
export function dimensionFixture(options: DimensionFixtureOptions = {}) {
  const loadMetric = vi.fn(
    options.loadMetric ??
      ((metricId: string, request: MetricRequest) =>
        Promise.resolve(metricData(metricId, request))),
  );
  const loadSourceItems = vi.fn(options.loadSourceItems ?? (() => Promise.resolve(ITEMS)));
  function Page() {
    return (
      <DimensionPage
        area="code-quality"
        title="Code Quality"
        metrics={METRICS}
        sourceItems={{
          heading: 'Repository',
          noun: { one: 'repository', other: 'repositories' },
          defaultSort: { metricId: 'pr-cycle-time', descending: true },
        }}
        loadMetric={loadMetric}
        loadSourceItems={loadSourceItems}
        failureOf={() => ({ kind: 'unavailable' })}
      />
    );
  }
  return { Page, loadMetric, loadSourceItems };
}
