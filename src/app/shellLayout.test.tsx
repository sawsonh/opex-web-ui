import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Profile } from '../platform/config/profileConfig';
import {
  ADMIN,
  DEMO_D,
  TENANT_A,
  editor,
  renderShell,
  type ShellScenario,
} from '../test/renderShell';

async function landOn(scenario: ShellScenario) {
  const shell = renderShell(scenario);
  await screen.findByRole('heading', { level: 1 });
  return shell;
}

function banner() {
  return screen.getByRole('banner');
}

// @spec SHELL-LAYOUT-001
describe('the environment badge', () => {
  it.each<Profile>(['LOCAL', 'QA'])('shows %s beside the logo', async (profile) => {
    await landOn({ path: '/', profile });
    expect(within(banner()).getByText(profile)).toBeVisible();
  });

  it('is not shown in PROD', async () => {
    await landOn({ path: '/', profile: 'PROD' });
    expect(within(banner()).queryByText('PROD')).not.toBeInTheDocument();
  });

  it('is shown in the demo and when signed in', async () => {
    await landOn({ path: `/demo/${DEMO_D}/code-quality`, profile: 'QA' });
    expect(within(banner()).getByText('QA')).toBeVisible();
  });
});

// @spec SHELL-LAYOUT-002
describe('the user menu', () => {
  it('shows the user’s email, change password, and sign out for a Cognito session', async () => {
    const shell = await landOn({ path: `/t/${TENANT_A}/code-quality`, user: editor() });
    await shell.user.click(within(banner()).getByRole('button', { name: 'ed@example.com' }));
    expect(screen.getByRole('link', { name: 'Change password' })).toHaveAttribute(
      'href',
      '/account/password',
    );
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeVisible();
  });

  it('offers no password change for a LOCAL session', async () => {
    const shell = await landOn({
      path: `/t/${TENANT_A}/code-quality`,
      user: editor(),
      authKind: 'local',
    });
    await shell.user.click(within(banner()).getByRole('button', { name: 'ed@example.com' }));
    expect(screen.queryByRole('link', { name: 'Change password' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeVisible();
  });

  it('signs out and returns to the landing page', async () => {
    const shell = await landOn({ path: `/t/${TENANT_A}/code-quality`, user: ADMIN });
    await shell.user.click(within(banner()).getByRole('button', { name: 'admin@example.com' }));
    await shell.user.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => {
      expect(shell.location()).toBe('/');
    });
    expect(shell.signOutFromCognito).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('link', { name: 'View demo' })).toBeVisible();
  });

  it('is not shown to a visitor who is not signed in', async () => {
    await landOn({ path: '/' });
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
    expect(within(banner()).queryByRole('button')).not.toBeInTheDocument();
  });
});

// @spec SHELL-LAYOUT-003
describe('on every route change', () => {
  it('titles the document with the area and tenant, and focuses the main heading', async () => {
    const shell = await landOn({ path: `/t/${TENANT_A}/code-quality`, user: editor() });
    await waitFor(() => {
      expect(document.title).toBe('Code Quality · Acme Payments · OpEx');
    });
    expect(screen.getByRole('heading', { level: 1, name: 'Code Quality' })).toHaveFocus();

    await shell.user.click(
      within(screen.getByRole('navigation', { name: 'Areas' })).getByRole('link', {
        name: 'Insights',
      }),
    );
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Insights' })).toHaveFocus();
    });
    expect(document.title).toBe('Insights · Acme Payments · OpEx');
  });

  it('titles a page without a tenant with its own name', async () => {
    await landOn({ path: '/admin/tenants', user: ADMIN });
    await waitFor(() => {
      expect(document.title).toBe('Tenants · OpEx');
    });
  });

  it('titles the landing page OpEx', async () => {
    await landOn({ path: '/' });
    await waitFor(() => {
      expect(document.title).toBe('OpEx');
    });
  });
});
