import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { TenantSummary } from '../shared/domain/tenant';
import {
  ACME,
  ADMIN,
  CARGO,
  DEMO_D,
  TENANTS,
  TENANT_A,
  TENANT_B,
  TENANT_C,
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

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

// @spec SHELL-TENANT-001
describe('a tenant route whose tenant id is malformed', () => {
  it.each(['not-a-tenant', 'AAAAAAAAAAAAAAAAAAAAAAAA', `${TENANT_A}0`])(
    'shows the not-found page and requests nothing: %s',
    async (tenant) => {
      const shell = await landOn({ path: `/t/${tenant}/code-quality`, user: ADMIN });
      expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
      expect(shell.tenantDetails).not.toHaveBeenCalled();
      expect(shell.areaLoad('code-quality')).not.toHaveBeenCalled();
    },
  );
});

// @spec SHELL-TENANT-002
describe('an editor opening a tenant they do not have', () => {
  it('sees the not-permitted page, and nothing is requested for that tenant', async () => {
    const shell = await landOn({ path: `/t/${TENANT_C}/code-quality`, user: editor() });
    expect(
      screen.getByRole('heading', { level: 1, name: "You don't have access to this page" }),
    ).toBeVisible();
    expect(shell.tenantDetails).not.toHaveBeenCalledWith(TENANT_C);
    expect(shell.areaLoad('code-quality')).not.toHaveBeenCalled();
  });
});

// @spec SHELL-TENANT-003, SHELL-TENANT-004
describe('the administrator’s tenant list', () => {
  it('is loaded once per session, however many tenant routes are opened', async () => {
    const shell = await landOn({ path: `/t/${TENANT_A}/code-quality`, user: ADMIN });
    await shell.router.navigate(`/t/${TENANT_B}/insights`);
    await screen.findByText(`tenant: ${TENANT_B}`);
    await shell.router.navigate('/admin/tenants');
    await screen.findByText('tenant: none');
    expect(shell.allTenants).toHaveBeenCalledTimes(1);
    expect(shell.tenantDetails).not.toHaveBeenCalled();
  });

  it('is reloaded once when a route names a tenant missing from it', async () => {
    let call = 0;
    const shell = await landOn({
      path: `/t/${TENANT_C}/code-quality`,
      user: ADMIN,
      tenants: {
        allTenants: () => {
          call += 1;
          return Promise.resolve(call === 1 ? [ACME] : [ACME, CARGO]);
        },
      },
    });
    expect(screen.getByText(`tenant: ${TENANT_C}`)).toBeVisible();
    expect(call).toBe(2);
    expect(shell.areaLoad('code-quality')).toHaveBeenCalledTimes(1);
  });

  it('shows the not-permitted page when the tenant is still missing after one reload', async () => {
    let calls = 0;
    const shell = await landOn({
      path: `/t/${TENANT_C}/code-quality`,
      user: ADMIN,
      tenants: {
        allTenants: () => {
          calls += 1;
          return Promise.resolve([ACME]);
        },
      },
    });
    expect(
      screen.getByRole('heading', { level: 1, name: "You don't have access to this page" }),
    ).toBeVisible();
    expect(calls).toBe(2);
    expect(shell.areaLoad('code-quality')).not.toHaveBeenCalled();
  });
});

// @spec SHELL-TENANT-005
describe('when the administrator’s tenant list fails to load', () => {
  it('shows the failure with a retry on tenant routes', async () => {
    let calls = 0;
    const shell = renderShell({
      path: `/t/${TENANT_A}/code-quality`,
      user: ADMIN,
      tenants: {
        allTenants: () => {
          calls += 1;
          return calls === 1 ? Promise.reject(new Error('offline')) : Promise.resolve(TENANTS);
        },
      },
    });
    await screen.findByRole('alert');
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't load this data");
    expect(shell.areaLoad('code-quality')).not.toHaveBeenCalled();

    await shell.user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText(`tenant: ${TENANT_A}`)).toBeVisible();
  });

  it('keeps the global administrator areas usable', async () => {
    const shell = renderShell({
      path: `/t/${TENANT_A}/code-quality`,
      user: ADMIN,
      tenants: { allTenants: () => Promise.reject(new Error('offline')) },
    });
    await screen.findByRole('alert');
    await shell.user.click(
      within(screen.getByRole('navigation', { name: 'Areas' })).getByRole('link', {
        name: 'Access requests',
      }),
    );
    expect(await screen.findByRole('heading', { level: 1, name: 'Access requests' })).toBeVisible();
  });
});

