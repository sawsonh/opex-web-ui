import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { SETTINGS_AREA, TENANT_A, TEST_ORIGIN, editor, renderShell } from '../../test/renderShell';
import type {
  ConfigurationDto,
  SourceSystemSectionDto,
  TenantDto,
} from '../infrastructure/apiPaths';

const TENANT_URL = `${TEST_ORIGIN}/v1/tenants/${TENANT_A}`;
const EMPTY: SourceSystemSectionDto = { items: [], version: 0, updated: null };
const RUN = {
  id: 'r1',
  sourceSystem: 'github',
  periodStart: '2026-11-22',
  periodEnd: '2026-11-22',
  collectedAt: null,
  aggregatedAt: null,
  updatedAt: null,
};

function configuration(github: Partial<SourceSystemSectionDto> = {}): ConfigurationDto {
  return {
    github: {
      items: [
        {
          key: 'acme/api',
          collection: {
            latestRun: { ...RUN, sourceUnit: 'acme/api', status: 'AGGREGATED', failure: null },
            collectedThrough: '2026-11-22',
          },
        },
        {
          key: 'acme/legacy',
          collection: {
            latestRun: {
              ...RUN,
              sourceUnit: 'acme/legacy',
              status: 'COLLECTION_REJECTED',
              failure: { code: 'NOT_FOUND', reason: 'Repository not found' },
            },
            collectedThrough: null,
          },
        },
      ],
      version: 3,
      updated: null,
      ...github,
    },
    sonarqube: EMPTY,
    jira: { items: [{ key: 'OPS', collection: null }], version: 1, updated: null },
    pagerduty: EMPTY,
  };
}

const ACME_DTO: TenantDto = {
  id: TENANT_A,
  name: 'Acme Payments',
  type: 'CUSTOMER',
  created: null,
};

let config = configuration();
const puts: { system: string; body: unknown }[] = [];
let answerPut: (system: string, body: { items: string[]; version: number }) => Response = (
  _system,
  body,
) =>
  HttpResponse.json({
    items: body.items.map((key) => ({ key, collection: null })),
    version: body.version + 1,
    updated: null,
  });

const server = setupServer(
  http.get(TENANT_URL, () => HttpResponse.json(ACME_DTO)),
  http.get(`${TENANT_URL}/configuration`, () => HttpResponse.json(config)),
  http.put(`${TENANT_URL}/configuration/:system`, async ({ request, params }) => {
    const body = (await request.json()) as { items: string[]; version: number };
    puts.push({ system: String(params.system), body });
    return answerPut(String(params.system), body);
  }),
);
beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
afterEach(() => {
  server.resetHandlers();
  config = configuration();
  puts.length = 0;
  answerPut = (_system, body) =>
    HttpResponse.json({
      items: body.items.map((key) => ({ key, collection: null })),
      version: body.version + 1,
      updated: null,
    });
});
afterAll(() => {
  server.close();
});

function openSettings() {
  return renderShell({
    path: `/t/${TENANT_A}/settings`,
    user: editor(),
    areas: [SETTINGS_AREA],
  });
}

const section = (label: string) => screen.findByRole('region', { name: label });

function item(region: HTMLElement, key: string): HTMLElement {
  const found = within(region)
    .queryAllByRole('listitem')
    .find((candidate) => candidate.textContent.trim().startsWith(key));
  if (found === undefined) throw new Error(`No item ${key}`);
  return found;
}

const keys = (region: HTMLElement) =>
  within(region)
    .queryAllByRole('listitem')
    .map((candidate) => candidate.textContent.trim().split(/\s/)[0]);

async function github() {
  const region = await section('GitHub repositories');
  await within(region).findByText('acme/api');
  return region;
}

async function add(
  shell: ReturnType<typeof openSettings>,
  region: HTMLElement,
  identifier: string,
) {
  const input = within(region).getByLabelText('Add a repository');
  await shell.user.clear(input);
  await shell.user.type(input, identifier);
  await shell.user.click(within(region).getByRole('button', { name: 'Add' }));
}

