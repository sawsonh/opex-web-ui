import { ApiError } from '../platform/api/apiError';
import type { TenantDirectory } from './shell';

/**
 * Stands in until opex-web-api's contract names the tenant-list and tenant-details endpoints:
 * editors see tenant ids instead of names, and the administrator's tenant routes show the
 * "Couldn't load this data" failure. The global administrator areas keep working.
 */
export const tenantDirectoryPendingContract: TenantDirectory = {
  allTenants: () => Promise.reject(new ApiError('server')),
  tenant: () => Promise.reject(new ApiError('server')),
};
