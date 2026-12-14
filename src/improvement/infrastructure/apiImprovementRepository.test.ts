import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../platform/api/apiError';
import { createApiClient } from '../../platform/api/createApiClient';
import type { TenantId } from '../../shared/domain/tenantId';
import { TicketRefused } from '../application/improvementRepository';
import {
  ACTION_ID,
  REPORT_ID,
  TICKET_ID,
  actionDto,
  feedbackTicketDto,
  listed,
  ticketDto,
} from '../testing/fixtures';
import { createImprovementRepository } from './apiImprovementRepository';

const TENANT = 'aaaaaaaaaaaaaaaaaaaaaaaa' as TenantId;
const ROOT = `http://localhost/v1/tenants/${TENANT}`;
const TICKETS = `${ROOT}/improvement/rca-tickets`;

const received: Request[] = [];
const server = setupServer();
server.events.on('request:start', ({ request }) => {
  received.push(request.clone());
});
beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
afterEach(() => {
  server.resetHandlers();
  received.length = 0;
});
afterAll(() => {
  server.close();
});

function repository() {
  return createImprovementRepository(
    createApiClient<object>({
      origin: 'http://localhost',
      credentials: {
        mode: () => 'signedIn',
        accessToken: () => Promise.resolve('token'),
        tenantScope: () => ({ kind: 'all' }),
        sessionRejected: vi.fn(),
        demoRejected: vi.fn(),
      },
    }),
  );
}

const problem = (type: string, extra: Record<string, unknown> = {}) =>
  HttpResponse.json({ type, title: 'Conflict', status: 409, ...extra }, { status: 409 });

const lastBody = async () => (await received.at(-1)?.json()) as unknown;
const lastUrl = () => new URL(received.at(-1)?.url ?? '');

// @spec DMAIC-API-001
describe('reading tickets', () => {
  it('maps a ticket with its verification', async () => {
    server.use(
      http.get(`${TICKETS}/${TICKET_ID}`, () =>
        HttpResponse.json(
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
        ),
      ),
    );
    expect(await repository().ticket(TENANT, TICKET_ID)).toEqual({
      id: TICKET_ID,
      title: 'PR cycle time doubled in payments-api',
      problem: 'Reviews wait days for a second reviewer.',
      metric: {
        area: 'development-velocity',
        metric: 'pr-cycle-time',
        project: 'acme/payments-api',
      },
      goal: 'DECREASE',
      baseline: { from: '2026-09-01', to: '2026-09-30' },
      rca: 'One reviewer covers the whole service.',
      control: { from: '2026-11-01', to: '2026-11-30' },
      phase: 'CONTROL',
      state: 'OPEN',
      origin: null,
      version: 4,
      createdAt: '2026-11-03T17:00:00Z',
      updatedAt: '2026-12-01T18:30:00Z',
      verification: {
        status: 'VERIFIED',
        baselineValue: 1920,
        controlValue: 960,
        changePercent: -50,
      },
    });
  });

  it('maps a feedback-opened ticket’s anomaly as its origin', async () => {
    server.use(http.get(`${TICKETS}/${TICKET_ID}`, () => HttpResponse.json(feedbackTicketDto())));
    const ticket = await repository().ticket(TENANT, TICKET_ID);
    expect(ticket.origin).toEqual({
      reportId: REPORT_ID,
      anomalyId: 'a1',
      sectionKey: 'development_velocity',
      metric: 'totalCycleTimeMinutes',
      scope: 'combined',
      direction: 'UP',
      observation: 'PR Cycle Time rose 17% to 32 hours.',
    });
  });

  it('lists a page with the filter and cursor', async () => {
    server.use(
      http.get(TICKETS, () =>
        HttpResponse.json({ items: [listed(ticketDto())], nextCursor: 'next' }),
      ),
    );
    const page = await repository().tickets(TENANT, 'CLOSED', 'here');
    expect(Object.fromEntries(lastUrl().searchParams)).toEqual({
      limit: '25',
      state: 'CLOSED',
      cursor: 'here',
    });
    expect(page.nextCursor).toBe('next');
    expect(page.items[0]).toMatchObject({ id: TICKET_ID, phase: 'IMPROVE' });
    expect(page.items[0]).not.toHaveProperty('verification');
  });

  it('lists every ticket without a state filter', async () => {
    server.use(http.get(TICKETS, () => HttpResponse.json({ items: [], nextCursor: null })));
    await repository().tickets(TENANT, null, null);
    expect(Object.fromEntries(lastUrl().searchParams)).toEqual({ limit: '25' });
  });

  it('lists a ticket’s actions', async () => {
    server.use(
      http.get(`${TICKETS}/${TICKET_ID}/actions`, () =>
        HttpResponse.json({ items: [actionDto()], nextCursor: null }),
      ),
    );
    expect(await repository().actions(TENANT, TICKET_ID, null)).toEqual({
      items: [
        {
          id: ACTION_ID,
          rcaTicketId: TICKET_ID,
          title: 'Split the review rota',
          description: 'Two reviewers per week.',
          status: 'OPEN',
          version: 1,
        },
      ],
      nextCursor: null,
    });
    expect(Object.fromEntries(lastUrl().searchParams)).toEqual({ limit: '25' });
  });

  it('reads a dimension’s source items for a range', async () => {
    server.use(
      http.get(`${ROOT}/development-velocity/repositories`, () =>
        HttpResponse.json({
          range: { from: '2025-12-09', to: '2026-12-09' },
          items: [
            { project: 'acme/api', configured: true, dataThrough: null, metrics: [] },
            { project: 'acme/payments-api', configured: false, dataThrough: null, metrics: [] },
          ],
          nextCursor: null,
        }),
      ),
    );
    expect(
      await repository().sourceItems(TENANT, 'development-velocity', 'repositories', {
        from: '2025-12-09',
        to: '2026-12-09',
      }),
    ).toEqual(['acme/api', 'acme/payments-api']);
    expect(Object.fromEntries(lastUrl().searchParams)).toEqual({
      from: '2025-12-09',
      to: '2026-12-09',
    });
  });
});

