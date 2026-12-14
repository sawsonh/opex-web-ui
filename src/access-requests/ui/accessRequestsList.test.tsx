import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ACCESS_REQUESTS_AREA, ADMIN, TEST_ORIGIN, renderShell } from '../../test/renderShell';
import { formatInstant } from '../../shared/ui/formatDate';

const LIST = `${TEST_ORIGIN}/v1/access-requests`;

function request(n: number, overrides: Record<string, unknown> = {}) {
  return {
    id: `id-${String(n)}`,
    email: `person${String(n)}@acme.example`,
    name: `Person ${String(n)}`,
    company: 'Acme',
    role: 'Engineering Manager',
    team: 'Payments',
    reason: `Reason number ${String(n)}`,
    submittedAt: `2026-11-${String(10 + n).padStart(2, '0')}T09:14:00Z`,
    ...overrides,
  };
}

const PAGE_1 = [request(3), request(2, { team: null })];
const PAGE_2 = [request(1)];
const SPAM = [request(9, { name: 'Bot', reason: 'Buy now' })];

const queries: URLSearchParams[] = [];
const server = setupServer(
  http.get(LIST, ({ request: incoming }) => {
    const query = new URL(incoming.url).searchParams;
    if (query.get('suspectedSpam') === 'true') {
      return HttpResponse.json({ items: SPAM, nextCursor: null });
    }
    return query.get('cursor') === 'c2'
      ? HttpResponse.json({ items: PAGE_2, nextCursor: null })
      : HttpResponse.json({ items: PAGE_1, nextCursor: 'c2' });
  }),
);
server.events.on('request:start', ({ request: incoming }) => {
  queries.push(new URL(incoming.url).searchParams);
});
beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
afterEach(() => {
  server.resetHandlers();
  queries.length = 0;
  vi.restoreAllMocks();
});
afterAll(() => {
  server.close();
});

function listAsAdmin() {
  return renderShell({
    path: '/admin/access-requests',
    user: ADMIN,
    areas: [ACCESS_REQUESTS_AREA],
  });
}

function rows() {
  const table = screen.getByRole('table', { name: 'Access requests' });
  return within(table).getAllByRole('row').slice(1);
}

const squash = (text: string | null) => (text ?? '').replace(/\s/g, ' ');

// @spec ACCESS-LIST-002
describe('the list', () => {
  it('shows each request newest first, with every field', async () => {
    listAsAdmin();
    await screen.findByText('Person 3');

    const [first, second] = rows();
    const cells = within(first as HTMLElement).getAllByRole('cell');
    expect(squash(cells[0]?.textContent ?? null)).toBe(
      squash(formatInstant(PAGE_1[0]?.submittedAt ?? '', navigator.language)),
    );
    expect(first).toHaveTextContent('Person 3');
    expect(first).toHaveTextContent('person3@acme.example');
    expect(within(first as HTMLElement).getByRole('button', { name: 'Copy' })).toBeVisible();
    expect(first).toHaveTextContent('Acme');
    expect(first).toHaveTextContent('Payments');
    expect(first).toHaveTextContent('Engineering Manager');
    expect(first).toHaveTextContent('Reason number 3');
    expect(second).toHaveTextContent('Person 2');
    expect(second).toHaveTextContent('—');
  });
});

// @spec ACCESS-LIST-001
describe('the area', () => {
  it('is the administrator’s, at /admin/access-requests, in the navigation', async () => {
    listAsAdmin();
    expect(await screen.findByRole('heading', { level: 1, name: 'Access requests' })).toBeVisible();
    expect(
      within(screen.getByRole('navigation', { name: 'Areas' })).getByRole('link', {
        name: 'Access requests',
      }),
    ).toHaveAttribute('href', '/admin/access-requests');
  });
});

