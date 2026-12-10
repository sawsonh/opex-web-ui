/**
 * Stands in for the generated types of the tenant and tenant-configuration endpoints until the
 * OAS snapshot exists; transcribed from opex-web-api's tenant-configuration LLD. Delete it when
 * generation lands.
 */
export interface TenantDto {
  id: string;
  name: string;
  type: 'DEMO' | 'CUSTOMER' | 'SANDBOX';
  created: unknown;
}

export interface CollectionRunDto {
  id: string;
  sourceSystem: string;
  sourceUnit: string;
  periodStart: string;
  periodEnd: string;
  status: string;
  collectedAt: string | null;
  aggregatedAt: string | null;
  updatedAt: string | null;
  failure: { code: string; reason: string } | null;
}

export interface ConfigurationItemDto {
  key: string;
  collection: { latestRun: CollectionRunDto | null; collectedThrough: string | null } | null;
}

export interface SourceSystemSectionDto {
  items: ConfigurationItemDto[];
  version: number;
  updated: unknown;
}

export interface ConfigurationDto {
  github: SourceSystemSectionDto;
  sonarqube: SourceSystemSectionDto;
  jira: SourceSystemSectionDto;
  pagerduty: SourceSystemSectionDto;
}

interface Json<T> {
  headers: Record<string, unknown>;
  content: { 'application/json': T };
}

export interface AdministrationPaths {
  '/tenants': {
    get: {
      parameters: {
        query?: { limit?: number; cursor?: string };
        header?: never;
        path?: never;
        cookie?: never;
      };
      requestBody?: never;
      responses: { 200: Json<{ items: TenantDto[]; nextCursor: string | null }> };
    };
    post: {
      parameters: { query?: never; header?: never; path?: never; cookie?: never };
      requestBody: { content: { 'application/json': { name: string; type: TenantDto['type'] } } };
      responses: { 201: Json<TenantDto> };
    };
  };
  '/tenants/{tenantId}': {
    get: {
      parameters: { query?: never; header?: never; path: { tenantId: string }; cookie?: never };
      requestBody?: never;
      responses: { 200: Json<TenantDto> };
    };
  };
  '/tenants/{tenantId}/configuration': {
    get: {
      parameters: { query?: never; header?: never; path: { tenantId: string }; cookie?: never };
      requestBody?: never;
      responses: { 200: Json<ConfigurationDto> };
    };
  };
  '/tenants/{tenantId}/configuration/{sourceSystem}': {
    put: {
      parameters: {
        query?: never;
        header?: never;
        path: { tenantId: string; sourceSystem: string };
        cookie?: never;
      };
      requestBody: { content: { 'application/json': { items: string[]; version: number } } };
      responses: { 200: Json<SourceSystemSectionDto> };
    };
  };
}
