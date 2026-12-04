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
export function can(_user: Viewer, _capability: Capability, _tenant?: TenantId): boolean {
  throw new Error('not implemented');
}