// @spec ADMIN-SET-002, ADMIN-SET-003, ADMIN-SET-006
describe('the Settings page', () => {
  it('shows the tenant and one form per source system, in order', async () => {
    openSettings();
    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
    expect(await screen.findByText('Acme Payments · Customer')).toBeVisible();
    const regions = await Promise.all(
      ['GitHub repositories', 'SonarQube projects', 'Jira projects', 'PagerDuty services'].map(
        section,
      ),
    );
    regions.slice(1).forEach((region, index) => {
      expect(regions[index]?.compareDocumentPosition(region)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
    });
    for (const region of regions) {
      expect(within(region).getByRole('button', { name: 'Save changes' })).toBeVisible();
    }
    expect(within(regions[2] as HTMLElement).getByText('OPS')).toBeVisible();
  });

  it('shows the shell’s name and "—" while the tenant can’t be read', async () => {
    server.use(http.get(TENANT_URL, () => new HttpResponse(null, { status: 503 })));
    openSettings();
    expect(await screen.findByText('Acme Payments · —')).toBeVisible();
    await github();
  });
});

// @spec ADMIN-SET-004
describe('a demo tenant’s Settings', () => {
  it('says the tenant is public', async () => {
    server.use(http.get(TENANT_URL, () => HttpResponse.json({ ...ACME_DTO, type: 'DEMO' })));
    openSettings();
    expect(
      await screen.findByText(
        'This is a public demo tenant. Anyone can view its reporting data and insights without signing in.',
      ),
    ).toBeVisible();
  });

  it('and nothing of the kind for other tenants', async () => {
    openSettings();
    await screen.findByText('Acme Payments · Customer');
    expect(screen.queryByText(/public demo tenant/)).toBeNull();
  });
});

// @spec ADMIN-EDIT-001, ADMIN-EDIT-011, ADMIN-EDIT-012
describe('configured items', () => {
  it('show each GitHub item’s collection, and no status for other source systems', async () => {
    openSettings();
    const region = await github();
    expect(item(region, 'acme/api')).toHaveTextContent('Collected');
    expect(item(region, 'acme/api')).toHaveTextContent('Collected through Nov 22, 2026');
    expect(item(region, 'acme/legacy')).toHaveTextContent(
      'Collection failed: Repository not found',
    );
    const jira = await section('Jira projects');
    expect(item(jira, 'OPS')).not.toHaveTextContent(/Collect|collected/);
  });
});

// @spec ADMIN-EDIT-002, ADMIN-EDIT-003
describe('adding an item', () => {
  it('lists a well-formed new identifier as New', async () => {
    const shell = openSettings();
    const region = await github();
    await add(shell, region, 'acme/web');
    expect(item(region, 'acme/web')).toHaveTextContent('New');
    expect(within(region).getByLabelText('Add a repository')).toHaveValue('');
    expect(puts).toEqual([]);
  });

  it.each([
    ['acme', "That isn't a valid repository. Enter owner/name, such as acme/api."],
    ['ACME/API', 'ACME/API is already listed.'],
  ])('refuses %s and says why under the input', async (identifier, reason) => {
    const shell = openSettings();
    const region = await github();
    await add(shell, region, identifier);
    expect(within(region).getByText(reason)).toBeVisible();
    expect(within(region).getByLabelText('Add a repository')).toHaveAccessibleDescription(
      expect.stringContaining(reason) as string,
    );
    expect(keys(region)).toEqual(['acme/api', 'acme/legacy']);
  });
});

// @spec ADMIN-EDIT-004
describe('the limit of 10', () => {
  it('is counted, and adding stops at 10 with the reason', async () => {
    const shell = openSettings();
    const region = await github();
    expect(within(region).getByText('2 of 10 selected')).toBeVisible();
    for (let n = 1; n <= 8; n += 1) await add(shell, region, `acme/repo-${String(n)}`);
    expect(within(region).getByText('10 of 10 selected')).toBeVisible();
    expect(within(region).getByRole('button', { name: 'Add' })).toBeDisabled();
    expect(within(region).getByText('Remove an item to add another')).toBeVisible();
  });
});

// @spec ADMIN-EDIT-005
describe('removing an item', () => {
  it('marks it for removal and sends nothing', async () => {
    const shell = openSettings();
    const region = await github();
    await shell.user.click(within(region).getByRole('button', { name: 'Remove acme/legacy' }));
    expect(item(region, 'acme/legacy')).toHaveTextContent('Will be removed');
    expect(within(region).getByText('1 of 10 selected')).toBeVisible();
    expect(puts).toEqual([]);
  });
});

// @spec ADMIN-EDIT-006, ADMIN-EDIT-014
describe('saving a change that removes items', () => {
  it('asks first, listing them, and saves only when confirmed', async () => {
    const shell = openSettings();
    const region = await github();
    await shell.user.click(within(region).getByRole('button', { name: 'Remove acme/legacy' }));
    await shell.user.click(within(region).getByRole('button', { name: 'Save changes' }));

    const dialog = await screen.findByRole('alertdialog', {
      name: 'Collection will stop for: acme/legacy. Data already collected stays visible.',
    });
    await shell.user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(puts).toEqual([]);

    await shell.user.click(within(region).getByRole('button', { name: 'Save changes' }));
    await shell.user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Save' }),
    );
    await waitFor(() => {
      expect(puts).toEqual([{ system: 'github', body: { items: ['acme/api'], version: 3 } }]);
    });
  });
});

