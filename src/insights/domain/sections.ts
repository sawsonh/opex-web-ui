import type { Report } from './report';

export interface InsightsSection {
  readonly key: string;
  readonly title: string;
  /** The label of scope `combined`. */
  readonly combinedScope: string;
  /** Metric identifier → title. */
  readonly metrics: Readonly<Record<string, string>>;
}

/** The sections the UI knows, in the order reports show them. */
// @spec INS-READ-011
export const INSIGHTS_SECTIONS: readonly InsightsSection[] = [
  {
    key: 'development_velocity',
    title: 'Development Velocity',
    combinedScope: 'All repositories',
    metrics: { totalCycleTimeMinutes: 'PR Cycle Time' },
  },
];

const sectionOf = (key: string) => INSIGHTS_SECTIONS.find((section) => section.key === key);

export function sectionTitle(key: string): string {
  const known = sectionOf(key);
  if (known !== undefined) return known.title;
  const words = key.replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function scopeLabel(sectionKey: string, scope: string): string {
  if (scope !== 'combined') return scope;
  return sectionOf(sectionKey)?.combinedScope ?? 'Combined';
}

export function metricTitle(sectionKey: string, metric: string): string {
  return sectionOf(sectionKey)?.metrics[metric] ?? metric;
}

/** The report's section keys, in the order they're shown. */
// @spec INS-READ-005
export function reportSectionKeys(report: Report): string[] {
  const present = new Set([
    ...(report.metricSections ?? []),
    ...Object.keys(report.anomalies ?? {}),
    ...Object.keys(report.summary?.sections ?? {}),
  ]);
  const known = INSIGHTS_SECTIONS.map(({ key }) => key).filter((key) => present.has(key));
  const unknown = [...present].filter((key) => sectionOf(key) === undefined).sort();
  return [...known, ...unknown];
}
