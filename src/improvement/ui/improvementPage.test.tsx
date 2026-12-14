import { focusManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  DEVELOPMENT_VELOCITY_AREA,
  IMPROVEMENT_AREA,
  TENANT_A,
  TEST_ORIGIN,
  editor,
  renderShell,
} from '../../test/renderShell';
import type { ActionTicketDto, RcaTicketDto } from '../infrastructure/apiPaths';
import {
  OTHER_ID,
  REPORT_ID,
  TICKET_ID,
  actionDto,
  feedbackTicketDto,
  listed,
  ticketDto,
} from '../testing/fixtures';

const NEW_ID = '7c0480d6e2f81b78584bc4e9';
const TITLE = 'PR cycle time doubled in payments-api';
const FEEDBACK_TITLE = 'PR Cycle Time rose 17% to 32 hours.';

/* ---------- The fake API: tickets and actions held as the API would store them ---------- */

let listOrder: string[] = [];
let olderPage: string[] | null = null;
const tickets = new Map<string, RcaTicketDto>();
const ticketAnswers = new Map<string, () => Response>();
const actions = new Map<string, ActionTicketDto[]>();
let moreActions: ActionTicketDto[] | null = null;
let repositories: () => Response = () => repositoriesBody(['acme/api', 'acme/web']);
/** Overrides the next write's answer; `null` lets the fake API apply it. */
let refuseWrite: (() => Response) | null = null;
const writes: { method: string; path: string; body: unknown }[] = [];
const reads = { list: [] as URLSearchParams[], ticket: 0, repositories: [] as URLSearchParams[] };

function repositoriesBody(projects: string[]) {
  return HttpResponse.json({
    range: { from: '2025-12-09', to: '2026-12-09' },
    items: projects.map((project) => ({
      project,
      configured: true,
      dataThrough: null,
      metrics: [],
    })),
    nextCursor: null,
  });
}

function reset() {
  tickets.clear();
  ticketAnswers.clear();
  actions.clear();
  tickets.set(TICKET_ID, ticketDto());
  tickets.set(OTHER_ID, feedbackTicketDto());
  listOrder = [OTHER_ID, TICKET_ID];
  olderPage = null;
  actions.set(TICKET_ID, [actionDto()]);
  actions.set(OTHER_ID, []);
  moreActions = null;
  repositories = () => repositoriesBody(['acme/api', 'acme/web']);
  refuseWrite = null;
  writes.length = 0;
  reads.list.length = 0;
  reads.ticket = 0;
  reads.repositories.length = 0;
}
reset();

const problem = (type: string, extra: Record<string, unknown> = {}) =>
  HttpResponse.json({ type, title: 'Conflict', status: 409, ...extra }, { status: 409 });

/** Applies a write to the stored ticket, as the API would: version + 1. */
function stored(id: string, change: Partial<RcaTicketDto>) {
  const current = tickets.get(id) ?? ticketDto({ id });
  const next = { ...current, ...change, version: current.version + 1 };
  tickets.set(id, next);
  return HttpResponse.json(next);
}

async function recorded(request: Request, path: string): Promise<Response | null> {
  const body: unknown = request.method === 'GET' ? null : await request.json();
  writes.push({ method: request.method, path, body });
  const refusal = refuseWrite;
  refuseWrite = null;
  return refusal === null ? null : refusal();
}

const TICKETS = `${TEST_ORIGIN}/v1/tenants/:tenantId/improvement/rca-tickets`;
const server = setupServer(
  http.get(TICKETS, ({ request }) => {
    const query = new URL(request.url).searchParams;
    reads.list.push(query);
    const state = query.get('state');
    const ids = query.get('cursor') === 'older' ? (olderPage ?? []) : listOrder;
    const items = ids
      .map((id) => tickets.get(id))
      .filter((dto): dto is RcaTicketDto => dto !== undefined)
      .filter((dto) => state === null || dto.state === state)
      .map(listed);
    const more = query.get('cursor') === null && olderPage !== null;
    return HttpResponse.json({ items, nextCursor: more ? 'older' : null });
  }),
  http.post(TICKETS, async ({ request }) => {
    const refused = await recorded(request, 'rca-tickets');
    if (refused) return refused;
    const body = writes.at(-1)?.body as Pick<RcaTicketDto, 'title' | 'problem' | 'metric' | 'goal'>;
    const created = ticketDto({
      id: NEW_ID,
      ...body,
      baseline: null,
      rca: null,
      phase: 'DEFINE',
      version: 1,
    });
    tickets.set(NEW_ID, created);
    listOrder = [NEW_ID, ...listOrder];
    return HttpResponse.json(created, { status: 201 });
  }),
  http.get(`${TICKETS}/:ticketId`, ({ params }) => {
    reads.ticket += 1;
    const id = String(params.ticketId);
    const answer = ticketAnswers.get(id);
    if (answer) return answer();
    const found = tickets.get(id);
    return found ? HttpResponse.json(found) : HttpResponse.json(null, { status: 404 });
  }),
  http.put(`${TICKETS}/:ticketId`, async ({ request, params }) => {
    const refused = await recorded(request, 'ticket');
    if (refused) return refused;
    const fields: Partial<RcaTicketDto> = { ...(writes.at(-1)?.body as RcaTicketDto) };
    delete fields.version;
    return stored(String(params.ticketId), fields);
  }),
  http.post(`${TICKETS}/:ticketId/phase`, async ({ request, params }) => {
    const refused = await recorded(request, 'phase');
    if (refused) return refused;
    const { phase } = writes.at(-1)?.body as { phase: string };
    return stored(String(params.ticketId), { phase });
  }),
  http.post(`${TICKETS}/:ticketId/close`, async ({ request, params }) => {
    const refused = await recorded(request, 'close');
    return refused ?? stored(String(params.ticketId), { state: 'CLOSED' });
  }),
  http.post(`${TICKETS}/:ticketId/reopen`, async ({ request, params }) => {
    const refused = await recorded(request, 'reopen');
    return refused ?? stored(String(params.ticketId), { state: 'OPEN' });
  }),
  http.get(`${TICKETS}/:ticketId/actions`, ({ request, params }) => {
    const cursor = new URL(request.url).searchParams.get('cursor');
    if (cursor === 'more') return HttpResponse.json({ items: moreActions ?? [], nextCursor: null });
    return HttpResponse.json({
      items: actions.get(String(params.ticketId)) ?? [],
      nextCursor: moreActions === null ? null : 'more',
    });
  }),
  http.post(`${TICKETS}/:ticketId/actions`, async ({ request, params }) => {
    const refused = await recorded(request, 'actions');
    if (refused) return refused;
    const body = writes.at(-1)?.body as { title: string; description: string | null };
    const created = actionDto({ id: '7c0480d6e2f81b78584bc4f9', ...body });
    const id = String(params.ticketId);
    actions.set(id, [...(actions.get(id) ?? []), created]);
    return HttpResponse.json(created, { status: 201 });
  }),
  http.put(`${TICKETS}/:ticketId/actions/:actionId`, async ({ request, params }) => {
    const refused = await recorded(request, 'action');
    if (refused) return refused;
    const body = writes.at(-1)?.body as Omit<ActionTicketDto, 'id'>;
    const id = String(params.ticketId);
    const list = actions.get(id) ?? [];
    const next = list.map((action) =>
      action.id === params.actionId ? { ...action, ...body, version: action.version + 1 } : action,
    );
    actions.set(id, next);
    return HttpResponse.json(next.find((action) => action.id === params.actionId));
  }),
  http.get(
    `${TEST_ORIGIN}/v1/tenants/:tenantId/development-velocity/repositories`,
    ({ request }) => {
      reads.repositories.push(new URL(request.url).searchParams);
      return repositories();
    },
  ),
);
beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
afterEach(() => {
  server.resetHandlers();
  reset();
});
afterAll(() => {
  server.close();
});

