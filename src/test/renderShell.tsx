import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentType } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { onTestFinished, vi } from 'vitest';
import type { AreaDescriptor, PageDescriptor } from '../app/areaDescriptor';
import type { LoadedGateway } from '../app/loadGateway';
import { routerTarget } from '../app/routerNavigation';
import { shellRoutes, type ShellDependencies, type TenantDirectory } from '../app/shell';
import { ApiClientProvider } from '../platform/api/apiClientContext';
import { createApiClient, type DemoTenant } from '../platform/api/createApiClient';
import type { AuthGateway } from '../platform/auth/cognitoGateway';
import type { LocalGateway } from '../platform/auth/localGateway';
import { createTabSession } from '../platform/auth/tabSession';
import type { UserContext } from '../platform/auth/userContext';
import type { Profile, ProfileConfig } from '../platform/config/profileConfig';
import type { CalendarDate } from '../shared/domain/dateRange';
import type { TenantSummary } from '../shared/domain/tenant';
import { createUnsavedChanges } from '../shared/forms';
import type { TenantId } from '../shared/domain/tenantId';
import { useAreaContext } from '../shared/ui/areaContext';
import { memoryStorage } from './memoryStorage';

export {
  ACCESS_REQUESTS_AREA,
  DEVELOPMENT_VELOCITY_AREA,
  IMPROVEMENT_AREA,
  INSIGHTS_AREA,
  REQUEST_ACCESS_PAGE,
  SETTINGS_AREA,
  TENANTS_AREA,
} from '../app/areas';

/** The origin the harness's API client sends to: requests go to `${TEST_ORIGIN}/v1/…`. */
export const TEST_ORIGIN = 'http://localhost';

export const TENANT_A = 'aaaaaaaaaaaaaaaaaaaaaaaa';
export const TENANT_B = 'bbbbbbbbbbbbbbbbbbbbbbbb';
export const TENANT_C = 'cccccccccccccccccccccccc';
export const DEMO_D = 'dddddddddddddddddddddddd';
export const DEMO_E = 'eeeeeeeeeeeeeeeeeeeeeeee';

export const ACME: TenantSummary = { tenantId: TENANT_A, name: 'Acme Payments', type: 'CUSTOMER' };
export const BETA: TenantSummary = { tenantId: TENANT_B, name: 'Beta Search', type: 'CUSTOMER' };
export const CARGO: TenantSummary = { tenantId: TENANT_C, name: 'Cargo Sandbox', type: 'SANDBOX' };
export const SHOP: TenantSummary = { tenantId: DEMO_D, name: 'Demo Shop', type: 'DEMO' };

/** Every tenant, as the administrator's tenant list returns them. */
export const TENANTS: readonly TenantSummary[] = [ACME, BETA, CARGO, SHOP];

export const DEMO_SHOP: DemoTenant = { tenantId: DEMO_D, name: 'Demo Shop' };
export const DEMO_TENANTS: readonly DemoTenant[] = [
  DEMO_SHOP,
  { tenantId: DEMO_E, name: 'Example Bank' },
];

export function editor(tenants: readonly TenantId[] = [TENANT_A, TENANT_B]): UserContext {
  return {
    pool: 'main',
    userId: 'user-editor',
    email: 'ed@example.com',
    role: 'opex-editor',
    tenants: { kind: 'listed', tenants },
  };
}

export const NO_ROLE: UserContext = {
  pool: 'main',
  userId: 'user-new',
  email: 'new@example.com',
  role: null,
  tenants: { kind: 'listed', tenants: [] },
};

export const ADMIN: UserContext = {
  pool: 'admin',
  userId: 'user-admin',
  email: 'admin@example.com',
  role: 'opex-admin',
  tenants: { kind: 'all' },
};

/** An area component that shows what the shell gives it. */
function areaShowing(label: string): ComponentType {
  return function Area() {
    const { tenantId, range } = useAreaContext();
    return (
      <>
        <h1>{label}</h1>
        <p>tenant: {tenantId ?? 'none'}</p>
        <p>range: {range ? `${range.from} to ${range.to}` : 'none'}</p>
      </>
    );
  };
}

function area(
  descriptor: Omit<AreaDescriptor, 'load'> & { component?: ComponentType },
): AreaDescriptor {
  const component = descriptor.component ?? areaShowing(descriptor.label);
  return { ...descriptor, load: vi.fn(() => Promise.resolve({ default: component })) };
}

/**
 * Areas like the real registry's: tenant dimensions, insights, settings, and two global ones.
 * `components` replaces an area's stand-in component, by area id.
 */
