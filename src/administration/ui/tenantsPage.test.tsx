import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, TENANTS_AREA, TEST_ORIGIN, renderShell } from '../../test/renderShell';
import type { TenantDto } from '../infrastructure/apiPaths';

const TENANTS_URL = `${TEST_ORIGIN}/v1/tenants`;
const ACME: TenantDto = { id: 'a'.repeat(24), name: 'Acme', type: 'CUSTOMER', created: null };
const ACME_DEMO: TenantDto = { id: 'b'.repeat(24), name: 'Acme demo', type: 'DEMO', created: null };
const SANDBOX: TenantDto = { id: 'c'.repeat(24), name: 'Sandbox', type: 'SANDBOX', created: null };
const CREATED_ID = 'f'.repeat(24);

let listed: TenantDto[] = [ACME, ACME_DEMO, SANDBOX];
const posts: unknown[] = [];
let listReads = 0;
let answerPost: (body: { name: string; type: TenantDto['type'] }) => Response = (body) =>
  HttpResponse.json({ id: CREATED_ID, ...body, created: null }, { status: 201 });

const server = setupServer(
  http.get(TENANTS_URL, ({ request }) => {
    listReads += 1;
    const cursor = new URL(request.url).searchParams.get('cursor');
    return HttpResponse.json(
      cursor === null
        ? { items: listed.slice(0, 2), nextCursor: listed.length > 2 ? 'page-2' : null }
        : { items: listed.slice(2), nextCursor: null },
    );
  }),
  http.post(TENANTS_URL, async ({ request }) => {
    const body = (await request.json()) as { name: string; type: TenantDto['type'] };
    posts.push(body);
    return answerPost(body);
  }),
);
beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
afterEach(() => {
  server.resetHandlers();
  listed = [ACME, ACME_DEMO, SANDBOX];
  posts.length = 0;
  listReads = 0;
  answerPost = (body) =>
    HttpResponse.json({ id: CREATED_ID, ...body, created: null }, { status: 201 });
});
afterAll(() => {
  server.close();
});

function openTenants() {
  return renderShell({ path: '/admin/tenants', user: ADMIN, areas: [TENANTS_AREA] });
}

const table = () => screen.findByRole('table', { name: 'Tenants' });

async function startNewTenant(shell: ReturnType<typeof openTenants>) {
  await table();
  await shell.user.click(screen.getByRole('button', { name: 'New tenant' }));
  return screen.findByRole('region', { name: 'New tenant' });
}

async function fill(
  shell: ReturnType<typeof openTenants>,
  form: HTMLElement,
  name: string,
  type: string | null,
) {
  if (name !== '') await shell.user.type(within(form).getByLabelText('Name'), name);
  if (type !== null) await shell.user.click(within(form).getByRole('radio', { name: type }));
  await shell.user.click(within(form).getByRole('button', { name: 'Create tenant' }));
}

// @spec ADMIN-TEN-002
describe('the Tenants page', () => {
  it('lists every tenant in the API’s order, each linking to its Settings', async () => {
    openTenants();
    expect(await screen.findByRole('heading', { level: 1, name: 'Tenants' })).toBeVisible();
    const rows = within(await table()).getAllByRole('row');
    expect(
      within(rows[0] as HTMLElement)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent.trim()),
    ).toEqual(['Name', 'Type', 'Tenant ID']);
    await waitFor(() => {
      expect(
        within(screen.getByRole('table', { name: 'Tenants' })).getAllByRole('row'),
      ).toHaveLength(4);
    });
    const body = within(screen.getByRole('table', { name: 'Tenants' }))
      .getAllByRole('row')
      .slice(1);
    expect(body.map((row) => within(row).getAllByRole('cell')[0]?.textContent.trim())).toEqual([
      'Customer',
      'Demo',
      'Sandbox',
    ]);
    expect(screen.getByRole('link', { name: 'Acme demo' })).toHaveAttribute(
      'href',
      `/t/${ACME_DEMO.id}/settings`,
    );
    expect(screen.getByText(SANDBOX.id)).toBeVisible();
  });

  it('copies a tenant id', async () => {
    const shell = openTenants();
    await table();
    await shell.user.click(
      await screen.findByRole('button', { name: 'Copy the tenant ID of Acme' }),
    );
    expect(await navigator.clipboard.readText()).toBe(ACME.id);
  });
});

// @spec ADMIN-TEN-003
describe('a tenant’s type', () => {
  it('is read-only, with where to change it', async () => {
    openTenants();
    const tenants = await table();
    expect(
      screen.getByText("A tenant's type can be changed only by hand in MongoDB Atlas."),
    ).toBeVisible();
    expect(within(tenants).queryByRole('combobox')).toBeNull();
    expect(within(tenants).queryByRole('radio')).toBeNull();
  });
});

