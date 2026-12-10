import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { can } from '../../platform/auth/capabilities';
import type { AreaDescriptor } from '../areaDescriptor';
import { placeFor, placeOf } from '../place';
import { noticeIn } from '../routerNavigation';
import { useTenantAreas } from '../routes/routeElements';
import { signedInUser, useViewer } from '../session';
import { useShell } from '../shellContext';
import { useDemoTenants, useTenancy, type TenantChoice } from '../tenants';
import { DateRangeControl } from './DateRangeControl';
import { EnvironmentBadge } from './EnvironmentBadge';
import { ShellForms } from './ShellForms';
import { TenantSwitcher } from './TenantSwitcher';
import { UserMenu } from './UserMenu';

/** Moves focus to the main heading once it has rendered, whenever the route changes. */
function useFocusMainHeading(main: RefObject<HTMLElement | null>, routeKey: string): void {
  useEffect(() => {
    const container = main.current;
    if (container === null) return;
    const focusHeading = (): boolean => {
      const heading = container.querySelector('h1');
      if (heading === null) return false;
      heading.tabIndex = -1;
      heading.focus();
      return true;
    };
    if (focusHeading()) return;
    const observer = new MutationObserver(() => {
      if (focusHeading()) observer.disconnect();
    });
    observer.observe(container, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
    };
  }, [main, routeKey]);
}

/** Top bar, demo indicator, navigation, and the page's main content. */
// @spec SHELL-LAYOUT-001, SHELL-LAYOUT-002, SHELL-LAYOUT-003, SHELL-DEMO-007, SHELL-TENANT-007
export function Layout() {
  const { areas, pages } = useShell();
  const location = useLocation();
  const viewer = useViewer();
  const user = signedInUser(viewer);
  const demo = viewer !== null && 'demoTenant' in viewer;
  const place = placeOf(location.pathname);
  const placeTenant = place.kind === 'other' ? null : place.tenantId;

  const tenancy = useTenancy();
  const demoTenants = useDemoTenants(demo && placeTenant !== null);
  const choices: readonly TenantChoice[] = demo
    ? (demoTenants.data ?? []).map(({ tenantId, name }) => ({ tenantId, label: name, type: null }))
    : user !== null
      ? tenancy.choices
      : [];
  const tenant = choices.find((choice) => choice.tenantId === placeTenant);
  const tenantAreas = useTenantAreas(tenant?.tenantId ?? '');

  const area: AreaDescriptor | undefined =
    place.kind === 'other'
      ? areas.find((candidate) => candidate.scope === 'global' && candidate.path === place.path)
      : tenant && tenantAreas.find((candidate) => candidate.path === place.areaPath);
  const page = pages.find((candidate) => candidate.path === location.pathname);
  const globalAreas =
    user === null
      ? []
      : areas.filter(
          (candidate) => candidate.scope === 'global' && can(user, candidate.capability),
        );

  const title = [area?.label ?? page?.title, area?.scope === 'tenant' ? tenant?.label : undefined]
    .filter((part) => part !== undefined)
    .concat('OpEx')
    .join(' · ');
  useEffect(() => {
    document.title = title;
  }, [title]);
  const main = useRef<HTMLElement>(null);
  useFocusMainHeading(main, location.key);

  const tenantHref = (choice: TenantChoice) =>
    placeFor(
      place.kind === 'demo' ? 'demo' : 'tenant',
      choice.tenantId,
      place.kind === 'other' ? null : place.areaPath,
      location.search,
    );
  const notice = noticeIn(location.state);

  return (
    <>
      {demo && (
        <section aria-label="Demo" className="demo-bar">
          <p>You&apos;re viewing a demo</p>
          <Link to="/request-access">Request access</Link>
          <Link to="/sign-in">Sign in</Link>
        </section>
      )}
      <header>
        <span className="logo">OpEx</span>
        <EnvironmentBadge />
        {tenant && (
          <TenantHeading
            tenant={tenant}
            publicDemo={user !== null && tenant.type === 'DEMO'}
            switcher={<TenantSwitcher choices={choices} hrefFor={tenantHref} />}
          />
        )}
        {area?.usesDateRange && <DateRangeControl key={location.search} />}
        {user && <UserMenu user={user} />}
      </header>
      {(tenant || globalAreas.length > 0) && (
        <nav aria-label="Areas">
          <ul>
            {tenant &&
              tenantAreas.map((candidate) => (
                <li key={candidate.id}>
                  <NavLink
                    to={placeFor(
                      place.kind === 'demo' ? 'demo' : 'tenant',
                      tenant.tenantId,
                      candidate.path,
                      location.search,
                    )}
                  >
                    {candidate.label}
                  </NavLink>
                </li>
              ))}
            {globalAreas.map((candidate) => (
              <li key={candidate.id}>
                <NavLink to={candidate.path}>{candidate.label}</NavLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <main ref={main}>
        {notice !== undefined && <p role="status">{notice}</p>}
        <ShellForms draftOwner={user?.userId ?? null}>
          <Outlet />
        </ShellForms>
      </main>
    </>
  );
}

interface TenantHeadingProps {
  readonly tenant: TenantChoice;
  readonly publicDemo: boolean;
  readonly switcher: ReactNode;
}

function TenantHeading({ tenant, publicDemo, switcher }: TenantHeadingProps) {
  const descriptionId = `public-demo-${tenant.tenantId}`;
  return (
    <div className="tenant">
      <span>{tenant.label}</span>
      {publicDemo && (
        <>
          <span className="badge" aria-describedby={descriptionId}>
            Public demo
          </span>
          <span id={descriptionId} className="visually-hidden">
            Anyone can view this tenant’s reporting data and insights without signing in.
          </span>
        </>
      )}
      {switcher}
    </div>
  );
}