// @spec ADMIN-EDIT-007, ADMIN-EDIT-014
describe('saving additions only', () => {
  it('sends the whole list without asking', async () => {
    const shell = openSettings();
    const region = await github();
    await add(shell, region, 'acme/web');
    await shell.user.click(within(region).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(puts).toEqual([
        {
          system: 'github',
          body: { items: ['acme/api', 'acme/legacy', 'acme/web'], version: 3 },
        },
      ]);
    });
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

// @spec ADMIN-EDIT-008
describe('an item the API rejects', () => {
  it('shows the error against the item and keeps every value', async () => {
    answerPut = () =>
      HttpResponse.json(
        {
          type: 'urn:opex:problem:validation',
          status: 400,
          title: 'Validation failed',
          errors: [
            { pointer: '/items/2', code: 'INVALID_FORMAT', detail: 'Not a valid repository.' },
          ],
        },
        { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
      );
    const shell = openSettings();
    const region = await github();
    await add(shell, region, 'acme/web');
    await shell.user.click(within(region).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(item(region, 'acme/web')).toHaveTextContent('Not a valid repository.');
    });
    expect(keys(region)).toEqual(['acme/api', 'acme/legacy', 'acme/web']);
  });
});

// @spec ADMIN-EDIT-009
describe('a confirmed save', () => {
  it('shows what the API stored, says when it applies, and saves from the new version', async () => {
    const shell = openSettings();
    const region = await github();
    await add(shell, region, 'acme/web');
    await shell.user.click(within(region).getByRole('button', { name: 'Save changes' }));
    expect(
      await within(region).findByText('Saved. The next daily collection uses this list.'),
    ).toBeVisible();
    expect(item(region, 'acme/web')).not.toHaveTextContent('New');

    await add(shell, region, 'acme/ios');
    await shell.user.click(within(region).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(puts.at(-1)?.body).toEqual({
        items: ['acme/api', 'acme/legacy', 'acme/web', 'acme/ios'],
        version: 4,
      });
    });
  });
});

// @spec ADMIN-EDIT-010
describe('an empty source system', () => {
  it('can be saved, stopping its collection', async () => {
    const shell = openSettings();
    const region = await github();
    await shell.user.click(within(region).getByRole('button', { name: 'Remove acme/api' }));
    await shell.user.click(within(region).getByRole('button', { name: 'Remove acme/legacy' }));
    await shell.user.click(within(region).getByRole('button', { name: 'Save changes' }));
    await shell.user.click(
      within(
        await screen.findByRole('alertdialog', {
          name: 'Collection will stop for: acme/api, acme/legacy. Data already collected stays visible.',
        }),
      ).getByRole('button', { name: 'Save' }),
    );
    await waitFor(() => {
      expect(puts).toEqual([{ system: 'github', body: { items: [], version: 3 } }]);
    });
  });
});

// @spec ADMIN-EDIT-013
describe('a save that conflicts with someone else’s', () => {
  it('offers the latest version, which replaces the values and the version', async () => {
    answerPut = () =>
      HttpResponse.json(
        { type: 'urn:opex:problem:conflict', status: 409, title: 'Conflict' },
        { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
      );
    const shell = openSettings();
    const region = await github();
    await add(shell, region, 'acme/web');
    await shell.user.click(within(region).getByRole('button', { name: 'Save changes' }));
    expect(await within(region).findByText('This changed since you opened it.')).toBeVisible();

    config = configuration({ items: [{ key: 'acme/other', collection: null }], version: 5 });
    await shell.user.click(within(region).getByRole('button', { name: 'Load latest version' }));
    await shell.user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Replace' }),
    );
    await waitFor(() => {
      expect(keys(region)).toEqual(['acme/other']);
    });

    answerPut = (_system, body) =>
      HttpResponse.json({ items: [], version: body.version + 1, updated: null });
    await add(shell, region, 'acme/web');
    await shell.user.click(within(region).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(puts.at(-1)?.body).toEqual({ items: ['acme/other', 'acme/web'], version: 5 });
    });
  });
});