/* ---------- Helpers ---------- */

function openImprovement(search = '') {
  return renderShell({
    path: `/t/${TENANT_A}/improvement${search}`,
    user: editor(),
    today: '2026-12-09',
    areas: [IMPROVEMENT_AREA, DEVELOPMENT_VELOCITY_AREA],
  });
}
type Shell = ReturnType<typeof openImprovement>;

const ticketList = () => screen.findByRole('region', { name: 'RCA tickets' });
const ticketView = (title = TITLE) => screen.findByRole('region', { name: title });
const ticketForm = async (title = TITLE) =>
  within(await ticketView(title)).findByRole('form', { name: 'Ticket details' });
const newTicketForm = () => screen.findByRole('form', { name: 'New ticket' });
const actionList = async (title = TITLE) =>
  within(await ticketView(title)).findByRole('region', { name: 'Action tickets' });
const optionsOf = (select: HTMLElement) =>
  within(select)
    .getAllByRole('option')
    .map((option) => option.textContent);
const setDate = (input: HTMLElement, value: string) => {
  fireEvent.change(input, { target: { value } });
};
const lastWrite = () => writes.at(-1);

/** Matches text that contains `text`. */
const containing = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

/** Waits until `field` is described by an error containing `text`. */
async function describedAs(field: HTMLElement, text: string) {
  await waitFor(() => {
    expect(field).toHaveAccessibleDescription(containing(text));
  });
}

async function typeInto(shell: Shell, field: HTMLElement, text: string) {
  await shell.user.clear(field);
  if (text !== '') await shell.user.type(field, text);
}

/* ---------- Access and routing ---------- */

// @spec DMAIC-AREA-003
describe('choosing a ticket', () => {
  it('shows the ticket the link names beside the list', async () => {
    openImprovement(`?ticket=${TICKET_ID}`);
    expect(await ticketView()).toBeVisible();
    expect(await ticketList()).toBeVisible();
  });

  it('shows the list alone without a ticket, or with a malformed one', async () => {
    openImprovement('?ticket=not-an-id');
    const list = await ticketList();
    await within(list).findAllByRole('link', { name: containing(TITLE) });
    expect(screen.queryByRole('region', { name: TITLE })).toBeNull();
    expect(reads.ticket).toBe(0);
  });

  it('opens a ticket from the list, keeping the filter', async () => {
    const shell = openImprovement('?state=ALL');
    const list = await ticketList();
    await shell.user.click(await within(list).findByRole('link', { name: containing(TITLE) }));
    expect(await ticketView()).toBeVisible();
    expect(shell.location()).toContain(`ticket=${TICKET_ID}`);
    expect(shell.location()).toContain('state=ALL');
  });
});

// @spec DMAIC-AREA-004
describe('a ticket that doesn’t exist', () => {
  it('says so and links to the list', async () => {
    const shell = openImprovement(`?ticket=${'f'.repeat(24)}`);
    expect(await screen.findByText("This ticket doesn't exist.")).toBeVisible();
    await shell.user.click(screen.getByRole('link', { name: 'Go to the ticket list' }));
    await waitFor(() => {
      expect(shell.location()).toBe(`/t/${TENANT_A}/improvement`);
    });
  });
});

// @spec DMAIC-AREA-005
describe('the new-ticket form', () => {
  it('opens from "New ticket", and takes precedence over a chosen ticket', async () => {
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    await ticketView();
    await shell.user.click(within(await ticketList()).getByRole('link', { name: 'New ticket' }));
    expect(await newTicketForm()).toBeVisible();
    expect(screen.queryByRole('region', { name: TITLE })).toBeNull();
  });
});

/* ---------- The ticket list ---------- */

