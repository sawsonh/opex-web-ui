/**
 * Stands in for the generated types of the Development Velocity endpoints until the OAS snapshot
 * exists; transcribed from opex-web-api's api-conventions (Reporting-area metrics) and
 * development-velocity LLDs. Delete it when generation lands.
 */
export type GranularityDto = 'DAY' | 'WEEK' | 'MONTH';

export interface RangeDto {
  from: string;
  to: string;
}

export interface MetricPointDto {
  start: string;
  end: string;
  value: number | null;
  sampleSize: number | null;
  partial: boolean;
}

export interface MetricSeriesDto {
  project: string | null;
  dataThrough: string | null;
  asOf: string | null;
  summary: {
    value: number | null;
    sampleSize: number | null;
    previousValue: number | null;
    changePercent: number | null;
  };
  points: MetricPointDto[];
}

export interface MetricResponseDto {
  range: RangeDto;
  granularity: GranularityDto;
  metric: {
    unit: string;
    statistic: string;
    betterDirection: 'HIGHER' | 'LOWER' | null;
  };
  series: MetricSeriesDto[];
}

export interface RepositoriesResponseDto {
  range: RangeDto;
  items: {
    project: string;
    configured: boolean;
    dataThrough: string | null;
    metrics: { metric: string; value: number | null; sampleSize: number | null }[];
  }[];
  nextCursor: string | null;
}

interface Json<T> {
  headers: Record<string, unknown>;
  content: { 'application/json': T };
}

interface Get<Query, Response> {
  get: {
    parameters: {
      query: Query;
      header?: never;
      path: { tenantId: string };
      cookie?: never;
    };
    requestBody?: never;
    responses: { 200: Json<Response> };
  };
}

type MetricGet = Get<
  { from: string; to: string; granularity?: GranularityDto; projects?: string },
  MetricResponseDto
>;

export interface DevelopmentVelocityPaths {
  '/tenants/{tenantId}/development-velocity/pr-cycle-time': MetricGet;
  '/tenants/{tenantId}/development-velocity/pr-time-to-first-engagement': MetricGet;
  '/tenants/{tenantId}/development-velocity/pr-first-engagement-to-merge': MetricGet;
  '/tenants/{tenantId}/development-velocity/pr-complexity': MetricGet;
  '/tenants/{tenantId}/development-velocity/pr-changed-files': MetricGet;
  '/tenants/{tenantId}/development-velocity/pr-complexity-comment-ratio': MetricGet;
  '/tenants/{tenantId}/development-velocity/repositories': Get<
    { from: string; to: string },
    RepositoriesResponseDto
  >;
}
