import type { DimensionMetric, ReportingAreaCatalog } from '../../shared/charting';
import type { Goal, TicketMetric } from './ticket';

export interface CatalogMetric {
  readonly area: ReportingAreaCatalog;
  readonly metric: DimensionMetric;
}

/** The catalog's entry for a ticket metric's area and metric id, if it has one. */
// @spec DMAIC-CAT-001, DMAIC-CAT-002
export function findMetric(
  catalog: readonly ReportingAreaCatalog[],
  area: string,
  metric: string,
): CatalogMetric | undefined {
  const entry = catalog.find((candidate) => candidate.area === area);
  const found = entry?.metrics.find((candidate) => candidate.id === metric);
  return entry && found ? { area: entry, metric: found } : undefined;
}

/** "PR Cycle Time (mean) · acme/api", with the area's "all" label for the whole tenant. */
export function metricInWords(
  catalog: readonly ReportingAreaCatalog[],
  metric: TicketMetric,
): string {
  const found = findMetric(catalog, metric.area, metric.metric);
  if (found === undefined) {
    const name = `${metric.area} / ${metric.metric}`;
    return metric.project === null ? name : `${name} · ${metric.project}`;
  }
  return `${found.metric.label} · ${metric.project ?? found.area.sourceItems.all}`;
}

/** The goal a metric's better direction implies, as the API defaults it. */
// @spec DMAIC-CAT-006
export function defaultGoal(betterDirection: DimensionMetric['betterDirection']): Goal | null {
  if (betterDirection === 'LOWER') return 'DECREASE';
  if (betterDirection === 'HIGHER') return 'INCREASE';
  return null;
}
