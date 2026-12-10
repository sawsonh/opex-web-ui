import type { TenantType } from '../../shared/domain/tenant';

/** Tenant types in the order the New tenant form offers them, with their words. */
// @spec ADMIN-TEN-004
export const TENANT_TYPES: readonly {
  readonly type: TenantType;
  readonly label: string;
  readonly description?: string;
}[] = [
  { type: 'CUSTOMER', label: 'Customer' },
  { type: 'SANDBOX', label: 'Sandbox', description: 'Behaves like Customer; for testing.' },
  {
    type: 'DEMO',
    label: 'Demo',
    description: 'Its reporting data and insights are visible to anyone without signing in.',
  },
];

export function tenantTypeLabel(type: TenantType): string {
  return TENANT_TYPES.find((entry) => entry.type === type)?.label ?? type;
}

/** The API's limit on a tenant name, in code points after trimming. */
export const MAX_TENANT_NAME_LENGTH = 100;
