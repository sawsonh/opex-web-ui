import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  ADMIN,
  NO_ROLE,
  TENANT_A,
  TENANT_B,
  editor,
  renderShell,
  type ShellScenario,
} from '../test/renderShell';

async function landOn(scenario: ShellScenario) {
  const shell = renderShell(scenario);
  await screen.findByRole('heading', { level: 1 });
  return shell;
}

function navigation() {
  return screen.getByRole('navigation', { name: 'Areas' });
}

// @spec SHELL-ROUTE-001
describe('the landing page', () => {
  it('offers the demo, sign-in, and the access-request form to a visitor', async () => {
    await landOn({ path: '/' });
    expect(screen.getByRole('link', { name: 'View demo' })).toHaveAttribute('href', '/demo');
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in');
    expect(screen.getByRole('link', { name: 'Request access' })).toHaveAttribute(
      'href',
      '/request-access',
    );
  });
});

// @spec SHELL-ROUTE-002, SHELL-ROUTE-003, SHELL-ROUTE-004, SHELL-TENANT-010
describe('home', () => {
  it('sends a signed-in editor from / to their first tenant’s first area', async () => {
    const shell = await landOn({ path: '/', user: editor() });
    expect(shell.location()).toBe(`/t/${TENANT_A}/code-quality`);
    expect(screen.getByRole('heading', { level: 1, name: 'Code Quality' })).toBeVisible();
  });

  it('prefers the tenant last used in this browser', async () => {
    const shell = await landOn({ path: '/', user: editor(), lastUsed: TENANT_B });
    expect(shell.location()).toBe(`/t/${TENANT_B}/code-quality`);
  });

  it('remembers the tenant the user is working in', async () => {
    const shell = await landOn({ path: `/t/${TENANT_B}/insights`, user: editor() });
    expect(shell.writeLastUsed).toHaveBeenCalledWith(TENANT_B);
  });

  it('sends the administrator to the first tenant in the API’s list', async () => {
    const shell = await landOn({ path: '/', user: ADMIN });
    expect(shell.location()).toBe(`/t/${TENANT_A}/code-quality`);
  });

  it('sends the administrator to the Tenants page when the API lists no tenants', async () => {
    const shell = await landOn({
      path: '/',
      user: ADMIN,
      tenants: { allTenants: () => Promise.resolve([]) },
    });
    expect(shell.location()).toBe('/admin/tenants');
  });

  it('tells a user with no role that their account has no access yet, and requests nothing', async () => {
    const shell = await landOn({ path: '/', user: NO_ROLE });
    expect(
      screen.getByRole('heading', { level: 1, name: 'Your account has no access yet' }),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: 'Request access' })).toHaveAttribute(
      'href',
      '/request-access',
    );
    expect(shell.tenantDetails).not.toHaveBeenCalled();
    expect(shell.allTenants).not.toHaveBeenCalled();
  });

  it('treats an editor with a role but no tenants the same way', async () => {
    await landOn({ path: '/', user: editor([]) });
    expect(
      screen.getByRole('heading', { level: 1, name: 'Your account has no access yet' }),
    ).toBeVisible();
  });

  it('redirects a tenant route without an area to the first area the session may see', async () => {
    const shell = await landOn({ path: `/t/${TENANT_B}`, user: editor() });
    expect(shell.location()).toBe(`/t/${TENANT_B}/code-quality`);
  });

  it('keeps the query string when redirecting to the first area', async () => {
    const shell = await landOn({ path: `/t/${TENANT_B}?range=last-7-days`, user: editor() });
    expect(shell.location()).toBe(`/t/${TENANT_B}/code-quality?range=last-7-days`);
  });
});

// @spec AUTH-STATE-004
describe('a signed-in tab opening the demo', () => {
  it('is sent to the user’s home instead', async () => {
    const shell = await landOn({ path: '/demo', user: editor() });
    expect(shell.location()).toBe(`/t/${TENANT_A}/code-quality`);
  });
});