// @spec SHELL-TENANT-006
describe('tenant names', () => {
  it('shows the tenant id until the name has loaded, then the name', async () => {
    const details = deferred<TenantSummary>();
    await landOn({
      path: `/t/${TENANT_A}/code-quality`,
      user: editor([TENANT_A]),
      tenants: { tenant: () => details.promise },
    });
    expect(banner()).toHaveTextContent(TENANT_A);
    details.resolve(ACME);
    await waitFor(() => {
      expect(banner()).toHaveTextContent('Acme Payments');
    });
    expect(banner()).not.toHaveTextContent(TENANT_A);
  });

  it('keeps showing the tenant id when the name fails to load', async () => {
    const shell = await landOn({
      path: `/t/${TENANT_A}/code-quality`,
      user: editor([TENANT_A]),
      tenants: { tenant: () => Promise.reject(new Error('offline')) },
    });
    await waitFor(() => {
      expect(shell.tenantDetails).toHaveBeenCalled();
    });
    expect(banner()).toHaveTextContent(TENANT_A);
    expect(screen.getByText(`tenant: ${TENANT_A}`)).toBeVisible();
  });

  it('shows the administrator’s tenants by their names from the tenant list', async () => {
    await landOn({ path: `/t/${TENANT_B}/code-quality`, user: ADMIN });
    expect(banner()).toHaveTextContent('Beta Search');
  });
});

// @spec SHELL-TENANT-007
describe('the public demo marker', () => {
  it('marks a signed-in user’s demo tenant as public on every area', async () => {
    const shell = await landOn({ path: `/t/${DEMO_D}/code-quality`, user: editor([DEMO_D]) });
    const badge = await within(banner()).findByText('Public demo');
    expect(badge).toHaveAccessibleDescription(
      'Anyone can view this tenant’s reporting data and insights without signing in.',
    );
    await shell.router.navigate(`/t/${DEMO_D}/settings`);
    await screen.findByRole('heading', { level: 1, name: 'Settings' });
    expect(within(banner()).getByText('Public demo')).toBeVisible();
  });

  it('is not shown for other tenant types', async () => {
    await landOn({ path: `/t/${TENANT_A}/code-quality`, user: editor([TENANT_A]) });
    await waitFor(() => {
      expect(banner()).toHaveTextContent('Acme Payments');
    });
    expect(within(banner()).queryByText('Public demo')).not.toBeInTheDocument();
  });

  it('is not shown, and blocks nothing, while the type is unknown', async () => {
    await landOn({
      path: `/t/${DEMO_D}/code-quality`,
      user: editor([DEMO_D]),
      tenants: { tenant: () => Promise.reject(new Error('offline')) },
    });
    expect(screen.getByText(`tenant: ${DEMO_D}`)).toBeVisible();
    expect(within(banner()).queryByText('Public demo')).not.toBeInTheDocument();
  });
});

// @spec SHELL-TENANT-008, SHELL-TENANT-009
describe('the tenant switcher', () => {
  it('is not shown to a user with one tenant', async () => {
    await landOn({ path: `/t/${TENANT_A}/code-quality`, user: editor([TENANT_A]) });
    expect(screen.queryByRole('button', { name: 'Switch tenant' })).not.toBeInTheDocument();
  });

  it('lists the user’s tenants by name and can be searched', async () => {
    const shell = await landOn({
      path: `/t/${TENANT_A}/code-quality`,
      user: editor([TENANT_A, TENANT_B, TENANT_C]),
    });
    await shell.user.click(screen.getByRole('button', { name: 'Switch tenant' }));
    const list = screen.getByRole('list', { name: 'Tenants' });
    await waitFor(() => {
      expect(
        within(list)
          .getAllByRole('link')
          .map((link) => link.textContent),
      ).toEqual(['Acme Payments', 'Beta Search', 'Cargo Sandbox']);
    });

    await shell.user.type(screen.getByRole('searchbox', { name: 'Search tenants' }), 'bet');
    expect(
      within(list)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Beta Search']);
  });

  it('keeps the area and date range when switching', async () => {
    const shell = await landOn({
      path: `/t/${TENANT_A}/insights?range=last-90-days`,
      user: editor(),
    });
    await shell.user.click(screen.getByRole('button', { name: 'Switch tenant' }));
    await shell.user.click(await screen.findByRole('link', { name: 'Beta Search' }));
    expect(shell.location()).toBe(`/t/${TENANT_B}/insights?range=last-90-days`);
    expect(await screen.findByText(`tenant: ${TENANT_B}`)).toBeVisible();
  });

  it('keeps the granularity and drops the page’s own parameters when switching', async () => {
    const shell = await landOn({
      path: `/t/${TENANT_A}/code-quality?range=last-90-days&granularity=week&compare=acme%2Fapi`,
      user: editor(),
    });
    await shell.user.click(screen.getByRole('button', { name: 'Switch tenant' }));
    await shell.user.click(await screen.findByRole('link', { name: 'Beta Search' }));
    expect(shell.location()).toBe(
      `/t/${TENANT_B}/code-quality?range=last-90-days&granularity=week`,
    );
  });

  it('lists every tenant for the administrator', async () => {
    const shell = await landOn({ path: `/t/${TENANT_A}/code-quality`, user: ADMIN });
    await shell.user.click(screen.getByRole('button', { name: 'Switch tenant' }));
    const list = screen.getByRole('list', { name: 'Tenants' });
    expect(within(list).getAllByRole('link')).toHaveLength(TENANTS.length);
  });
});
