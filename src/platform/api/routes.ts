/** OAS path templates, relative to the `/v1` base path. */
export const ACCESS_REQUESTS_PATH = '/access-requests';
export const DEMO_TENANTS_PATH = '/demo-tenants';

/**
 * Reporting-dimension and insights read routes that demo visitors may call. Each dimension
 * adds its routes here in the same change that adds the dimension.
 */
// @spec DV-REG-002, INS-AREA-002
export const DEMO_READ_ROUTES: readonly string[] = [
  '/tenants/{tenantId}/development-velocity/pr-cycle-time',
  '/tenants/{tenantId}/development-velocity/pr-time-to-first-engagement',
  '/tenants/{tenantId}/development-velocity/pr-first-engagement-to-merge',
  '/tenants/{tenantId}/development-velocity/pr-complexity',
  '/tenants/{tenantId}/development-velocity/pr-changed-files',
  '/tenants/{tenantId}/development-velocity/pr-complexity-comment-ratio',
  '/tenants/{tenantId}/development-velocity/repositories',
  '/tenants/{tenantId}/insights/reports',
  '/tenants/{tenantId}/insights/reports/{reportId}',
];
