import type { RouteObject } from 'react-router';
import { Layout } from './layout/Layout';
import { DemoPicker } from './pages/DemoPicker';
import { NotFound } from './pages/StatusPages';
import {
  DemoTenantRoute,
  FirstArea,
  GlobalAreaRoute,
  Home,
  PageRoute,
  TenantAreaRoute,
  TenantRoute,
} from './routes/routeElements';
import { ShellContext } from './shellContext';
import { MetricCatalogProvider, type ReportingAreaCatalog } from '../shared/charting';
import type { DemoTenant } from '../platform/api/createApiClient';
import type { TabSession } from '../platform/auth/tabSession';
import type { ProfileConfig } from '../platform/config/profileConfig';
import type { CalendarDate } from '../shared/domain/dateRange';
import type { TenantSummary } from '../shared/domain/tenant';
import type { UnsavedChanges } from '../shared/forms/unsavedChanges';
import type { TenantId } from '../shared/domain/tenantId';
import type { LastUsedTenant } from './activeTenant';
import type { AreaDescriptor, PageDescriptor } from './areaDescriptor';
import type { LoadedGateway } from './loadGateway';

/** Reads tenants; its adapter follows the API contract. */
export interface TenantDirectory {
  /** The administrator's list of every tenant. */
  allTenants(): Promise<readonly TenantSummary[]>;
  /** One tenant's details. */
  tenant(tenantId: TenantId): Promise<TenantSummary>;
}

export interface ShellDependencies {
  readonly config: ProfileConfig;
  readonly session: Pick<TabSession, 'viewer' | 'signOut' | 'signedIn'>;
  /** The sign-in adapter the sign-in pages use. */
  readonly signIn: LoadedGateway;
  readonly areas: readonly AreaDescriptor[];
  readonly pages: readonly PageDescriptor[];
  readonly demoTenants: () => Promise<readonly DemoTenant[]>;
  readonly tenants: TenantDirectory;
  readonly lastUsedTenant: LastUsedTenant;
  /** The user's local calendar date. */
  readonly today: () => CalendarDate;
  /** The forms on screen, for the unsaved-changes guard. */
  readonly unsavedChanges: UnsavedChanges;
  /** Where forms keep drafts: the tab's `sessionStorage`. */
  readonly draftStorage: Storage;
  /** Reloads the page, to pick up a new release. */
  readonly reload: () => void;
}

/** Every route, built from the area and page descriptors it is given and nothing else. */
// @spec SHELL-COMP-002
export function shellRoutes(dependencies: ShellDependencies): RouteObject[] {
  // @spec SHELL-COMP-006
  const catalog: readonly ReportingAreaCatalog[] = dependencies.areas.flatMap((area) =>
    area.reportingArea === undefined ? [] : [area.reportingArea],
  );
  const areaChildren: RouteObject[] = [
    { index: true, element: <FirstArea /> },
    { path: ':area', element: <TenantAreaRoute /> },
  ];
  return [
    {
      element: (
        <ShellContext value={dependencies}>
          <MetricCatalogProvider value={catalog}>
            <Layout />
          </MetricCatalogProvider>
        </ShellContext>
      ),
      children: [
        { index: true, element: <Home /> },
        { path: 'demo', element: <DemoPicker /> },
        { path: 'demo/:tenantId', element: <DemoTenantRoute />, children: areaChildren },
        { path: 't/:tenantId', element: <TenantRoute />, children: areaChildren },
        ...dependencies.pages.map((page) => ({
          path: page.path,
          element: <PageRoute page={page} />,
        })),
        ...dependencies.areas
          .filter((area) => area.scope === 'global')
          .map((area) => ({ path: area.path, element: <GlobalAreaRoute area={area} /> })),
        { path: '*', element: <NotFound /> },
      ],
    },
  ];
}
