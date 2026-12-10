import { formatSampleSize, formatValue } from '../model/format';
import { ChangeIndicatorView } from '../ui/ChangeIndicatorView';
import type { DimensionMetric, MetricSummary } from './dimensionData';

export interface MetricTilesProps {
  readonly metrics: readonly DimensionMetric[];
  /** The tenant series' summary per metric id; absent while loading or after a failure. */
  readonly summaries: ReadonlyMap<string, MetricSummary>;
}

/** One tile per metric, always the tenant's values. */
// @spec CHART-KIT-002, CHART-KIT-003
export function MetricTiles({ metrics, summaries }: MetricTilesProps) {
  const locale = navigator.language;
  return (
    <section aria-label="Summary" className="metric-tiles">
      {metrics.map((metric) => {
        const summary = summaries.get(metric.id);
        return (
          <div
            key={metric.id}
            role="group"
            aria-label={metric.label}
            aria-busy={summary === undefined}
            className="metric-tile"
          >
            <p className="metric-tile__label">{metric.label}</p>
            <p className="metric-tile__value">
              {summary?.value === null || summary?.value === undefined
                ? '—'
                : formatValue(summary.value, metric.unit, locale)}
            </p>
            {summary?.value !== null &&
              summary?.sampleSize !== null &&
              summary?.sampleSize !== undefined &&
              metric.sampleNoun !== undefined && (
                <p>{formatSampleSize(summary.sampleSize, metric.sampleNoun, locale)}</p>
              )}
            {summary?.value !== null &&
              summary?.changePercent !== null &&
              summary?.changePercent !== undefined && (
                <ChangeIndicatorView
                  changePercent={summary.changePercent}
                  direction={metric.betterDirection}
                />
              )}
          </div>
        );
      })}
    </section>
  );
}
