import type { TenantId } from '../../shared/domain/tenantId';
import type { UserContext } from './userContext';

export type Capability =
  | 'viewReporting'
  | 'viewInsights'
  | 'viewImprovement'
  | 'editTenantConfiguration'
  | 'requestInsightsRun'
  | 'giveAnomalyFeedback'
  | 'writeImprovementTickets'
  | 'readAccessRequests'
  | 'manageTenants'
  | 'submitAccessRequest';

export interface DemoVisitor {
  /** The tenant in the current `/demo/{tenantId}` route; `null` on `/demo` itself. */
  readonly demoTenant: TenantId | null;
}

/** Who is looking at the page; `null` is a visitor who is neither signed in nor in the demo. */
export type Viewer = UserContext | DemoVisitor | null;

/** Decides what to show. The API enforces. */
// @spec AUTH-CAP-001, AUTH-CAP-002, AUTH-CAP-003, AUTH-CAP-004, AUTH-CAP-005
export function can(user: Viewer, capability: Capability, tenant?: TenantId): boolean {
  switch (capability) {
    case 'submitAccessRequest':
      return true;
    case 'readAccessRequests':
    case 'manageTenants':
      return user !== null && 'role' in user && user.role === 'opex-admin';
    case 'viewReporting':
    case 'viewInsights':
      if (user !== null && 'demoTenant' in user) {
        return tenant !== undefined && user.demoTenant === tenant;
      }
      return actsOn(user, tenant);
    case 'viewImprovement':
    case 'editTenantConfiguration':
    case 'requestInsightsRun':
    case 'giveAnomalyFeedback':
    case 'writeImprovementTickets':
      return actsOn(user, tenant);
  }
}

/** Whether a signed-in user with a role has this tenant. */
function actsOn(user: Viewer, tenant: TenantId | undefined): boolean {
  if (tenant === undefined || user === null || 'demoTenant' in user || user.role === null) {
    return false;
  }
  return user.tenants.kind === 'all' || user.tenants.tenants.includes(tenant);
}
