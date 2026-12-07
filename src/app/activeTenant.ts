import type { TenantId } from '../shared/domain/tenantId';

export const LAST_TENANT_KEY = 'opex:last-tenant';

export interface LastUsedTenant {
  read(): TenantId | null;
  write(tenantId: TenantId): void;
}

export function defaultTenant(
  _choices: readonly TenantId[],
  _lastUsed: TenantId | null,
): TenantId | null {
  throw new Error('Not implemented');
}

export function lastUsedTenant(_storage: () => Storage): LastUsedTenant {
  throw new Error('Not implemented');
}
