import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  DEMO_D,
  DEMO_E,
  DEMO_SHOP,
  DEMO_TENANTS,
  TENANT_A,
  renderShell,
  type ShellScenario,
} from '../test/renderShell';

async function landOn(scenario: ShellScenario) {
  const shell = renderShell(scenario);
  await screen.findByRole('heading', { level: 1 });
  return shell;
}

// @spec SHELL-DEMO-001, SHELL-DEMO-002, SHELL-DEMO-003, SHELL-DEMO-004
describe('/demo', () => {
  it('opens the only demo tenant directly', async () => {
    const shell = await landOn({
      path: '/demo',
      demoTenants: () => Promise.resolve([DEMO_SHOP]),
    });
    expect(shell.location()).toBe(`/demo/${DEMO_D}/code-quality`);
  });

  it('lists several demo tenants by name, in the API’s order', async () => {
    const reversed = [...DEMO_TENANTS].reverse();
    await landOn({ path: '/demo', demoTenants: () => Promise.resolve(reversed) });
    expect(screen.getByRole('heading', { level: 1, name: 'Choose a demo' })).toBeVisible();
    const choices = within(screen.getByRole('list', { name: 'Demo tenants' })).getAllByRole('link');
    expect(choices.map((link) => link.textContent)).toEqual(['Example Bank', 'Demo Shop']);
    expect(choices[0]).toHaveAttribute('href', `/demo/${DEMO_E}`);
  });

  it('says when no demo is available, offering sign-in and the access-request form', async () => {
    await landOn({ path: '/demo', demoTenants: () => Promise.resolve([]) });
    expect(
      screen.getByRole('heading', { level: 1, name: 'No demo is available right now' }),
    ).toBeVisible();
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/sign-in',
    );
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: 'Request access' }),
    ).toHaveAttribute('href', '/request-access');
  });

  it('says that a demo is no longer available after a demo read was rejected', async () => {
    await landOn({ path: '/demo', notice: 'That demo is no longer available' });
    expect(screen.getByRole('status')).toHaveTextContent('That demo is no longer available');
    expect(screen.getByRole('heading', { level: 1, name: 'Choose a demo' })).toBeVisible();
  });

  it('shows the failure with a retry when the demo list cannot be loaded', async () => {
    let attempts = 0;
    const shell = renderShell({
      path: '/demo',
      demoTenants: () => {
        attempts += 1;
        return attempts === 1
          ? Promise.reject(new Error('offline'))
          : Promise.resolve(DEMO_TENANTS);
      },
    });
    await screen.findByRole('alert');
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't load this data");
    await shell.user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Choose a demo' })).toBeVisible();
  });
});

// @spec SHELL-ROUTE-004, SHELL-DEMO-005, SHELL-DEMO-006
describe('demo tenant routes', () => {
  it('redirect a demo tenant without an area to its first demo area', async () => {
    const shell = await landOn({ path: `/demo/${DEMO_D}` });
    expect(shell.location()).toBe(`/demo/${DEMO_D}/code-quality`);
    expect(screen.getByText(`tenant: ${DEMO_D}`)).toBeVisible();
  });

  it('show a not-found page, and load no area, for a tenant not in the demo list', async () => {
    const shell = await landOn({ path: `/demo/${TENANT_A}/code-quality` });
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
    expect(shell.areaLoad('code-quality')).not.toHaveBeenCalled();
  });

  it('list only the areas available in the demo', async () => {
    await landOn({ path: `/demo/${DEMO_D}/code-quality` });
    const links = within(screen.getByRole('navigation', { name: 'Areas' }))
      .getAllByRole('link')
      .map((link) => link.textContent);
    expect(links).toEqual(['Code Quality', 'Insights']);
  });

  it('show the not-found page for an area not available in the demo', async () => {
    const shell = await landOn({ path: `/demo/${DEMO_D}/settings` });
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
    expect(shell.areaLoad('tenant-administration')).not.toHaveBeenCalled();
  });
});

// @spec SHELL-DEMO-007
describe('the demo indicator', () => {
  it('says the visitor is viewing a demo, offers sign-in and access, and cannot be dismissed', async () => {
    await landOn({ path: `/demo/${DEMO_D}/code-quality` });
    const bar = screen.getByRole('region', { name: 'Demo' });
    expect(bar).toHaveTextContent("You're viewing a demo");
    expect(within(bar).getByRole('link', { name: 'Request access' })).toHaveAttribute(
      'href',
      '/request-access',
    );
    expect(within(bar).getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in');
    expect(within(bar).queryByRole('button')).not.toBeInTheDocument();
  });

  it('replaces the user menu', async () => {
    await landOn({ path: `/demo/${DEMO_D}/code-quality` });
    expect(screen.queryByRole('button', { name: /@/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
  });
});

// @spec SHELL-DEMO-008, SHELL-TENANT-009
describe('the demo tenant switcher', () => {
  it('lists only the demo tenants and keeps the area and date range', async () => {
    const shell = await landOn({ path: `/demo/${DEMO_D}/insights?range=last-7-days` });
    await shell.user.click(screen.getByRole('button', { name: 'Switch tenant' }));
    const choices = within(screen.getByRole('list', { name: 'Tenants' })).getAllByRole('link');
    expect(choices.map((link) => link.textContent)).toEqual(['Demo Shop', 'Example Bank']);

    await shell.user.click(screen.getByRole('link', { name: 'Example Bank' }));
    expect(shell.location()).toBe(`/demo/${DEMO_E}/insights?range=last-7-days`);
  });

  it('is not shown when there is only one demo tenant', async () => {
    await landOn({
      path: `/demo/${DEMO_D}/code-quality`,
      demoTenants: () => Promise.resolve([DEMO_SHOP]),
    });
    expect(screen.queryByRole('button', { name: 'Switch tenant' })).not.toBeInTheDocument();
    expect(screen.getByRole('banner')).toHaveTextContent('Demo Shop');
  });
});

// @spec SHELL-TENANT-001
describe('a demo route whose tenant id is malformed', () => {
  it('shows the not-found page and requests nothing', async () => {
    const shell = await landOn({ path: '/demo/not-a-tenant/code-quality' });
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
    expect(shell.demoTenants).not.toHaveBeenCalled();
    expect(shell.areaLoad('code-quality')).not.toHaveBeenCalled();
  });
});