// @spec DMAIC-LIST-001, DMAIC-LIST-002
describe('the list filter', () => {
  it('lists open tickets by default, with Open marked', async () => {
    openImprovement();
    const list = await ticketList();
    await waitFor(() => {
      expect(reads.list.at(-1)?.get('state')).toBe('OPEN');
    });
    expect(reads.list.at(-1)?.get('limit')).toBe('25');
    expect(within(list).getByRole('link', { name: 'Open' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(within(list).getByRole('link', { name: 'Closed' })).not.toHaveAttribute('aria-current');
  });

  it('lists closed tickets, or every ticket, by the filter chosen', async () => {
    const shell = openImprovement();
    const list = await ticketList();
    await shell.user.click(within(list).getByRole('link', { name: 'Closed' }));
    await waitFor(() => {
      expect(reads.list.at(-1)?.get('state')).toBe('CLOSED');
    });
    expect(shell.location()).toContain('state=CLOSED');
    await shell.user.click(within(list).getByRole('link', { name: 'All' }));
    await waitFor(() => {
      expect(shell.location()).toContain('state=ALL');
    });
    await waitFor(() => {
      expect(reads.list.at(-1)?.has('state')).toBe(false);
    });
  });

  it('treats an unknown filter as Open', async () => {
    openImprovement('?state=archived');
    await ticketList();
    await waitFor(() => {
      expect(reads.list.at(-1)?.get('state')).toBe('OPEN');
    });
  });
});

// @spec DMAIC-LIST-003, DMAIC-CAT-001
describe('a ticket list entry', () => {
  it('shows the title, phase, state, metric, origin, and opening date; the shown one is current', async () => {
    tickets.set(TICKET_ID, ticketDto({ state: 'CLOSED' }));
    openImprovement(`?state=ALL&ticket=${TICKET_ID}`);
    const list = await ticketList();
    const links = await within(list).findAllByRole('link', { name: /PR / });
    const [fromFeedback, closed] = links;
    expect(fromFeedback).toHaveTextContent(FEEDBACK_TITLE);
    expect(fromFeedback).toHaveTextContent('Define');
    expect(fromFeedback).toHaveTextContent('No metric yet');
    expect(fromFeedback).toHaveTextContent('From insights');
    expect(fromFeedback).toHaveTextContent('Opened Dec 2, 2026');
    expect(fromFeedback).not.toHaveAttribute('aria-current');
    expect(closed).toHaveTextContent('Improve');
    expect(closed).toHaveTextContent('Closed');
    expect(closed).toHaveTextContent('PR Cycle Time (mean) · acme/payments-api');
    expect(closed).not.toHaveTextContent('From insights');
    expect(closed).toHaveTextContent('Opened Nov 3, 2026');
    expect(closed).toHaveAttribute('aria-current', 'page');
  });
});

// @spec DMAIC-LIST-004
describe('older tickets', () => {
  it('load on request and append', async () => {
    tickets.set(NEW_ID, ticketDto({ id: NEW_ID, title: 'Slow first reviews' }));
    olderPage = [NEW_ID];
    const shell = openImprovement();
    const list = await ticketList();
    await shell.user.click(await within(list).findByRole('button', { name: 'Show older tickets' }));
    expect(
      await within(list).findByRole('link', { name: containing('Slow first reviews') }),
    ).toBeVisible();
    expect(within(list).queryByRole('button', { name: 'Show older tickets' })).toBeNull();
  });
});

// @spec DMAIC-LIST-005
describe('an empty list', () => {
  it('says so for each filter', async () => {
    listOrder = [];
    const shell = openImprovement();
    const list = await ticketList();
    expect(await within(list).findByText('No open tickets.')).toBeVisible();
    await shell.user.click(within(list).getByRole('link', { name: 'Closed' }));
    expect(await within(list).findByText('No closed tickets.')).toBeVisible();
    await shell.user.click(within(list).getByRole('link', { name: 'All' }));
    expect(await within(list).findByText('No tickets yet.')).toBeVisible();
  });
});

// @spec DMAIC-LIST-006
describe('a list that can’t be read', () => {
  it('shows the failure with a retry and still shows the ticket', async () => {
    server.use(http.get(TICKETS, () => new HttpResponse(null, { status: 503 })));
    openImprovement(`?ticket=${TICKET_ID}`);
    const list = await ticketList();
    expect(await within(list).findByRole('button', { name: 'Retry' })).toBeVisible();
    expect(await ticketView()).toBeVisible();
  });
});

/* ---------- The RCA ticket view ---------- */

// @spec DMAIC-VIEW-001
describe('the ticket header', () => {
  it('shows the phases with the current one marked, the state, and its dates', async () => {
    openImprovement(`?ticket=${TICKET_ID}`);
    const view = await ticketView();
    const phases = within(view).getByRole('list', { name: 'Phases' });
    const steps = within(phases).getAllByRole('listitem');
    expect(steps.map((step) => step.textContent)).toEqual([
      'Define',
      'Measure',
      'Analyze',
      'Improve',
      'Control',
    ]);
    expect(steps[3]).toHaveAttribute('aria-current', 'step');
    expect(steps[2]).not.toHaveAttribute('aria-current');
    expect(within(view).getByText('Open')).toBeVisible();
    expect(within(view).getByText('Opened Nov 3, 2026')).toBeVisible();
    expect(within(view).getByText('Updated Dec 1, 2026')).toBeVisible();
  });
});

// @spec DMAIC-VIEW-002
describe('a ticket in a phase this UI doesn’t know', () => {
  it('shows the phase as sent and no phase controls', async () => {
    tickets.set(TICKET_ID, ticketDto({ phase: 'SUSTAIN' }));
    openImprovement(`?ticket=${TICKET_ID}`);
    const view = await ticketView();
    expect(within(view).getByText('SUSTAIN')).toBeVisible();
    expect(within(view).queryByRole('button', { name: /^Move/ })).toBeNull();
    expect(within(view).queryByLabelText('Move back to')).toBeNull();
  });
});

// @spec DMAIC-VIEW-003
describe('a ticket opened by anomaly feedback', () => {
  it('shows the anomaly and links to its report', async () => {
    openImprovement(`?ticket=${OTHER_ID}`);
    const view = await ticketView(FEEDBACK_TITLE);
    expect(within(view).getByText('Opened from anomaly feedback')).toBeVisible();
    expect(within(view).getAllByText(FEEDBACK_TITLE).length).toBeGreaterThan(0);
    expect(within(view).getByText(containing('combined · Up'))).toBeVisible();
    expect(within(view).getByRole('link', { name: 'Open the report' })).toHaveAttribute(
      'href',
      `/t/${TENANT_A}/insights?report=${REPORT_ID}`,
    );
  });

  it('shows no origin on a ticket opened in Improvement', async () => {
    openImprovement(`?ticket=${TICKET_ID}`);
    const view = await ticketView();
    expect(within(view).queryByText('Opened from anomaly feedback')).toBeNull();
  });
});

// @spec DMAIC-VIEW-004
describe('a ticket that can’t be read', () => {
  it('shows the failure with a retry', async () => {
    ticketAnswers.set(TICKET_ID, () => new HttpResponse(null, { status: 503 }));
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    const retry = await screen.findByRole('button', { name: 'Retry' });
    ticketAnswers.clear();
    await shell.user.click(retry);
    expect(await ticketView()).toBeVisible();
  });
});

/* ---------- The metric catalog ---------- */

// @spec DMAIC-CAT-002
describe('a metric the catalog doesn’t know', () => {
  it('is shown by area and id, and kept when the ticket is saved', async () => {
    tickets.set(
      TICKET_ID,
      ticketDto({ metric: { area: 'code-quality', metric: 'bugs', project: null } }),
    );
    const shell = openImprovement(`?state=ALL&ticket=${TICKET_ID}`);
    const list = await ticketList();
    expect(await within(list).findByText(containing('code-quality / bugs'))).toBeVisible();
    const form = await ticketForm();
    expect(within(form).getByText('Metric: code-quality / bugs')).toBeVisible();
    expect(within(form).queryByLabelText('Dimension')).toBeNull();
    await typeInto(shell, within(form).getByLabelText('Title'), 'Bugs doubled');
    await shell.user.click(within(form).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(lastWrite()?.body).toMatchObject({
        title: 'Bugs doubled',
        metric: { area: 'code-quality', metric: 'bugs', project: null },
      });
    });
  });

  it('can be replaced by choosing another metric', async () => {
    tickets.set(
      TICKET_ID,
      ticketDto({ metric: { area: 'code-quality', metric: 'bugs', project: null } }),
    );
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    const form = await ticketForm();
    await shell.user.click(within(form).getByRole('button', { name: 'Choose another metric' }));
    expect(within(form).getByLabelText('Dimension')).toBeVisible();
  });

  it('shows its verification values as plain numbers', async () => {
    tickets.set(
      TICKET_ID,
      ticketDto({
        metric: { area: 'code-quality', metric: 'bugs', project: null },
        phase: 'CONTROL',
        control: { from: '2026-11-01', to: '2026-11-30' },
        verification: {
          status: 'VERIFIED',
          baselineValue: 1250,
          controlValue: 900,
          changePercent: -28,
        },
      }),
    );
    openImprovement(`?ticket=${TICKET_ID}`);
    const verification = within(await ticketView()).getByRole('region', { name: 'Verification' });
    expect(verification).toHaveTextContent('Baseline 1,250');
    expect(verification).toHaveTextContent('Control 900');
  });
});

// @spec DMAIC-CAT-003, DMAIC-CAT-004
describe('choosing a ticket’s metric', () => {
  it('offers the dimensions, then their metrics, then their scopes', async () => {
    const shell = openImprovement('?new');
    const form = await newTicketForm();
    const dimension = within(form).getByLabelText('Dimension');
    expect(optionsOf(dimension)).toEqual(['None', 'Development Velocity']);
    await shell.user.selectOptions(dimension, 'Development Velocity');
    const metric = within(form).getByLabelText('Metric');
    expect(optionsOf(metric)).toEqual([
      'Choose a metric',
      'PR Cycle Time (mean)',
      'Time to First Engagement (mean)',
      'First Engagement → Merge (mean)',
      'PR Complexity: Lines Changed (mean)',
      'PR Complexity: Files Changed (mean)',
      'Comments per 100 Lines',
    ]);
    await shell.user.selectOptions(metric, 'PR Cycle Time (mean)');
    const scope = within(form).getByLabelText('Scope');
    await waitFor(() => {
      expect(optionsOf(scope)).toEqual(['All repositories', 'acme/api', 'acme/web']);
    });
    const query = reads.repositories.at(-1);
    expect(query?.get('from')).toBe('2025-12-09');
    expect(query?.get('to')).toBe('2026-12-09');
  });

  it('clears the metric and scope when the dimension changes', async () => {
    const shell = openImprovement('?new');
    const form = await newTicketForm();
    await shell.user.selectOptions(
      within(form).getByLabelText('Dimension'),
      'Development Velocity',
    );
    await shell.user.selectOptions(within(form).getByLabelText('Metric'), 'PR Cycle Time (mean)');
    await shell.user.selectOptions(within(form).getByLabelText('Dimension'), 'None');
    expect(within(form).queryByLabelText('Metric')).toBeNull();
    await shell.user.selectOptions(
      within(form).getByLabelText('Dimension'),
      'Development Velocity',
    );
    expect(within(form).getByLabelText('Metric')).toHaveValue('');
  });

  it('keeps a stored scope the source items no longer list', async () => {
    openImprovement(`?ticket=${TICKET_ID}`);
    const scope = within(await ticketForm()).getByLabelText('Scope');
    await waitFor(() => {
      expect(optionsOf(scope)).toEqual([
        'All repositories',
        'acme/api',
        'acme/web',
        'acme/payments-api',
      ]);
    });
    expect(scope).toHaveValue('acme/payments-api');
  });
});

// @spec DMAIC-CAT-005
describe('source items that can’t be read', () => {
  it('leave the whole tenant and the stored scope, with a retry', async () => {
    repositories = () => new HttpResponse(null, { status: 503 });
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    const form = await ticketForm();
    const retry = await within(form).findByRole('button', { name: 'Retry' });
    expect(optionsOf(within(form).getByLabelText('Scope'))).toEqual([
      'All repositories',
      'acme/payments-api',
    ]);
    repositories = () => repositoriesBody(['acme/api']);
    await shell.user.click(retry);
    await waitFor(() => {
      expect(optionsOf(within(form).getByLabelText('Scope'))).toEqual([
        'All repositories',
        'acme/api',
        'acme/payments-api',
      ]);
    });
  });
});

// @spec DMAIC-CAT-006
describe('the goal', () => {
  it('follows a chosen metric’s better direction while unset', async () => {
    const shell = openImprovement('?new');
    const form = await newTicketForm();
    await shell.user.selectOptions(
      within(form).getByLabelText('Dimension'),
      'Development Velocity',
    );
    await shell.user.selectOptions(within(form).getByLabelText('Metric'), 'PR Cycle Time (mean)');
    const goal = within(form).getByRole('radiogroup', { name: 'Goal' });
    expect(within(goal).getByRole('radio', { name: 'Decrease' })).toBeChecked();
  });

  it('stays unset for a metric with no better direction', async () => {
    const shell = openImprovement('?new');
    const form = await newTicketForm();
    await shell.user.selectOptions(
      within(form).getByLabelText('Dimension'),
      'Development Velocity',
    );
    await shell.user.selectOptions(within(form).getByLabelText('Metric'), 'Comments per 100 Lines');
    const goal = within(form).getByRole('radiogroup', { name: 'Goal' });
    expect(within(goal).getByRole('radio', { name: 'Decrease' })).not.toBeChecked();
    expect(within(goal).getByRole('radio', { name: 'Increase' })).not.toBeChecked();
  });

  it('is left alone once set', async () => {
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    const form = await ticketForm();
    const goal = within(form).getByRole('radiogroup', { name: 'Goal' });
    await shell.user.click(within(goal).getByRole('radio', { name: 'Increase' }));
    await shell.user.selectOptions(
      within(form).getByLabelText('Metric'),
      'Time to First Engagement (mean)',
    );
    expect(within(goal).getByRole('radio', { name: 'Increase' })).toBeChecked();
  });
});

/* ---------- Creating an RCA ticket ---------- */

// @spec DMAIC-NEW-001, DMAIC-NEW-002, DMAIC-NEW-003
describe('creating a ticket', () => {
  it('sends the ticket and opens it', async () => {
    const shell = openImprovement('?new');
    const form = await newTicketForm();
    await shell.user.type(within(form).getByLabelText('Title'), '  Slow first reviews ');
    await shell.user.type(within(form).getByLabelText('Problem'), '   ');
    await shell.user.selectOptions(
      within(form).getByLabelText('Dimension'),
      'Development Velocity',
    );
    await shell.user.selectOptions(
      within(form).getByLabelText('Metric'),
      'Time to First Engagement (mean)',
    );
    await waitFor(() => {
      expect(optionsOf(within(form).getByLabelText('Scope'))).toContain('acme/web');
    });
    await shell.user.selectOptions(within(form).getByLabelText('Scope'), 'acme/web');
    await shell.user.click(within(form).getByRole('button', { name: 'Create ticket' }));

    await waitFor(() => {
      expect(lastWrite()).toEqual({
        method: 'POST',
        path: 'rca-tickets',
        body: {
          title: 'Slow first reviews',
          problem: null,
          metric: {
            area: 'development-velocity',
            metric: 'pr-time-to-first-engagement',
            project: 'acme/web',
          },
          goal: 'DECREASE',
        },
      });
    });
    expect(await ticketView('Slow first reviews')).toBeVisible();
    expect(shell.location()).toContain(`ticket=${NEW_ID}`);
    expect(
      await within(await ticketList()).findByRole('link', {
        name: containing('Slow first reviews'),
      }),
    ).toBeVisible();
  });

  it('sends no metric or goal when none is chosen', async () => {
    const shell = openImprovement('?new');
    const form = await newTicketForm();
    await shell.user.type(within(form).getByLabelText('Title'), 'Slow first reviews');
    await shell.user.click(within(form).getByRole('button', { name: 'Create ticket' }));
    await waitFor(() => {
      expect(lastWrite()?.body).toEqual({
        title: 'Slow first reviews',
        problem: null,
        metric: null,
        goal: null,
      });
    });
  });

  it('needs a title, within 200 characters, and a problem within 4,000', async () => {
    const shell = openImprovement('?new');
    const form = await newTicketForm();
    await shell.user.click(within(form).getByRole('button', { name: 'Create ticket' }));
    await describedAs(within(form).getByLabelText('Title'), 'Enter a title');
    fireEvent.change(within(form).getByLabelText('Title'), { target: { value: 'x'.repeat(201) } });
    fireEvent.change(within(form).getByLabelText('Problem'), {
      target: { value: 'y'.repeat(4001) },
    });
    await shell.user.click(within(form).getByRole('button', { name: 'Create ticket' }));
    await describedAs(within(form).getByLabelText('Title'), '1 character over the limit');
    await describedAs(within(form).getByLabelText('Problem'), '1 character over the limit');
    expect(writes).toEqual([]);
  });
});

// @spec DMAIC-NEW-004
describe('a new ticket from a chart', () => {
  it('starts with the linked metric, scope, and goal', async () => {
    openImprovement('?new&area=development-velocity&metric=pr-cycle-time&project=acme%2Fapi');
    const form = await newTicketForm();
    expect(within(form).getByLabelText('Dimension')).toHaveValue('development-velocity');
    expect(within(form).getByLabelText('Metric')).toHaveValue('pr-cycle-time');
    expect(within(form).getByLabelText('Scope')).toHaveValue('acme/api');
    const goal = within(form).getByRole('radiogroup', { name: 'Goal' });
    expect(within(goal).getByRole('radio', { name: 'Decrease' })).toBeChecked();
  });

  it('starts for the whole tenant without a scope', async () => {
    openImprovement('?new&area=development-velocity&metric=pr-cycle-time');
    const form = await newTicketForm();
    expect(within(form).getByLabelText('Scope')).toHaveValue('');
  });

  it('ignores a metric the catalog doesn’t know', async () => {
    openImprovement('?new&area=code-quality&metric=bugs');
    const form = await newTicketForm();
    expect(within(form).getByLabelText('Dimension')).toHaveValue('');
    expect(within(form).queryByLabelText('Metric')).toBeNull();
  });
});

/* ---------- Editing an RCA ticket ---------- */

// @spec DMAIC-EDIT-001, DMAIC-EDIT-005, DMAIC-EDIT-006
describe('saving a ticket', () => {
  it('starts from the stored ticket', async () => {
    openImprovement(`?ticket=${TICKET_ID}`);
    const form = await ticketForm();
    expect(within(form).getByLabelText('Title')).toHaveValue(TITLE);
    expect(within(form).getByLabelText('Problem')).toHaveValue(
      'Reviews wait days for a second reviewer.',
    );
    expect(within(form).getByLabelText('Dimension')).toHaveValue('development-velocity');
    expect(within(form).getByLabelText('Metric')).toHaveValue('pr-cycle-time');
    expect(within(form).getByLabelText('Baseline start')).toHaveValue('2026-09-01');
    expect(within(form).getByLabelText('Baseline end')).toHaveValue('2026-09-30');
    expect(within(form).getByLabelText('Root cause')).toHaveValue(
      'One reviewer covers the whole service.',
    );
    expect(within(form).getByLabelText('Control start')).toHaveValue('');
  });

  it('sends every field with the form’s version and shows the saved ticket', async () => {
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    const form = await ticketForm();
    await typeInto(shell, within(form).getByLabelText('Problem'), '  ');
    setDate(within(form).getByLabelText('Control start'), '2026-11-01');
    setDate(within(form).getByLabelText('Control end'), '2026-11-30');
    await typeInto(shell, within(form).getByLabelText('Title'), 'Cycle time doubled');
    await shell.user.click(within(form).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(lastWrite()).toEqual({
        method: 'PUT',
        path: 'ticket',
        body: {
          title: 'Cycle time doubled',
          problem: null,
          metric: {
            area: 'development-velocity',
            metric: 'pr-cycle-time',
            project: 'acme/payments-api',
          },
          goal: 'DECREASE',
          baseline: { from: '2026-09-01', to: '2026-09-30' },
          rca: 'One reviewer covers the whole service.',
          control: { from: '2026-11-01', to: '2026-11-30' },
          version: 4,
        },
      });
    });
    expect(await ticketView('Cycle time doubled')).toBeVisible();
    expect(
      await within(await ticketList()).findByRole('link', {
        name: containing('Cycle time doubled'),
      }),
    ).toBeVisible();
  });
});

// @spec DMAIC-EDIT-002
describe('a period in the ticket form', () => {
  it('needs both dates or neither', async () => {
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    const form = await ticketForm();
    setDate(within(form).getByLabelText('Control start'), '2026-11-01');
    await shell.user.click(within(form).getByRole('button', { name: 'Save changes' }));
    await describedAs(within(form).getByLabelText('Control end'), 'Choose both dates or neither.');
    expect(writes).toEqual([]);
  });

  it('starts on or before its end, and covers at most 366 days', async () => {
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    const form = await ticketForm();
    setDate(within(form).getByLabelText('Control start'), '2026-11-30');
    setDate(within(form).getByLabelText('Control end'), '2026-11-01');
    await shell.user.click(within(form).getByRole('button', { name: 'Save changes' }));
    await describedAs(
      within(form).getByLabelText('Control start'),
      'The start must be on or before the end.',
    );
    setDate(within(form).getByLabelText('Baseline start'), '2025-01-01');
    setDate(within(form).getByLabelText('Baseline end'), '2026-01-02');
    await shell.user.click(within(form).getByRole('button', { name: 'Save changes' }));
    await describedAs(within(form).getByLabelText('Baseline start'), 'Choose at most 366 days.');
    expect(writes).toEqual([]);
  });
});

// @spec DMAIC-EDIT-003
describe('the control period in the ticket form', () => {
  it('starts after the baseline ends', async () => {
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    const form = await ticketForm();
    setDate(within(form).getByLabelText('Control start'), '2026-09-30');
    setDate(within(form).getByLabelText('Control end'), '2026-10-30');
    await shell.user.click(within(form).getByRole('button', { name: 'Save changes' }));
    await describedAs(
      within(form).getByLabelText('Control start'),
      'The control period must start after the baseline ends.',
    );
    expect(writes).toEqual([]);
  });
});

// @spec DMAIC-EDIT-004
describe('fields the ticket’s phase depends on', () => {
  it('can’t be emptied in or past the phase they open', async () => {
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    const form = await ticketForm();
    await typeInto(shell, within(form).getByLabelText('Root cause'), '');
    setDate(within(form).getByLabelText('Baseline start'), '');
    setDate(within(form).getByLabelText('Baseline end'), '');
    await shell.user.selectOptions(within(form).getByLabelText('Dimension'), 'None');
    await shell.user.click(within(form).getByRole('button', { name: 'Save changes' }));
    await describedAs(
      within(form).getByLabelText('Root cause'),
      'Needed from the Improve phase on.',
    );
    await describedAs(
      within(form).getByLabelText('Baseline start'),
      'Needed from the Analyze phase on.',
    );
    await describedAs(
      within(form).getByLabelText('Dimension'),
      'Needed from the Measure phase on.',
    );
    expect(writes).toEqual([]);
  });

  it('may be emptied in an earlier phase', async () => {
    tickets.set(TICKET_ID, ticketDto({ phase: 'MEASURE' }));
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    const form = await ticketForm();
    await typeInto(shell, within(form).getByLabelText('Root cause'), '');
    await shell.user.click(within(form).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(lastWrite()?.body).toMatchObject({ rca: null });
    });
  });
});

