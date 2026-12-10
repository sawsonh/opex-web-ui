import type { DimensionMetric, ReportingAreaCatalog } from '../../../shared/charting';

export type DevelopmentVelocityMetricId =
  | 'pr-cycle-time'
  | 'pr-time-to-first-engagement'
  | 'pr-first-engagement-to-merge'
  | 'pr-complexity'
  | 'pr-changed-files'
  | 'pr-complexity-comment-ratio';

/** The unit the API names for a metric; fixed per route. */
export type ApiUnit = 'MINUTES' | 'LINES' | 'FILES' | 'COMMENTS_PER_100_LINES';

export interface DevelopmentVelocityMetric extends DimensionMetric {
  readonly id: DevelopmentVelocityMetricId;
  /** The unit the API must report for this metric. */
  readonly apiUnit: ApiUnit;
}

const PRS = { one: 'pull request', other: 'pull requests' };
const ENGAGED = { one: 'engaged pull request', other: 'engaged pull requests' };

/** The dimension's metrics, in page order; ids are the API's route segments. */
// @spec DV-001, DV-002
export const DEVELOPMENT_VELOCITY_METRICS: readonly DevelopmentVelocityMetric[] = [
  {
    id: 'pr-cycle-time',
    label: 'PR Cycle Time (mean)',
    kind: 'line',
    unit: { kind: 'duration' },
    apiUnit: 'MINUTES',
    betterDirection: 'LOWER',
    sampleNoun: PRS,
  },
  {
    id: 'pr-time-to-first-engagement',
    label: 'Time to First Engagement (mean)',
    kind: 'line',
    unit: { kind: 'duration' },
    apiUnit: 'MINUTES',
    betterDirection: 'LOWER',
    sampleNoun: ENGAGED,
  },
  {
    id: 'pr-first-engagement-to-merge',
    label: 'First Engagement → Merge (mean)',
    kind: 'line',
    unit: { kind: 'duration' },
    apiUnit: 'MINUTES',
    betterDirection: 'LOWER',
    sampleNoun: ENGAGED,
  },
  {
    id: 'pr-complexity',
    label: 'PR Complexity: Lines Changed (mean)',
    kind: 'line',
    unit: { kind: 'number', label: 'lines' },
    apiUnit: 'LINES',
    betterDirection: 'LOWER',
    sampleNoun: PRS,
  },
  {
    id: 'pr-changed-files',
    label: 'PR Complexity: Files Changed (mean)',
    kind: 'line',
    unit: { kind: 'number', label: 'files' },
    apiUnit: 'FILES',
    betterDirection: 'LOWER',
    sampleNoun: PRS,
  },
  {
    id: 'pr-complexity-comment-ratio',
    label: 'Comments per 100 Lines',
    kind: 'line',
    unit: { kind: 'rate', label: 'comments per 100 lines' },
    apiUnit: 'COMMENTS_PER_100_LINES',
    betterDirection: null,
    sampleNoun: PRS,
  },
];

export function developmentVelocityMetric(id: string): DevelopmentVelocityMetric | undefined {
  return DEVELOPMENT_VELOCITY_METRICS.find((metric) => metric.id === id);
}

/** The dimension as Improvement names its metrics on tickets. */
// @spec DV-REG-003
export const DEVELOPMENT_VELOCITY_CATALOG: ReportingAreaCatalog = {
  area: 'development-velocity',
  title: 'Development Velocity',
  sourceItems: { path: 'repositories', label: 'Repository', all: 'All repositories' },
  metrics: DEVELOPMENT_VELOCITY_METRICS,
};
