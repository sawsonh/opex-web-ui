import type { RouteObject } from 'react-router';
import type { DemoTenant } from '../platform/api/createApiClient';
import type { TabSession } from '../platform/auth/tabSession';
import type { ProfileConfig } from '../platform/config/profileConfig';
import type { CalendarDate } from '../shared/domain/dateRange';
import type { TenantSummary } from '../shared/domain/tenant';
import type { TenantId } from '../shared/domain/tenantId';
import type { LastUsedTenant } from './activeTenant';
import type { AreaDescriptor, PageDescriptor } from './areaDescriptor';

/** Reads tenants; its adapter follows the API contract. */
export interface TenantDirectory {
  /** The administrator's list of every tenant. */
  allTenants(): Promise<readonly TenantSummary[]>;
  /** One tenant's details. */
  tenant(tenantId: TenantId): Promise<TenantSummary>;
}

export interface ShellDependencies {
  readonly config: ProfileConfig;
  readonly session: Pick<TabSession, 'viewer' | 'signOut'>;
  readonly areas: readonly AreaDescriptor[];
  readonly pages: readonly PageDescriptor[];
  readonly demoTenants: () => Promise<readonly DemoTenant[]>;
  readonly tenants: TenantDirectory;
  readonly lastUsedTenant: LastUsedTenant;
  /** The user's local calendar date. */
  readonly today: () => CalendarDate;
  /** Reloads the page, to pick up a new release. */
  readonly reload: () => void;
}

export function shellRoutes(_dependencies: ShellDependencies): RouteObject[] {
  throw new Error('Not implemented');
}
