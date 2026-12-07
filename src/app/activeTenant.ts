import { isTenantId, type TenantId } from '../shared/domain/tenantId';

/** In `localStorage`; deliberately outside the session's keys, so sign-out keeps it. */
export const LAST_TENANT_KEY = 'opex:last-tenant';

export interface LastUsedTenant {
  read(): TenantId | null;
  write(tenantId: TenantId): void;
}

/** The tenant to open on arriving home. */
// @spec SHELL-TENANT-010
export function defaultTenant(
  choices: readonly TenantId[],
  lastUsed: TenantId | null,
): TenantId | null {
  if (lastUsed !== null && choices.includes(lastUsed)) return lastUsed;
  return choices[0] ?? null;
}

/** A per-browser convenience: losing it only changes the default tenant. */
// @spec SHELL-TENANT-010, SHELL-TENANT-011
export function lastUsedTenant(storage: () => Storage): LastUsedTenant {
  return {
    read() {
      try {
        const value = storage().getItem(LAST_TENANT_KEY);
        return isTenantId(value) ? value : null;
      } catch {
        return null;
      }
    },
    write(tenantId) {
      try {
        storage().setItem(LAST_TENANT_KEY, tenantId);
      } catch {
        // Private browsing or a full quota: keep going without remembering.
      }
    },
  };
}
