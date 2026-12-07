import type { TenantId } from './tenantId';

export type TenantType = 'DEMO' | 'CUSTOMER' | 'SANDBOX';

export interface TenantSummary {
  readonly tenantId: TenantId;
  readonly name: string;
  readonly type: TenantType;
}
