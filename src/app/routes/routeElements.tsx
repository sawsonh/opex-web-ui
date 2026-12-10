import { useEffect, useRef, useState } from 'react';
import { Navigate, Outlet, useLocation, useParams, useSearchParams } from 'react-router';
import { can } from '../../platform/auth/capabilities';
import { isTenantId, type TenantId } from '../../shared/domain/tenantId';
import { DataFailure } from '../../shared/ui/DataFailure';
import { defaultTenant } from '../activeTenant';
import type { AreaDescriptor, PageDescriptor } from '../areaDescriptor';
import { readRange, withoutRange } from '../dateRangeQuery';
import { Landing } from '../pages/Landing';
import { Loading, NoAccessYet, NotFound, NotPermitted } from '../pages/StatusPages';
import { signInFor, signedInUser, useViewer } from '../session';
import { useShell } from '../shellContext';
import { useDemoTenants, useTenancy } from '../tenants';
import { AreaView } from './AreaView';

const INVALID_RANGE_NOTICE = "The link's date range wasn't valid, so the last 30 days are shown.";

function useCurrentPath(): string {
  const location = useLocation();
  return `${location.pathname}${location.search}`;
}

/** `/`: the landing page, or a signed-in user's home. */
// @spec SHELL-ROUTE-001, SHELL-ROUTE-002, SHELL-ROUTE-003, SHELL-TENANT-010, AUTH-CLAIMS-006
export function Home() {
  const { lastUsedTenant } = useShell();
  const user = signedInUser(useViewer());
  const tenancy = useTenancy();
  if (user === null) return <Landing />;
  if (user.role === null) return <NoAccessYet />;
  if (tenancy.status === 'loading') return <Loading />;
  if (tenancy.status === 'failed') {
    return <DataFailure failure={{ kind: 'unavailable' }} onRetry={tenancy.retry} />;
  }
  const choices = tenancy.choices.map((choice) => choice.tenantId);
  const tenant = defaultTenant(choices, lastUsedTenant.read());
  if (tenant !== null) return <Navigate to={`/t/${tenant}`} replace />;
  return tenancy.listed ? <Navigate to="/admin/tenants" replace /> : <NoAccessYet />;
}

/** `/t/{tenantId}`: shows its areas only for a tenant the signed-in user may see. */
// @spec SHELL-TENANT-001, SHELL-TENANT-002, SHELL-TENANT-003, SHELL-TENANT-005, SHELL-ROUTE-005
export function TenantRoute() {
  const { tenantId } = useParams();
  const currentPath = useCurrentPath();
  const user = signedInUser(useViewer());
  const tenancy = useTenancy();
  const { lastUsedTenant } = useShell();
  const [reloadedFor, setReloadedFor] = useState<ReadonlySet<TenantId>>(new Set());
  const reloadRequested = useRef(new Set<TenantId>());

  const valid = isTenantId(tenantId);
  const listedChoice = tenancy.choices.some((choice) => choice.tenantId === tenantId);
  const permitted = valid && user !== null && can(user, 'viewReporting', tenantId);
  const needsReload =
    valid &&
    tenancy.listed &&
    tenancy.status === 'ready' &&
    !listedChoice &&
    !reloadedFor.has(tenantId);

  const { reload } = tenancy;
  useEffect(() => {
    if (!needsReload || reloadRequested.current.has(tenantId)) return;
    // A tenant created since the list loaded: reload the list once before refusing.
    reloadRequested.current.add(tenantId);
    void reload().finally(() => {
      setReloadedFor((previous) => new Set(previous).add(tenantId));
    });
  }, [needsReload, reload, tenantId]);

  const ready = permitted && (!tenancy.listed || listedChoice);
  useEffect(() => {
    if (ready) lastUsedTenant.write(tenantId);
  }, [ready, lastUsedTenant, tenantId]);

  if (!valid) return <NotFound />;
  if (user === null) return <Navigate to={signInFor(currentPath)} replace />;
  if (!permitted) return <NotPermitted />;
  if (tenancy.listed) {
    if (tenancy.status === 'failed') {
      return <DataFailure failure={{ kind: 'unavailable' }} onRetry={tenancy.retry} />;
    }
    if (!listedChoice) {
      return reloadedFor.has(tenantId) && !tenancy.reloading ? <NotPermitted /> : <Loading />;
    }
  }
  return <Outlet />;
}

