import type { TenantId } from './tenantId';

export type TenantType = 'DEMO' | 'CUSTOMER' | 'SANDBOX';

export interface TenantSummary {
  readonly tenantId: TenantId;
  readonly name: string;
  readonly type: TenantType;
}

/** The query-cache key of the administrator's tenant list; Tenant Administration invalidates it. */
export const TENANT_LIST_KEY = ['tenants', 'list'] as const;