// @spec DMAIC-EDIT-007
describe('a stored ticket that changes', () => {
  it('replaces a clean form', async () => {
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    const view = await ticketView();
    await shell.user.click(within(view).getByRole('button', { name: 'Move to Control' }));
    await waitFor(() => {
      expect(lastWrite()?.path).toBe('phase');
    });
    const form = await ticketForm();
    await typeInto(shell, within(form).getByLabelText('Title'), 'Renamed');
    await shell.user.click(within(form).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(lastWrite()?.body).toMatchObject({ title: 'Renamed', version: 5 });
    });
  });

  it('leaves unsaved changes and their version alone', async () => {
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    const form = await ticketForm();
    await typeInto(shell, within(form).getByLabelText('Title'), 'Mine');
    tickets.set(TICKET_ID, ticketDto({ title: 'Theirs', version: 9 }));
    ticketAnswers.set(TICKET_ID, () => HttpResponse.json(tickets.get(TICKET_ID)));
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(() => {
      expect(reads.ticket).toBeGreaterThan(1);
    });
    expect(within(await ticketForm('Theirs')).getByLabelText('Title')).toHaveValue('Mine');
    await shell.user.click(
      within(await ticketForm('Theirs')).getByRole('button', { name: 'Save changes' }),
    );
    await waitFor(() => {
      expect(lastWrite()?.body).toMatchObject({ title: 'Mine', version: 4 });
    });
  });
});