// @spec ACCESS-LIST-003
describe('paging', () => {
  it('asks for 25 a page and moves between pages by cursor', async () => {
    const { user } = listAsAdmin();
    await screen.findByText('Person 3');
    expect(Object.fromEntries(queries[0] ?? [])).toEqual({ limit: '25', suspectedSpam: 'false' });
    expect(screen.queryByRole('button', { name: 'Newer' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Older' }));
    expect(await screen.findByText('Person 1')).toBeVisible();
    expect(screen.queryByText('Person 3')).toBeNull();
    expect(queries.at(-1)?.get('cursor')).toBe('c2');
    expect(screen.queryByRole('button', { name: 'Older' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Newer' }));
    expect(await screen.findByText('Person 3')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Newer' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Older' })).toBeVisible();
  });
});

// @spec ACCESS-LIST-004
describe('searching', () => {
  it('is not offered', async () => {
    listAsAdmin();
    await screen.findByText('Person 3');
    expect(screen.queryByRole('searchbox')).toBeNull();
  });
});

// @spec ACCESS-LIST-005
describe('a reason', () => {
  it('starts on one line and expands in place', async () => {
    const { user } = listAsAdmin();
    await screen.findByText('Person 3');
    const row = rows()[0] as HTMLElement;
    const more = within(row).getByRole('button', { name: 'Show more' });
    const reason = document.getElementById(more.getAttribute('aria-controls') ?? '');
    expect(reason).toHaveTextContent('Reason number 3');
    expect(more).toHaveAttribute('aria-expanded', 'false');

    await user.click(more);
    const less = within(row).getByRole('button', { name: 'Show less' });
    expect(less).toHaveAttribute('aria-expanded', 'true');
    await user.click(less);
    expect(within(row).getByRole('button', { name: 'Show more' })).toBeVisible();
  });
});

// @spec ACCESS-LIST-006
describe('requester text', () => {
  it('is shown as plain text', async () => {
    server.use(
      http.get(LIST, () =>
        HttpResponse.json({
          items: [
            request(5, {
              name: '<b>Bold</b> **Name**',
              reason: 'See https://evil.example and <img src=x onerror=alert(1)>',
            }),
          ],
          nextCursor: null,
        }),
      ),
    );
    listAsAdmin();
    const row = await screen.findByRole('row', { name: /Bold/ });

    expect(row).toHaveTextContent('<b>Bold</b> **Name**');
    expect(row).toHaveTextContent('See https://evil.example and <img src=x onerror=alert(1)>');
    expect(row.querySelector('b, strong, img')).toBeNull();
    expect(within(row).queryByRole('link')).toBeNull();
  });
});

// @spec ACCESS-LIST-007
describe('changing a request', () => {
  it('is never offered', async () => {
    listAsAdmin();
    await screen.findByText('Person 3');
    const main = screen.getByRole('main');
    const actions = new Set(
      within(main)
        .getAllByRole('button')
        .map((button) => button.textContent),
    );
    expect([...actions].sort()).toEqual(['Copy', 'Older', 'Show more']);
    expect(within(main).queryByRole('textbox')).toBeNull();
  });
});

// @spec ACCESS-LIST-008
describe('suspected spam', () => {
  it('switches to the first page of the other list and back', async () => {
    const { user } = listAsAdmin();
    await screen.findByText('Person 3');
    await user.click(screen.getByRole('button', { name: 'Older' }));
    await screen.findByText('Person 1');

    await user.click(screen.getByRole('checkbox', { name: 'Show suspected spam' }));
    expect(await screen.findByText('Bot')).toBeVisible();
    expect(Object.fromEntries(queries.at(-1) ?? [])).toEqual({
      limit: '25',
      suspectedSpam: 'true',
    });
    expect(screen.queryByRole('button', { name: 'Newer' })).toBeNull();

    await user.click(screen.getByRole('checkbox', { name: 'Show suspected spam' }));
    expect(await screen.findByText('Person 3')).toBeVisible();
  });
});

// @spec ACCESS-LIST-009
describe('copying an email', () => {
  it('copies it and says so', async () => {
    const { user } = listAsAdmin();
    await screen.findByText('Person 3');
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();

    await user.click(within(rows()[0] as HTMLElement).getByRole('button', { name: 'Copy' }));

    expect(writeText).toHaveBeenCalledWith('person3@acme.example');
    expect(await within(rows()[0] as HTMLElement).findByText('Copied')).toBeVisible();
  });

  it('says when the browser refuses', async () => {
    const { user } = listAsAdmin();
    await screen.findByText('Person 3');
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(
      new DOMException('no', 'NotAllowedError'),
    );

    await user.click(within(rows()[0] as HTMLElement).getByRole('button', { name: 'Copy' }));

    expect(await within(rows()[0] as HTMLElement).findByText("Couldn't copy")).toBeVisible();
  });
});

// @spec ACCESS-LIST-010
describe('an empty or failed page', () => {
  it('says there are no requests yet, or no suspected spam', async () => {
    server.use(http.get(LIST, () => HttpResponse.json({ items: [], nextCursor: null })));
    const { user } = listAsAdmin();

    expect(await screen.findByText('No access requests yet')).toBeVisible();
    await user.click(screen.getByRole('checkbox', { name: 'Show suspected spam' }));
    expect(await screen.findByText('No suspected spam')).toBeVisible();
  });

  it('shows the failure with a retry', async () => {
    let fail = true;
    server.use(
      http.get(LIST, () =>
        fail
          ? HttpResponse.json({ status: 500 }, { status: 500 })
          : HttpResponse.json({ items: PAGE_2, nextCursor: null }),
      ),
    );
    const { user } = listAsAdmin();

    expect(await screen.findByText("Couldn't load this data.")).toBeVisible();
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => {
      expect(screen.getByText('Person 1')).toBeVisible();
    });
  });
});
