import { useMemo } from 'react';
import { useApiClient } from '../../platform/api/apiClientContext';
import type { ApiClient } from '../../platform/api/createApiClient';
import type { TenantSummary } from '../../shared/domain/tenant';
import type { TenantConfigurationRepository, TenantRepository } from '../application/repositories';
import type { SourceItem, SourceSystemConfiguration } from '../domain/configuration';
import { SOURCE_SYSTEMS, type SourceSystemId } from '../domain/sourceSystems';
import type {
  AdministrationPaths,
  ConfigurationItemDto,
  SourceSystemSectionDto,
  TenantDto,
} from './apiPaths';

/** The administrator's tenant list is read this many tenants a page. */
export const TENANT_PAGE_SIZE = 100;

function itemOf(dto: ConfigurationItemDto): SourceItem {
  if (dto.collection === null) return { key: dto.key, collection: null };
  const run = dto.collection.latestRun;
  return {
    key: dto.key,
    collection: {
      latestStatus: run?.status ?? null,
      failureReason: run?.failure?.reason ?? null,
      collectedThrough: dto.collection.collectedThrough,
    },
  };
}

function sectionOf(system: SourceSystemId, dto: SourceSystemSectionDto): SourceSystemConfiguration {
  return { system, version: dto.version, items: dto.items.map(itemOf) };
}

function summaryOf(dto: TenantDto): TenantSummary {
  return { tenantId: dto.id, name: dto.name, type: dto.type };
}

/** Tenant configuration over the API client. */
// @spec ADMIN-SET-006, ADMIN-EDIT-001, ADMIN-EDIT-014
export function createTenantConfigurationRepository(
  api: ApiClient<AdministrationPaths>,
): TenantConfigurationRepository {
  return {
    async load(tenantId) {
      const dto = await api.call(
        api.client.GET('/tenants/{tenantId}/configuration', { params: { path: { tenantId } } }),
      );
      const entries = SOURCE_SYSTEMS.map(({ id }) => [id, sectionOf(id, dto[id])] as const);
      return Object.fromEntries(entries) as Record<SourceSystemId, SourceSystemConfiguration>;
    },
    async save(tenantId, system, items, version) {
      const dto = await api.call(
        api.client.PUT('/tenants/{tenantId}/configuration/{sourceSystem}', {
          params: { path: { tenantId, sourceSystem: system } },
          body: { items: [...items], version },
        }),
      );
      return sectionOf(system, dto);
    },
  };
}

/** Tenants over the API client. */
// @spec ADMIN-TEN-002, ADMIN-TEN-007, ADMIN-SET-003
export function createTenantRepository(api: ApiClient<AdministrationPaths>): TenantRepository {
  return {
    async tenant(tenantId) {
      const dto = await api.call(
        api.client.GET('/tenants/{tenantId}', { params: { path: { tenantId } } }),
      );
      return summaryOf(dto);
    },
    async list() {
      const tenants: TenantSummary[] = [];
      let cursor: string | null = null;
      do {
        const query: { limit: number; cursor?: string } =
          cursor === null ? { limit: TENANT_PAGE_SIZE } : { limit: TENANT_PAGE_SIZE, cursor };
        const page = await api.call(api.client.GET('/tenants', { params: { query } }));
        tenants.push(...page.items.map(summaryOf));
        cursor = page.nextCursor;
      } while (cursor !== null);
      return tenants;
    },
    async create(name, type) {
      const dto = await api.call(api.client.POST('/tenants', { body: { name, type } }));
      return summaryOf(dto);
    },
  };
}

export function useTenantConfigurationRepository(): TenantConfigurationRepository {
  const api = useApiClient<AdministrationPaths>();
  return useMemo(() => createTenantConfigurationRepository(api), [api]);
}

export function useTenantRepository(): TenantRepository {
  const api = useApiClient<AdministrationPaths>();
  return useMemo(() => createTenantRepository(api), [api]);
}