// @spec DMAIC-API-001
describe('writing tickets', () => {
  it('sends each write to its route with its body', async () => {
    server.use(
      http.post(TICKETS, () => HttpResponse.json(ticketDto(), { status: 201 })),
      http.put(`${TICKETS}/${TICKET_ID}`, () => HttpResponse.json(ticketDto())),
      http.post(`${TICKETS}/${TICKET_ID}/phase`, () => HttpResponse.json(ticketDto())),
      http.post(`${TICKETS}/${TICKET_ID}/close`, () => HttpResponse.json(ticketDto())),
      http.post(`${TICKETS}/${TICKET_ID}/reopen`, () => HttpResponse.json(ticketDto())),
      http.post(`${TICKETS}/${TICKET_ID}/actions`, () =>
        HttpResponse.json(actionDto(), { status: 201 }),
      ),
      http.put(`${TICKETS}/${TICKET_ID}/actions/${ACTION_ID}`, () =>
        HttpResponse.json(actionDto()),
      ),
    );
    const repo = repository();
    const created = { title: 'T', problem: null, metric: null, goal: null } as const;
    await repo.create(TENANT, created);
    expect(await lastBody()).toEqual(created);
    const update = { ...created, baseline: null, rca: 'R', control: null, version: 4 };
    await repo.update(TENANT, TICKET_ID, update);
    expect(await lastBody()).toEqual(update);
    await repo.movePhase(TENANT, TICKET_ID, 'CONTROL', 4);
    expect(await lastBody()).toEqual({ phase: 'CONTROL', version: 4 });
    await repo.close(TENANT, TICKET_ID, 5);
    expect(lastUrl().pathname).toMatch(/\/close$/);
    expect(await lastBody()).toEqual({ version: 5 });
    await repo.reopen(TENANT, TICKET_ID, 6);
    expect(lastUrl().pathname).toMatch(/\/reopen$/);
    await repo.createAction(TENANT, TICKET_ID, { title: 'A', description: null });
    expect(await lastBody()).toEqual({ title: 'A', description: null });
    await repo.updateAction(TENANT, TICKET_ID, ACTION_ID, {
      title: 'A',
      description: null,
      status: 'DONE',
      version: 1,
    });
    expect(await lastBody()).toEqual({ title: 'A', description: null, status: 'DONE', version: 1 });
  });

  it('turns a phase-gate refusal into TicketRefused with the missing fields', async () => {
    server.use(
      http.post(`${TICKETS}/${TICKET_ID}/phase`, () =>
        problem('urn:opex:problem:phase-gate', { missing: ['baseline'] }),
      ),
    );
    const error: unknown = await repository()
      .movePhase(TENANT, TICKET_ID, 'ANALYZE', 2)
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(TicketRefused);
    expect(error).toMatchObject({ reason: 'phase-gate', missing: ['baseline'] });
  });

  it('turns a closed-ticket refusal into TicketRefused', async () => {
    server.use(
      http.post(`${TICKETS}/${TICKET_ID}/actions`, () => problem('urn:opex:problem:ticket-closed')),
    );
    const error: unknown = await repository()
      .createAction(TENANT, TICKET_ID, { title: 'A', description: null })
      .catch((caught: unknown) => caught);
    expect(error).toMatchObject({ reason: 'ticket-closed', missing: [] });
  });

  it('passes a version conflict through unchanged', async () => {
    server.use(http.put(`${TICKETS}/${TICKET_ID}`, () => problem('urn:opex:problem:conflict')));
    const error: unknown = await repository()
      .update(TENANT, TICKET_ID, {
        title: 'T',
        problem: null,
        metric: null,
        goal: null,
        baseline: null,
        rca: null,
        control: null,
        version: 1,
      })
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ kind: 'conflict' });
  });
});
