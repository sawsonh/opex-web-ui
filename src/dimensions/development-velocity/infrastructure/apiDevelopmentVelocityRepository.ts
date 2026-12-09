import { useMemo } from 'react';
import { useApiClient } from '../../../platform/api/apiClientContext';
import type { ApiClient } from '../../../platform/api/createApiClient';
import type {
  MetricData,
  MetricRequest,
  MetricSeriesData,
  Point,
  SourceItemData,
} from '../../../shared/charting';
import type { DevelopmentVelocityRepository } from '../application/developmentVelocityRepository';
import { developmentVelocityMetric, type DevelopmentVelocityMetric } from '../domain/metrics';
import type {
  DevelopmentVelocityPaths,
  MetricPointDto,
  MetricResponseDto,
  MetricSeriesDto,
  RepositoriesResponseDto,
} from './apiPaths';

/** A response that contradicts the metric's definition: a defect, never shown as data. */
export class MetricContractError extends Error {
  override readonly name = 'MetricContractError';
}

type MetricRoute = Exclude<
  keyof DevelopmentVelocityPaths,
  '/tenants/{tenantId}/development-velocity/repositories'
>;

const metricRoute = (metric: DevelopmentVelocityMetric): MetricRoute =>
  `/tenants/{tenantId}/development-velocity/${metric.id}`;

function pointOf(dto: MetricPointDto): Point {
  return dto.value === null
    ? { start: dto.start, end: dto.end, y: null }
    : {
        start: dto.start,
        end: dto.end,
        y: dto.value,
        partial: dto.partial,
        sampleSize: dto.sampleSize,
      };
}

function seriesOf(dto: MetricSeriesDto): MetricSeriesData {
  return {
    project: dto.project,
    dataThrough: dto.dataThrough,
    asOf: dto.asOf,
    summary: {
      value: dto.summary.value,
      sampleSize: dto.summary.sampleSize,
      changePercent: dto.summary.changePercent,
    },
    points: dto.points.map(pointOf),
  };
}

// @spec DV-API-002, DV-API-003
function metricDataOf(metric: DevelopmentVelocityMetric, dto: MetricResponseDto): MetricData {
  if (dto.metric.unit !== metric.apiUnit || dto.metric.betterDirection !== metric.betterDirection) {
    throw new MetricContractError(
      `${metric.id}: expected ${metric.apiUnit}/${String(metric.betterDirection)}, ` +
        `got ${dto.metric.unit}/${String(dto.metric.betterDirection)}`,
    );
  }
  return { range: dto.range, granularity: dto.granularity, series: dto.series.map(seriesOf) };
}

// @spec DV-API-004
function sourceItemsOf(dto: RepositoriesResponseDto): SourceItemData[] {
  return dto.items.map((item) => ({
    key: item.project,
    configured: item.configured,
    values: Object.fromEntries(
      item.metrics
        .filter((entry) => developmentVelocityMetric(entry.metric) !== undefined)
        .map((entry) => [entry.metric, { value: entry.value, sampleSize: entry.sampleSize }]),
    ),
  }));
}

/** Development Velocity over the API client. */
// @spec DV-API-001, DV-API-004
export function createDevelopmentVelocityRepository(
  api: ApiClient<DevelopmentVelocityPaths>,
): DevelopmentVelocityRepository {
  return {
    async metric(tenantId, metricId, request: MetricRequest) {
      const metric = developmentVelocityMetric(metricId);
      if (metric === undefined) throw new MetricContractError(`Unknown metric ${metricId}`);
      const query = {
        from: request.range.from,
        to: request.range.to,
        ...(request.granularity === null ? {} : { granularity: request.granularity }),
        ...(request.projects.length === 0 ? {} : { projects: request.projects.join(',') }),
      };
      const dto = await api.call(
        api.client.GET(metricRoute(metric), { params: { path: { tenantId }, query } }),
      );
      return metricDataOf(metric, dto);
    },
    async repositories(tenantId, range) {
      const dto = await api.call(
        api.client.GET('/tenants/{tenantId}/development-velocity/repositories', {
          params: { path: { tenantId }, query: { from: range.from, to: range.to } },
        }),
      );
      return sourceItemsOf(dto);
    },
  };
}

export function useDevelopmentVelocityRepository(): DevelopmentVelocityRepository {
  const api = useApiClient<DevelopmentVelocityPaths>();
  return useMemo(() => createDevelopmentVelocityRepository(api), [api]);
}