// @spec DMAIC-EDIT-008
describe('a ticket save the API rejects', () => {
  it('shows each error on its field and keeps every value', async () => {
    refuseWrite = () =>
      HttpResponse.json(
        {
          type: 'urn:opex:problem:validation',
          title: 'Invalid',
          status: 400,
          errors: [
            {
              pointer: '/metric/project',
              code: 'NOT_ALLOWED',
              detail: 'Not a repository of this tenant.',
            },
            { pointer: '/baseline/to', code: 'OUT_OF_RANGE', detail: 'Too long.' },
          ],
        },
        { status: 400 },
      );
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    const form = await ticketForm();
    await typeInto(shell, within(form).getByLabelText('Title'), 'Mine');
    await shell.user.click(within(form).getByRole('button', { name: 'Save changes' }));
    expect(await within(form).findAllByText('Not a repository of this tenant.')).not.toHaveLength(
      0,
    );
    expect(within(form).getByLabelText('Scope')).toHaveAccessibleDescription(
      containing('Not a repository of this tenant.'),
    );
    expect(within(form).getByLabelText('Baseline end')).toHaveAccessibleDescription(
      containing('Too long.'),
    );
    expect(within(form).getByLabelText('Title')).toHaveValue('Mine');
  });
});

// @spec DMAIC-EDIT-009
describe('a ticket save that conflicts', () => {
  it('keeps every value and offers the latest version', async () => {
    refuseWrite = () => problem('urn:opex:problem:conflict');
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    const form = await ticketForm();
    await typeInto(shell, within(form).getByLabelText('Title'), 'Mine');
    tickets.set(TICKET_ID, ticketDto({ title: 'Theirs', version: 9 }));
    await shell.user.click(within(form).getByRole('button', { name: 'Save changes' }));
    expect(await within(form).findByText('This changed since you opened it.')).toBeVisible();
    expect(within(form).getByLabelText('Title')).toHaveValue('Mine');
    await shell.user.click(within(form).getByRole('button', { name: 'Load latest version' }));
    const dialog = await screen.findByRole('alertdialog');
    await shell.user.click(within(dialog).getByRole('button', { name: 'Replace' }));
    const latest = await ticketForm('Theirs');
    await waitFor(() => {
      expect(within(latest).getByLabelText('Title')).toHaveValue('Theirs');
    });
  });
});