/** `/demo/{tenantId}`: shows its areas only for a listed demo tenant. */
// @spec SHELL-DEMO-005, SHELL-TENANT-001, AUTH-STATE-004
export function DemoTenantRoute() {
  const { tenantId } = useParams();
  const valid = isTenantId(tenantId);
  const signedIn = signedInUser(useViewer()) !== null;
  const demoTenants = useDemoTenants(valid && !signedIn);
  if (signedIn) return <Navigate to="/" replace />;
  if (!valid) return <NotFound />;
  if (demoTenants.data === undefined) {
    return demoTenants.isError && !demoTenants.isFetching ? (
      <DataFailure failure={{ kind: 'unavailable' }} onRetry={() => void demoTenants.refetch()} />
    ) : (
      <Loading />
    );
  }
  if (!demoTenants.data.some((tenant) => tenant.tenantId === tenantId)) return <NotFound />;
  return <Outlet />;
}

/** The tenant-scoped areas this session may see for `tenantId`, in registry order. */
export function useTenantAreas(tenantId: TenantId): readonly AreaDescriptor[] {
  const { areas } = useShell();
  const viewer = useViewer();
  const demo = viewer !== null && 'demoTenant' in viewer;
  return areas.filter(
    (area) =>
      area.scope === 'tenant' &&
      (!demo || area.availableInDemo) &&
      can(viewer, area.capability, tenantId),
  );
}

/** `/t/{tenantId}` or `/demo/{tenantId}` without an area: the first area the session may see. */
// @spec SHELL-ROUTE-004
export function FirstArea() {
  const { tenantId = '' } = useParams();
  const location = useLocation();
  const [first] = useTenantAreas(tenantId);
  if (first === undefined) return <NotPermitted />;
  return <Navigate to={`${location.pathname}/${first.path}${location.search}`} replace />;
}

/** Shows an area with its date range, replacing a range in the link that is not valid. */
// @spec SHELL-RANGE-003, SHELL-RANGE-004, SHELL-RANGE-006, SHELL-RANGE-007
function AreaWithRange({ area, tenantId }: { area: AreaDescriptor; tenantId: TenantId | null }) {
  const { today } = useShell();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  if (!area.usesDateRange) return <AreaView load={area.load} tenantId={tenantId} range={null} />;
  const reading = readRange(searchParams, today());
  if (reading.invalid) {
    const search = withoutRange(searchParams).toString();
    return (
      <Navigate
        to={`${location.pathname}${search === '' ? '' : `?${search}`}`}
        state={{ notice: INVALID_RANGE_NOTICE }}
        replace
      />
    );
  }
  return <AreaView load={area.load} tenantId={tenantId} range={reading.resolved} />;
}

/** `/t/{tenantId}/{area}` and `/demo/{tenantId}/{area}`. */
// @spec SHELL-ROUTE-007, SHELL-DEMO-006, SHELL-COMP-002
export function TenantAreaRoute() {
  const { tenantId = '', area: areaPath } = useParams();
  const { areas } = useShell();
  const viewer = useViewer();
  const area = areas.find(
    (candidate) => candidate.scope === 'tenant' && candidate.path === areaPath,
  );
  const demo = viewer !== null && 'demoTenant' in viewer;
  if (area === undefined || (demo && !area.availableInDemo)) return <NotFound />;
  if (!can(viewer, area.capability, tenantId)) return <NotPermitted />;
  return <AreaWithRange area={area} tenantId={tenantId} />;
}

/** A global area such as `/admin/tenants`, which needs no active tenant. */
// @spec SHELL-ROUTE-005, SHELL-ROUTE-007
export function GlobalAreaRoute({ area }: { area: AreaDescriptor }) {
  const currentPath = useCurrentPath();
  const viewer = useViewer();
  if (signedInUser(viewer) === null) return <Navigate to={signInFor(currentPath)} replace />;
  if (!can(viewer, area.capability)) return <NotPermitted />;
  return <AreaWithRange area={area} tenantId={null} />;
}

/** A page that is not an area, such as sign-in or the access-request form. */
// @spec SHELL-ROUTE-005
export function PageRoute({ page }: { page: PageDescriptor }) {
  const currentPath = useCurrentPath();
  const signedIn = signedInUser(useViewer()) !== null;
  if (page.requires === 'signedIn' && !signedIn) {
    return <Navigate to={signInFor(currentPath)} replace />;
  }
  return <AreaView load={page.load} tenantId={null} range={null} />;
}