export function testAreas(
  components: Readonly<Record<string, ComponentType>> = {},
): AreaDescriptor[] {
  const withComponent = (descriptor: Omit<AreaDescriptor, 'load'>) => {
    const component = components[descriptor.id];
    return area(component ? { ...descriptor, component } : descriptor);
  };
  return [
    withComponent({
      id: 'code-quality',
      group: 'dimensions',
      label: 'Code Quality',
      scope: 'tenant',
      path: 'code-quality',
      capability: 'viewReporting',
      availableInDemo: true,
      usesDateRange: true,
    }),
    withComponent({
      id: 'insights',
      group: 'insights',
      label: 'Insights',
      scope: 'tenant',
      path: 'insights',
      capability: 'viewInsights',
      availableInDemo: true,
      usesDateRange: false,
    }),
    withComponent({
      id: 'tenant-administration',
      group: 'administration',
      label: 'Settings',
      scope: 'tenant',
      path: 'settings',
      capability: 'editTenantConfiguration',
      availableInDemo: false,
      usesDateRange: false,
    }),
    withComponent({
      id: 'access-requests',
      group: 'administration',
      label: 'Access requests',
      scope: 'global',
      path: '/admin/access-requests',
      capability: 'readAccessRequests',
      availableInDemo: false,
      usesDateRange: false,
    }),
    withComponent({
      id: 'tenants',
      group: 'administration',
      label: 'Tenants',
      scope: 'global',
      path: '/admin/tenants',
      capability: 'manageTenants',
      availableInDemo: false,
      usesDateRange: false,
    }),
  ];
}

/** A page standing in for one that another segment owns. */
function pageShowing(title: string): ComponentType {
  return function Page() {
    return <h1>{title}</h1>;
  };
}

export function testPages(): PageDescriptor[] {
  const page = (path: string, title: string, requires: PageDescriptor['requires']) => ({
    path,
    title,
    requires,
    load: () => Promise.resolve({ default: pageShowing(title) }),
  });
  return [
    page('/sign-in', 'Sign in', 'any'),
    page('/admin/sign-in', 'Administrator sign in', 'any'),
    page('/request-access', 'Request access', 'any'),
    page('/account/password', 'Change password', 'signedIn'),
  ];
}

/** A Cognito gateway whose sign-in methods are spies; override them per test. */
export function fakeAuthGateway(overrides: Partial<AuthGateway> = {}) {
  const notCalled = () => Promise.reject(new Error('not expected in this test'));
  return {
    accessToken: vi.fn(() => Promise.resolve('token')),
    signOut: vi.fn(() => Promise.resolve()),
    restore: vi.fn(() => Promise.resolve(null)),
    sessionEndedMessage: 'Your session has ended. Sign in again.',
    signIn: vi.fn<AuthGateway['signIn']>(notCalled),
    completeNewPassword: vi.fn<AuthGateway['completeNewPassword']>(notCalled),
    completeTotpSetup: vi.fn<AuthGateway['completeTotpSetup']>(notCalled),
    completeTotp: vi.fn<AuthGateway['completeTotp']>(notCalled),
    changePassword: vi.fn<AuthGateway['changePassword']>(notCalled),
    requestPasswordReset: vi.fn<AuthGateway['requestPasswordReset']>(notCalled),
    confirmPasswordReset: vi.fn<AuthGateway['confirmPasswordReset']>(notCalled),
    ...overrides,
  };
}

/** A LOCAL gateway whose identities sign in as the users given. */
export function fakeLocalGateway(users: Readonly<Record<string, UserContext>>) {
  const signInAs = vi.fn((label: string) => {
    const user = users[label];
    return user ? Promise.resolve(user) : Promise.reject(new Error(`no identity ${label}`));
  });
  const gateway: LocalGateway = {
    accessToken: () => Promise.resolve('token'),
    signOut: () => Promise.resolve(),
    restore: () => Promise.resolve(null),
    sessionEndedMessage:
      'This development token is no longer accepted: it expired, or the local stack restarted with new keys. Sign in again; if that fails, restart the local stack with `local/start.sh up`.',
    signInAs,
  };
  const loaded: LoadedGateway = {
    kind: 'local',
    gateway,
    identities: Object.entries(users).map(([label, user]) => ({
      label,
      pool: user.pool,
      token: 'aaa.bbb.ccc',
    })),
  };
  return { loaded, signInAs };
}

export interface ShellScenario {
  readonly path: string;
  readonly user?: UserContext;
  readonly areas?: AreaDescriptor[];
  /** Defaults to stand-ins for every page. */
  readonly pages?: readonly PageDescriptor[];
  /** Defaults to a fake of the adapter `authKind` names. */
  readonly signIn?: LoadedGateway;
  readonly demoTenants?: () => Promise<readonly DemoTenant[]>;
  readonly tenants?: Partial<TenantDirectory>;
  readonly profile?: Profile;
  readonly authKind?: 'local' | 'cognito';
  readonly lastUsed?: TenantId;
  readonly today?: CalendarDate;
  readonly notice?: string;
}

