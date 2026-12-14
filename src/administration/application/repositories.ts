import type { TenantSummary, TenantType } from '../../shared/domain/tenant';
import type { TenantId } from '../../shared/domain/tenantId';
import type { SourceSystemConfiguration, TenantConfiguration } from '../domain/configuration';
import type { SourceSystemId } from '../domain/sourceSystems';

export interface TenantConfigurationRepository {
  load(tenantId: TenantId): Promise<TenantConfiguration>;
  /** Replaces one source system's list, if it is still at `version`. */
  save(
    tenantId: TenantId,
    system: SourceSystemId,
    items: readonly string[],
    version: number,
  ): Promise<SourceSystemConfiguration>;
}

export interface TenantRepository {
  tenant(tenantId: TenantId): Promise<TenantSummary>;
  /** Every tenant, in the API's order. */
  list(): Promise<readonly TenantSummary[]>;
  create(name: string, type: TenantType): Promise<TenantSummary>;
}
