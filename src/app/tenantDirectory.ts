import type { ApiClient } from '../platform/api/createApiClient';
import type { TenantSummary } from '../shared/domain/tenant';
import type { TenantDirectory } from './shell';
import type { TenantDto, TenantPaths } from './tenantApiPaths';

const PAGE_SIZE = 100;

function summaryOf(tenant: TenantDto): TenantSummary {
  return { tenantId: tenant.id, name: tenant.name, type: tenant.type };
}

/** The shell's tenant reads over `GET /v1/tenants` and `GET /v1/tenants/{tenantId}`. */
// @spec SHELL-TENANT-012
export function apiTenantDirectory(api: ApiClient<TenantPaths>): TenantDirectory {
  return {
    async allTenants() {
      const tenants: TenantSummary[] = [];
      let cursor: string | null = null;
      do {
        const query: { limit: number; cursor?: string } =
          cursor === null ? { limit: PAGE_SIZE } : { limit: PAGE_SIZE, cursor };
        const page = await api.call(api.client.GET('/tenants', { params: { query } }));
        tenants.push(...page.items.map(summaryOf));
        cursor = page.nextCursor;
      } while (cursor !== null);
      return tenants;
    },
    async tenant(tenantId) {
      const tenant = await api.call(
        api.client.GET('/tenants/{tenantId}', { params: { path: { tenantId } } }),
      );
      return summaryOf(tenant);
    },
  };
}