function configFor(profile: Profile, authKind: 'local' | 'cognito'): ProfileConfig {
  return authKind === 'local'
    ? { profile, auth: { kind: 'local', identities: [] } }
    : {
        profile,
        auth: {
          kind: 'cognito',
          region: 'eu-west-1',
          mainPool: { userPoolId: 'eu-west-1_Main', clientId: 'main' },
          adminPool: { userPoolId: 'eu-west-1_Admin', clientId: 'admin' },
        },
      };
}

/** Renders the shell at `path` with the given session, fakes for its ports, and spies. */
export function renderShell(scenario: ShellScenario) {
  const areas = scenario.areas ?? testAreas();
  const lastUsed = { value: scenario.lastUsed ?? null };
  const allTenants = vi.fn(scenario.tenants?.allTenants ?? (() => Promise.resolve(TENANTS)));
  const tenantDetails = vi.fn(
    scenario.tenants?.tenant ??
      ((tenantId: TenantId) => {
        const found = TENANTS.find((summary) => summary.tenantId === tenantId);
        return found ? Promise.resolve(found) : Promise.reject(new Error('not found'));
      }),
  );
  const demoTenants = vi.fn(scenario.demoTenants ?? (() => Promise.resolve(DEMO_TENANTS)));
  const writeLastUsed = vi.fn((tenantId: TenantId) => {
    lastUsed.value = tenantId;
  });
  const reload = vi.fn();
  const signOutFromCognito = vi.fn(() => Promise.resolve());
  const clearDrafts = vi.fn();

  const unsavedChanges = createUnsavedChanges();
  const draftStorage = memoryStorage();
  const routerRef: { current?: ReturnType<typeof createMemoryRouter> } = {};
  const currentPath = () => {
    const location = routerRef.current?.state.location;
    return location ? `${location.pathname}${location.search}` : scenario.path;
  };
  const session = createTabSession({
    gateway: {
      accessToken: () => Promise.resolve('token'),
      signOut: signOutFromCognito,
      restore: () => Promise.resolve(null),
      sessionEndedMessage: 'Your session has ended. Sign in again.',
    },
    storage: memoryStorage(),
    currentPath,
    navigate: (navigation) => {
      const { to, state } = routerTarget(navigation);
      unsavedChanges.allowNextNavigation();
      void routerRef.current?.navigate(to, { state });
    },
    clearDrafts,
  });
  onTestFinished(() => {
    session.close();
  });
  if (scenario.user) session.signedIn(scenario.user);

  const authKind = scenario.signIn?.kind ?? scenario.authKind ?? 'cognito';
  const signIn: LoadedGateway =
    scenario.signIn ??
    (authKind === 'local'
      ? fakeLocalGateway({}).loaded
      : { kind: 'cognito', gateway: fakeAuthGateway() });
  const dependencies: ShellDependencies = {
    config: configFor(scenario.profile ?? 'PROD', authKind),
    session,
    signIn,
    areas,
    pages: scenario.pages ?? testPages(),
    demoTenants,
    tenants: { allTenants, tenant: tenantDetails },
    lastUsedTenant: { read: () => lastUsed.value, write: writeLastUsed },
    today: () => scenario.today ?? '2026-08-22',
    unsavedChanges,
    draftStorage,
    reload,
  };

  const router = createMemoryRouter(shellRoutes(dependencies), {
    initialEntries: [
      {
        pathname: pathOf(scenario.path),
        search: searchOf(scenario.path),
        state: scenario.notice ? { notice: scenario.notice } : null,
      },
    ],
  });
  routerRef.current = router;
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const api = createApiClient<object>({ origin: TEST_ORIGIN, credentials: session.credentials });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <ApiClientProvider value={api}>
        <RouterProvider router={router} />
      </ApiClientProvider>
    </QueryClientProvider>,
  );

  return {
    ...view,
    user: userEvent.setup(),
    router,
    session,
    areas,
    unsavedChanges,
    draftStorage,
    allTenants,
    tenantDetails,
    demoTenants,
    writeLastUsed,
    reload,
    signOutFromCognito,
    clearDrafts,
    /** Path and query string of the current location. */
    location: () => `${router.state.location.pathname}${router.state.location.search}`,
    areaLoad: (id: string) => areas.find((descriptor) => descriptor.id === id)?.load,
  };
}

function pathOf(path: string): string {
  const index = path.indexOf('?');
  return index === -1 ? path : path.slice(0, index);
}

function searchOf(path: string): string {
  const index = path.indexOf('?');
  return index === -1 ? '' : path.slice(index);
}