// @spec ADMIN-TEN-004
describe('the New tenant form', () => {
  it('offers the types with none chosen, and requires a name and a type', async () => {
    const shell = openTenants();
    const form = await startNewTenant(shell);
    const type = within(form).getByRole('radiogroup', { name: 'Type' });
    expect(
      within(type)
        .getAllByRole('radio')
        .map((radio) => radio.getAttribute('value')),
    ).toEqual(['CUSTOMER', 'SANDBOX', 'DEMO']);
    for (const radio of within(type).getAllByRole('radio')) expect(radio).not.toBeChecked();
    expect(within(type).getByRole('radio', { name: 'Demo' })).toHaveAccessibleDescription(
      'Its reporting data and insights are visible to anyone without signing in.',
    );

    await fill(shell, form, '   ', null);
    expect(await within(form).findAllByText('Enter a name')).not.toHaveLength(0);
    expect(within(form).getAllByText('Choose a tenant type')).not.toHaveLength(0);
    expect(posts).toEqual([]);
  });

  it('sends the name trimmed', async () => {
    const shell = openTenants();
    const form = await startNewTenant(shell);
    await fill(shell, form, '  Cargo  ', 'Customer');
    await waitFor(() => {
      expect(posts).toEqual([{ name: 'Cargo', type: 'CUSTOMER' }]);
    });
  });
});

// @spec ADMIN-TEN-005
describe('creating a demo tenant', () => {
  it('asks first, and creates only when confirmed', async () => {
    const shell = openTenants();
    const form = await startNewTenant(shell);
    await fill(shell, form, 'Cargo', 'Demo');
    const question =
      "Create a public demo tenant? Anyone will be able to view Cargo's reporting data and insights without signing in.";
    await shell.user.click(
      within(await screen.findByRole('alertdialog', { name: question })).getByRole('button', {
        name: 'Cancel',
      }),
    );
    expect(posts).toEqual([]);

    await shell.user.click(within(form).getByRole('button', { name: 'Create tenant' }));
    await shell.user.click(
      within(await screen.findByRole('alertdialog', { name: question })).getByRole('button', {
        name: 'Create',
      }),
    );
    await waitFor(() => {
      expect(posts).toEqual([{ name: 'Cargo', type: 'DEMO' }]);
    });
  });

  it('does not ask for other types', async () => {
    const shell = openTenants();
    const form = await startNewTenant(shell);
    await fill(shell, form, 'Cargo', 'Sandbox');
    await waitFor(() => {
      expect(posts).toHaveLength(1);
    });
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

// @spec ADMIN-TEN-006
describe('a created tenant', () => {
  it('is shown with the Cognito step, and both tenant lists are reloaded', async () => {
    const shell = openTenants();
    const form = await startNewTenant(shell);
    await waitFor(() => {
      expect(shell.allTenants).toHaveBeenCalledTimes(1);
    });
    const readsBefore = listReads;
    listed = [...listed, { id: CREATED_ID, name: 'Cargo', type: 'CUSTOMER', created: null }];
    await fill(shell, form, 'Cargo', 'Customer');

    const created = await screen.findByRole('region', { name: 'Created Cargo' });
    expect(created).toHaveTextContent('Customer');
    expect(created).toHaveTextContent(CREATED_ID);
    expect(created).toHaveTextContent(
      `Create the Cognito group tenant-${CREATED_ID} in the main user pool and add the tenant's editors to it.`,
    );
    expect(created).not.toHaveTextContent('public demo');
    await shell.user.click(within(created).getByRole('button', { name: 'Copy group name' }));
    expect(await navigator.clipboard.readText()).toBe(`tenant-${CREATED_ID}`);
    expect(within(created).getByRole('link', { name: "Go to Cargo's Settings" })).toHaveAttribute(
      'href',
      `/t/${CREATED_ID}/settings`,
    );

    await waitFor(() => {
      expect(shell.allTenants).toHaveBeenCalledTimes(2);
    });
    await waitFor(() => {
      expect(listReads).toBeGreaterThan(readsBefore);
    });
    expect(await screen.findByRole('link', { name: 'Cargo' })).toBeVisible();
  });

  it('says a demo tenant takes a while to appear in the public demo', async () => {
    const shell = openTenants();
    const form = await startNewTenant(shell);
    await fill(shell, form, 'Cargo', 'Demo');
    await shell.user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Create' }),
    );
    expect(await screen.findByRole('region', { name: 'Created Cargo' })).toHaveTextContent(
      'It can take up to 10 minutes to appear in the public demo.',
    );
  });
});

// @spec ADMIN-TEN-007
describe('a new tenant the API rejects', () => {
  it('shows the API’s errors against the fields', async () => {
    answerPost = () =>
      HttpResponse.json(
        {
          type: 'urn:opex:problem:validation',
          status: 400,
          title: 'Validation failed',
          errors: [
            { pointer: '/name', code: 'TOO_LONG', detail: 'Must be at most 100 characters.' },
          ],
        },
        { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
      );
    const shell = openTenants();
    const form = await startNewTenant(shell);
    await fill(shell, form, 'Cargo', 'Customer');
    await waitFor(() => {
      expect(within(form).getByLabelText('Name')).toHaveAccessibleDescription(
        'Must be at most 100 characters.',
      );
    });
  });
});