// @spec SHELL-ROUTE-005
describe('a signed-in route opened without signing in', () => {
  it('goes to /sign-in with the route as return-to', async () => {
    const shell = await landOn({ path: `/t/${TENANT_A}/code-quality?range=last-7-days` });
    expect(shell.location()).toBe(
      `/sign-in?returnTo=${encodeURIComponent(`/t/${TENANT_A}/code-quality?range=last-7-days`)}`,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  });

  it('goes to /admin/sign-in for an administrator route', async () => {
    const shell = await landOn({ path: '/admin/access-requests' });
    expect(shell.location()).toBe(
      `/admin/sign-in?returnTo=${encodeURIComponent('/admin/access-requests')}`,
    );
  });

  it('goes to /sign-in for a signed-in page that is not an area', async () => {
    const shell = await landOn({ path: '/account/password' });
    expect(shell.location()).toBe(`/sign-in?returnTo=${encodeURIComponent('/account/password')}`);
  });

  it('loads no area code on the way', async () => {
    const shell = await landOn({ path: `/t/${TENANT_A}/code-quality` });
    expect(shell.areaLoad('code-quality')).not.toHaveBeenCalled();
  });
});

describe('pages that are not areas', () => {
  it('render for any session state when they require none', async () => {
    await landOn({ path: '/request-access', user: editor() });
    expect(screen.getByRole('heading', { level: 1, name: 'Request access' })).toBeVisible();
  });

  it('render for a signed-in user when they require a session', async () => {
    await landOn({ path: '/account/password', user: editor() });
    expect(screen.getByRole('heading', { level: 1, name: 'Change password' })).toBeVisible();
  });
});

// @spec SHELL-ROUTE-006
describe('an unknown route', () => {
  it.each([['/nowhere'], ['/t'], [`/t/${TENANT_A}/code-quality/extra`]])(
    'shows the not-found page with a link home: %s',
    async (path) => {
      await landOn({ path, user: editor() });
      expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
      expect(screen.getByRole('link', { name: 'Go to OpEx home' })).toHaveAttribute('href', '/');
    },
  );

  it('shows the not-found page for an area that does not exist', async () => {
    await landOn({ path: `/t/${TENANT_A}/no-such-area`, user: editor() });
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
  });
});

// @spec SHELL-ROUTE-007
describe('capabilities', () => {
  it('shows a not-permitted page for an administrator area opened by an editor', async () => {
    const shell = await landOn({ path: '/admin/access-requests', user: editor() });
    expect(
      screen.getByRole('heading', { level: 1, name: "You don't have access to this page" }),
    ).toBeVisible();
    expect(shell.areaLoad('access-requests')).not.toHaveBeenCalled();
  });

  it('lists in navigation only the areas the editor may use', async () => {
    await landOn({ path: `/t/${TENANT_A}/code-quality`, user: editor() });
    const links = within(navigation())
      .getAllByRole('link')
      .map((link) => link.textContent);
    expect(links).toEqual(['Code Quality', 'Insights', 'Settings']);
  });

  it('lists the administrator’s global areas too', async () => {
    await landOn({ path: `/t/${TENANT_A}/code-quality`, user: ADMIN });
    const links = within(navigation())
      .getAllByRole('link')
      .map((link) => link.textContent);
    expect(links).toEqual(['Code Quality', 'Insights', 'Settings', 'Access requests', 'Tenants']);
  });

  it('links tenant areas within the active tenant, keeping the date range', async () => {
    await landOn({ path: `/t/${TENANT_B}/code-quality?range=last-7-days`, user: editor() });
    expect(within(navigation()).getByRole('link', { name: 'Insights' })).toHaveAttribute(
      'href',
      `/t/${TENANT_B}/insights?range=last-7-days`,
    );
  });

  it('marks the current area in navigation', async () => {
    await landOn({ path: `/t/${TENANT_A}/insights`, user: editor() });
    expect(within(navigation()).getByRole('link', { name: 'Insights' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('opens a global area for the administrator without an active tenant', async () => {
    const shell = await landOn({ path: '/admin/tenants', user: ADMIN });
    expect(screen.getByRole('heading', { level: 1, name: 'Tenants' })).toBeVisible();
    expect(screen.getByText('tenant: none')).toBeVisible();
    expect(shell.areaLoad('tenants')).toHaveBeenCalledTimes(1);
  });
});

// @spec SHELL-COMP-002, SHELL-COMP-003
describe('area loading', () => {
  it('loads an area’s code only when it is first opened', async () => {
    const shell = await landOn({ path: `/t/${TENANT_A}/code-quality`, user: editor() });
    expect(shell.areaLoad('code-quality')).toHaveBeenCalledTimes(1);
    expect(shell.areaLoad('insights')).not.toHaveBeenCalled();
    expect(shell.areaLoad('tenants')).not.toHaveBeenCalled();

    await shell.user.click(within(navigation()).getByRole('link', { name: 'Insights' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Insights' })).toBeVisible();
    expect(shell.areaLoad('insights')).toHaveBeenCalledTimes(1);
  });

  it('gives the area its tenant', async () => {
    await landOn({ path: `/t/${TENANT_B}/insights`, user: editor() });
    expect(screen.getByText(`tenant: ${TENANT_B}`)).toBeVisible();
  });

  it('builds area routes only from the descriptors it is given', async () => {
    await landOn({ path: `/t/${TENANT_A}/code-quality`, user: editor(), areas: [] });
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
  });
});