// @spec DMAIC-EDIT-010
describe('a closed ticket', () => {
  it('shows its fields as text and says to reopen it', async () => {
    tickets.set(TICKET_ID, ticketDto({ state: 'CLOSED' }));
    openImprovement(`?ticket=${TICKET_ID}`);
    const view = await ticketView();
    expect(
      within(view).getByText('This ticket is closed. Reopen it to make changes.'),
    ).toBeVisible();
    expect(within(view).queryByRole('form', { name: 'Ticket details' })).toBeNull();
    expect(within(view).getByText('Reviews wait days for a second reviewer.')).toBeVisible();
    expect(within(view).getByText('PR Cycle Time (mean) · acme/payments-api')).toBeVisible();
    expect(within(view).getByText('One reviewer covers the whole service.')).toBeVisible();
  });
});

// @spec DMAIC-EDIT-011
describe('choosing another ticket with unsaved changes', () => {
  it('doesn’t ask, and the changes come back with the ticket', async () => {
    const shell = openImprovement(`?state=ALL&ticket=${TICKET_ID}`);
    const form = await ticketForm();
    await typeInto(shell, within(form).getByLabelText('Title'), 'Mine');
    const list = await ticketList();
    await shell.user.click(within(list).getByRole('link', { name: containing(FEEDBACK_TITLE) }));
    expect(await ticketView(FEEDBACK_TITLE)).toBeVisible();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await shell.user.click(within(list).getByRole('link', { name: containing(TITLE) }));
    const restored = await ticketForm();
    expect(
      await within(restored).findByText(containing('Restored your unsaved changes')),
    ).toBeVisible();
    expect(within(restored).getByLabelText('Title')).toHaveValue('Mine');
  });
});

/* ---------- Phases and state ---------- */

