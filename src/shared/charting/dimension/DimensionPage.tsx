import { useQueries, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { DateRange } from '../../domain/dateRange';
import { useAreaContext } from '../../ui/areaContext';
import { DataFailure, type DataFailureState } from '../../ui/DataFailure';
import { TENANT_SERIES_ID, type ChartSpec } from '../model/chartSpec';
import { createColorAssigner } from '../model/colors';
import { periodName, type SampleNoun } from '../model/format';
import { ChartPanel, type ChartPanelState } from '../ui/ChartPanel';
import { OpenRcaTicket } from './OpenRcaTicket';
import type {
  DimensionMetric,
  Granularity,
  MetricData,
  MetricRequest,
  MetricSummary,
  SourceItemData,
} from './dimensionData';
import { knownCompared, readDimensionQuery, withCompare, withGranularity } from './dimensionQuery';
import { GranularityControl } from './GranularityControl';
import { MetricTiles } from './MetricTiles';
import { NoSourceItems } from './NoSourceItems';
import { SourceItemTable } from './SourceItemTable';

export interface DimensionPageProps {
  /** The dimension's route segment, e.g. `development-velocity`, for links to its metrics. */
  readonly area: string;
  /** The dimension's name, e.g. "Development Velocity". */
  readonly title: string;
  readonly metrics: readonly DimensionMetric[];
  readonly sourceItems: {
    /** The table's first column heading, e.g. "Repository". */
    readonly heading: string;
    readonly noun: SampleNoun;
    readonly defaultSort: { readonly metricId: string; readonly descending: boolean };
  };
  readonly loadMetric: (metricId: string, request: MetricRequest) => Promise<MetricData>;
  readonly loadSourceItems: (range: DateRange) => Promise<readonly SourceItemData[]>;
  readonly failureOf: (error: unknown) => DataFailureState | null;
}

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The panel's chart from its one response: the tenant's series, then each compared item's. */
function specOf(metric: DimensionMetric, data: MetricData, noun: SampleNoun): ChartSpec {
  const tenant = data.series.find((series) => series.project === null);
  return {
    title: metric.label,
    kind: metric.kind,
    unit: metric.unit,
    range: data.range,
    series: data.series.map((series) => ({
      id: series.project ?? TENANT_SERIES_ID,
      label: series.project ?? `All ${noun.other}`,
      points: series.points,
    })),
    asOf: tenant?.asOf ?? null,
    dataThrough: tenant?.dataThrough ?? null,
    ...(metric.sampleNoun === undefined ? {} : { sampleNoun: metric.sampleNoun }),
  };
}

/** A reporting dimension's page, built from the kit; see the Charting design. */
// @spec CHART-KIT-001, CHART-KIT-011, CHART-KIT-012, CHART-KIT-014, CHART-KIT-015, CHART-KIT-016, CHART-KIT-017
export function DimensionPage({
  area,
  title,
  metrics,
  sourceItems,
  loadMetric,
  loadSourceItems,
  failureOf,
}: DimensionPageProps) {
  const { tenantId, tenantName, range, may } = useAreaContext();
  const [searchParams, setSearchParams] = useSearchParams();
  const query = readDimensionQuery(searchParams);
  const [colorOf] = useState(createColorAssigner);
  const metricIds = metrics.map((metric) => metric.id);

  const list = useQuery({
    queryKey: ['dimension', 'source-items', tenantId, metricIds, range?.from, range?.to],
    queryFn: () => loadSourceItems(range as DateRange),
    enabled: range !== null,
  });

  // A comparison in the link waits for the list, so only items it contains are sent.
  const compared: readonly string[] | null =
    query.compare.length === 0
      ? []
      : list.data !== undefined
        ? knownCompared(query.compare, list.data)
        : list.isError
          ? []
          : null;

  const replaceSearch = (next: URLSearchParams) => {
    setSearchParams(next, { replace: true });
  };

  // Links are corrected silently: an unknown granularity, unknown or extra compared items.
  const correctCompare =
    compared !== null && list.data !== undefined && compared.join(',') !== query.compare.join(',');
  const correction =
    query.unknownGranularity || correctCompare
      ? withCompare(
          withGranularity(searchParams, query.granularity),
          correctCompare ? compared : query.compare,
        ).toString()
      : null;
  useEffect(() => {
    if (correction !== null) setSearchParams(new URLSearchParams(correction), { replace: true });
  }, [correction, setSearchParams]);

  const panels = useQueries({
    queries: metrics.map((metric) => {
      const request: MetricRequest | null =
        range === null || compared === null
          ? null
          : { range, granularity: query.granularity, projects: compared };
      return {
        queryKey: ['dimension', 'metric', tenantId, metric.id, request],
        queryFn: () => loadMetric(metric.id, request as MetricRequest),
        enabled: request !== null,
      };
    }),
  });

  const summaries = new Map<string, MetricSummary>();
  let usedGranularity: Granularity | null = null;
  metrics.forEach((metric, index) => {
    const data = panels[index]?.data;
    if (data === undefined) return;
    usedGranularity ??= data.granularity;
    const tenant = data.series.find((series) => series.project === null);
    if (tenant !== undefined) summaries.set(metric.id, tenant.summary);
  });

  const panelState = (index: number): ChartPanelState => {
    const panel = panels[index];
    const metric = metrics[index];
    if (panel?.data !== undefined && metric !== undefined) {
      return { status: 'loaded', spec: specOf(metric, panel.data, sourceItems.noun) };
    }
    if (panel?.isError === true && !panel.isFetching) {
      return {
        status: 'failed',
        failure: failureOf(panel.error),
        retry: () => void panel.refetch(),
      };
    }
    return { status: 'loading' };
  };

  const tableName = capitalized(sourceItems.noun.other);

  return (
    <div className="dimension-page">
      <h1>{title}</h1>
      <p className="dimension-page__title-line">
        {[tenantName, range && periodName(range.from, range.to, navigator.language)]
          .filter((part) => part !== null && part !== '')
          .join(' · ')}
      </p>
      <GranularityControl
        shown={query.granularity ?? usedGranularity}
        onChoose={(granularity) => {
          replaceSearch(withGranularity(searchParams, granularity));
        }}
      />
      <MetricTiles metrics={metrics} summaries={summaries} />
      {metrics.map((metric, index) => (
        <ChartPanel
          key={metric.id}
          title={metric.label}
          state={panelState(index)}
          colorOf={colorOf}
          action={
            may('writeImprovementTickets') ? (
              <OpenRcaTicket area={area} metricId={metric.id} label={metric.label} />
            ) : undefined
          }
        />
      ))}
      {list.data !== undefined ? (
        list.data.length === 0 ? (
          <NoSourceItems
            noun={sourceItems.noun.other}
            settingsFor={tenantId !== null && may('editTenantConfiguration') ? tenantId : null}
          />
        ) : (
          <SourceItemTable
            name={tableName}
            heading={sourceItems.heading}
            noun={sourceItems.noun.other}
            metrics={metrics}
            items={list.data}
            defaultSort={{
              column: { kind: 'metric', id: sourceItems.defaultSort.metricId },
              descending: sourceItems.defaultSort.descending,
            }}
            compared={compared ?? []}
            onCompareChange={(next) => {
              replaceSearch(withCompare(searchParams, next));
            }}
          />
        )
      ) : list.isError && !list.isFetching ? (
        (() => {
          const failure = failureOf(list.error);
          return failure === null ? null : (
            <DataFailure failure={failure} onRetry={() => void list.refetch()} />
          );
        })()
      ) : (
        <div role="status" aria-label={`Loading ${sourceItems.noun.other}`} />
      )}
    </div>
  );
}