// @spec DMAIC-PHASE-001, DMAIC-PHASE-004, DMAIC-PHASE-006
describe('moving forward', () => {
  it('sends the next phase with the shown version and shows the result', async () => {
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    const view = await ticketView();
    await shell.user.click(within(view).getByRole('button', { name: 'Move to Control' }));
    await waitFor(() => {
      expect(lastWrite()).toEqual({
        method: 'POST',
        path: 'phase',
        body: { phase: 'CONTROL', version: 4 },
      });
    });
    const steps = within(await ticketView()).getAllByRole('listitem');
    await waitFor(() => {
      expect(steps[4]).toHaveAttribute('aria-current', 'step');
    });
    expect(within(await ticketView()).queryByRole('button', { name: /^Move to/ })).toBeNull();
  });
});

// @spec DMAIC-PHASE-002
describe('a forward move whose gate isn’t met', () => {
  it('is disabled and names what it needs', async () => {
    openImprovement(`?ticket=${OTHER_ID}`);
    const view = await ticketView(FEEDBACK_TITLE);
    const move = within(view).getByRole('button', { name: 'Move to Measure' });
    expect(move).toBeDisabled();
    expect(move).toHaveAccessibleDescription('Needs a metric and a goal first.');
  });
});

// @spec DMAIC-PHASE-003
describe('moving back', () => {
  it('offers every earlier phase and moves without asking', async () => {
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    const view = await ticketView();
    const back = within(view).getByLabelText('Move back to');
    expect(optionsOf(back)).toEqual(['Define', 'Measure', 'Analyze']);
    await shell.user.selectOptions(back, 'Measure');
    await shell.user.click(within(view).getByRole('button', { name: 'Move' }));
    await waitFor(() => {
      expect(lastWrite()?.body).toEqual({ phase: 'MEASURE', version: 4 });
    });
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('isn’t offered in Define', async () => {
    openImprovement(`?ticket=${OTHER_ID}`);
    const view = await ticketView(FEEDBACK_TITLE);
    expect(within(view).queryByLabelText('Move back to')).toBeNull();
  });
});

// @spec DMAIC-PHASE-005, DMAIC-PHASE-006
describe('closing and reopening', () => {
  it('closes and reopens without asking', async () => {
    const shell = openImprovement(`?state=ALL&ticket=${TICKET_ID}`);
    const view = await ticketView();
    await shell.user.click(within(view).getByRole('button', { name: 'Close ticket' }));
    await waitFor(() => {
      expect(lastWrite()).toEqual({ method: 'POST', path: 'close', body: { version: 4 } });
    });
    const closed = await ticketView();
    expect(await within(closed).findByText('Closed')).toBeVisible();
    expect(within(closed).queryByRole('button', { name: /^Move/ })).toBeNull();
    await shell.user.click(await within(closed).findByRole('button', { name: 'Reopen ticket' }));
    await waitFor(() => {
      expect(lastWrite()).toEqual({ method: 'POST', path: 'reopen', body: { version: 5 } });
    });
    expect(
      await within(await ticketView()).findByRole('button', { name: 'Close ticket' }),
    ).toBeVisible();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

// @spec DMAIC-PHASE-007
describe('phase controls with unsaved changes', () => {
  it('are disabled until the changes are saved or discarded', async () => {
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    const view = await ticketView();
    const form = await ticketForm();
    await typeInto(shell, within(form).getByLabelText('Title'), 'Mine');
    for (const name of ['Move to Control', 'Move', 'Close ticket']) {
      const button = within(view).getByRole('button', { name });
      expect(button).toBeDisabled();
      expect(button).toHaveAccessibleDescription(containing('Save or discard your changes first.'));
    }
    await typeInto(shell, within(form).getByLabelText('Title'), TITLE);
    expect(within(view).getByRole('button', { name: 'Close ticket' })).toBeEnabled();
  });
});

// @spec DMAIC-PHASE-008
describe('a phase, state, or action request in flight', () => {
  it('disables every phase, state, and action status control', async () => {
    let release = () => {};
    server.use(
      http.post(`${TICKETS}/:ticketId/close`, async () => {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return HttpResponse.json(ticketDto({ state: 'CLOSED', version: 5 }));
      }),
    );
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    const view = await ticketView();
    const actionsRegion = await actionList();
    await within(actionsRegion).findByRole('button', { name: 'Mark done' });
    await shell.user.click(within(view).getByRole('button', { name: 'Close ticket' }));
    expect(within(view).getByRole('button', { name: 'Close ticket' })).toBeDisabled();
    expect(within(view).getByRole('button', { name: 'Move to Control' })).toBeDisabled();
    expect(within(actionsRegion).getByRole('button', { name: 'Mark done' })).toBeDisabled();
    release();
  });
});

// @spec DMAIC-PHASE-009
describe('a phase or state change the API refuses', () => {
  it('reloads the ticket and names the missing fields of a phase gate', async () => {
    refuseWrite = () => problem('urn:opex:problem:phase-gate', { missing: ['baseline'] });
    tickets.set(TICKET_ID, ticketDto({ phase: 'MEASURE' }));
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    const view = await ticketView();
    const before = reads.ticket;
    await shell.user.click(within(view).getByRole('button', { name: 'Move to Analyze' }));
    expect(await screen.findByText('To move to Analyze, first set a baseline.')).toBeVisible();
    expect(reads.ticket).toBeGreaterThan(before);
  });

  it('says a closed ticket must be reopened', async () => {
    refuseWrite = () => problem('urn:opex:problem:ticket-closed');
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    const view = await ticketView();
    await shell.user.click(within(view).getByRole('button', { name: 'Move to Control' }));
    expect(
      await screen.findByText('This ticket is closed. Reopen it to make changes.'),
    ).toBeVisible();
  });

  it('says the ticket changed for any other conflict', async () => {
    refuseWrite = () => problem('urn:opex:problem:conflict');
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    const view = await ticketView();
    await shell.user.click(within(view).getByRole('button', { name: 'Close ticket' }));
    expect(
      await screen.findByText('This ticket changed since you opened it, so nothing was changed.'),
    ).toBeVisible();
  });
});

/* ---------- Verification ---------- */

// @spec DMAIC-VER-001, DMAIC-VER-002
describe('verification in Control', () => {
  it('shows the outcome with the values behind it, in the metric’s unit', async () => {
    tickets.set(
      TICKET_ID,
      ticketDto({
        phase: 'CONTROL',
        control: { from: '2026-11-01', to: '2026-11-30' },
        verification: {
          status: 'VERIFIED',
          baselineValue: 1920,
          controlValue: 960,
          changePercent: -50,
        },
      }),
    );
    openImprovement(`?ticket=${TICKET_ID}`);
    const verification = within(await ticketView()).getByRole('region', { name: 'Verification' });
    expect(verification).toHaveTextContent('Verified');
    expect(verification).toHaveTextContent('Baseline 1.3 d');
    expect(verification).toHaveTextContent('Sep 1 – 30, 2026');
    expect(verification).toHaveTextContent('Control 16.0 h');
    expect(verification).toHaveTextContent('Nov 1 – 30, 2026');
    expect(verification).toHaveTextContent('Change −50.0%');
  });

  it('shows only the status when the API gives no values, open or closed', async () => {
    tickets.set(TICKET_ID, ticketDto({ phase: 'CONTROL', state: 'CLOSED' }));
    openImprovement(`?ticket=${TICKET_ID}`);
    const verification = within(await ticketView()).getByRole('region', { name: 'Verification' });
    expect(verification).toHaveTextContent(
      'Not started — set a control period to verify the improvement.',
    );
    expect(verification).not.toHaveTextContent('Baseline');
    expect(verification).not.toHaveTextContent('Change');
  });
});

// @spec DMAIC-VER-003
describe('verification before Control', () => {
  it('isn’t shown', async () => {
    openImprovement(`?ticket=${TICKET_ID}`);
    const view = await ticketView();
    expect(within(view).queryByRole('region', { name: 'Verification' })).toBeNull();
  });
});

/* ---------- Action tickets ---------- */

// @spec DMAIC-ACT-001
describe('the action list', () => {
  it('lists each action with its title, description, and status', async () => {
    actions.set(TICKET_ID, [
      actionDto(),
      actionDto({
        id: '7c0480d6e2f81b78584bc4f2',
        title: 'Add a reviewer',
        description: null,
        status: 'DONE',
      }),
    ]);
    openImprovement(`?ticket=${TICKET_ID}`);
    const region = await actionList();
    const first = await within(region).findByRole('article', { name: 'Split the review rota' });
    expect(first).toHaveTextContent('Two reviewers per week.');
    expect(first).toHaveTextContent('Open');
    expect(within(region).getByRole('article', { name: 'Add a reviewer' })).toHaveTextContent(
      'Done',
    );
  });

  it('says when there are none, and loads more on request', async () => {
    const shell = openImprovement(`?ticket=${OTHER_ID}`);
    expect(
      await within(await actionList(FEEDBACK_TITLE)).findByText('No actions yet.'),
    ).toBeVisible();
    shell.unmount();
    moreActions = [actionDto({ id: '7c0480d6e2f81b78584bc4f3', title: 'Pair on reviews' })];
    const again = openImprovement(`?ticket=${TICKET_ID}`);
    const region = await actionList();
    await again.user.click(
      await within(region).findByRole('button', { name: 'Show more actions' }),
    );
    expect(await within(region).findByRole('article', { name: 'Pair on reviews' })).toBeVisible();
  });
});

// @spec DMAIC-ACT-002, DMAIC-ACT-003
describe('adding an action', () => {
  it('sends the action and lists it', async () => {
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    const region = await actionList();
    await shell.user.click(within(region).getByRole('button', { name: 'Add an action' }));
    const form = within(region).getByRole('form', { name: 'New action' });
    await shell.user.type(within(form).getByLabelText('Title'), ' Pair on reviews ');
    await shell.user.click(within(form).getByRole('button', { name: 'Add action' }));
    await waitFor(() => {
      expect(lastWrite()).toEqual({
        method: 'POST',
        path: 'actions',
        body: { title: 'Pair on reviews', description: null },
      });
    });
    expect(await within(region).findByRole('article', { name: 'Pair on reviews' })).toBeVisible();
  });

  it('isn’t offered on a closed ticket', async () => {
    tickets.set(TICKET_ID, ticketDto({ state: 'CLOSED' }));
    openImprovement(`?ticket=${TICKET_ID}`);
    const region = await actionList();
    await within(region).findByRole('article', { name: 'Split the review rota' });
    expect(within(region).queryByRole('button', { name: 'Add an action' })).toBeNull();
    expect(within(region).queryByRole('button', { name: 'Mark done' })).toBeNull();
    expect(within(region).queryByRole('button', { name: 'Edit' })).toBeNull();
  });

  it('keeps the typed action when the ticket was closed meanwhile', async () => {
    refuseWrite = () => problem('urn:opex:problem:ticket-closed');
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    const region = await actionList();
    await shell.user.click(within(region).getByRole('button', { name: 'Add an action' }));
    const form = within(region).getByRole('form', { name: 'New action' });
    await shell.user.type(within(form).getByLabelText('Title'), 'Pair on reviews');
    await shell.user.click(within(form).getByRole('button', { name: 'Add action' }));
    expect(
      await screen.findByText('This ticket is closed. Reopen it to make changes.'),
    ).toBeVisible();
  });
});

// @spec DMAIC-ACT-004
describe('marking an action done or open', () => {
  it('sends the other status with the stored text and version', async () => {
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    const region = await actionList();
    const action = await within(region).findByRole('article', { name: 'Split the review rota' });
    await shell.user.click(within(action).getByRole('button', { name: 'Mark done' }));
    await waitFor(() => {
      expect(lastWrite()).toEqual({
        method: 'PUT',
        path: 'action',
        body: {
          title: 'Split the review rota',
          description: 'Two reviewers per week.',
          status: 'DONE',
          version: 1,
        },
      });
    });
    const done = await within(region).findByRole('button', { name: 'Mark open' });
    await shell.user.click(done);
    await waitFor(() => {
      expect(lastWrite()?.body).toMatchObject({ status: 'OPEN', version: 2 });
    });
  });
});

// @spec DMAIC-ACT-005
describe('editing an action', () => {
  it('sends the new text with the stored status and its version', async () => {
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    const region = await actionList();
    const action = await within(region).findByRole('article', { name: 'Split the review rota' });
    await shell.user.click(within(action).getByRole('button', { name: 'Edit' }));
    const form = within(region).getByRole('form', { name: 'Edit action' });
    await typeInto(shell, within(form).getByLabelText('Description'), '');
    await shell.user.click(within(form).getByRole('button', { name: 'Save action' }));
    await waitFor(() => {
      expect(lastWrite()).toEqual({
        method: 'PUT',
        path: 'action',
        body: { title: 'Split the review rota', description: null, status: 'OPEN', version: 1 },
      });
    });
  });

  it('keeps the text and offers the latest version on a conflict', async () => {
    refuseWrite = () => problem('urn:opex:problem:conflict');
    const shell = openImprovement(`?ticket=${TICKET_ID}`);
    const region = await actionList();
    const action = await within(region).findByRole('article', { name: 'Split the review rota' });
    await shell.user.click(within(action).getByRole('button', { name: 'Edit' }));
    const form = within(region).getByRole('form', { name: 'Edit action' });
    await typeInto(shell, within(form).getByLabelText('Title'), 'Mine');
    await shell.user.click(within(form).getByRole('button', { name: 'Save action' }));
    expect(await within(form).findByText('This changed since you opened it.')).toBeVisible();
    expect(within(form).getByLabelText('Title')).toHaveValue('Mine');
    expect(within(form).getByRole('button', { name: 'Load latest version' })).toBeVisible();
  });
});
