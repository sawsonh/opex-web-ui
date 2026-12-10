import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  DEVELOPMENT_VELOCITY_AREA,
  IMPROVEMENT_AREA,
  TENANT_A,
  TEST_ORIGIN,
  editor,
  renderShell,
} from '../../test/renderShell';
import { TICKET_ID, actionDto, listed, ticketDto } from '../testing/fixtures';

/** A viewer who may read improvement tickets but not write them. */
vi.mock('../../platform/auth/capabilities', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../platform/auth/capabilities')>();
  return {
    ...original,
    can: (...args: Parameters<typeof original.can>) =>
      args[1] === 'writeImprovementTickets' ? false : original.can(...args),
  };
});

const TITLE = 'PR cycle time doubled in payments-api';
const TICKETS = `${TEST_ORIGIN}/v1/tenants/:tenantId/improvement/rca-tickets`;
const server = setupServer(
  http.get(TICKETS, () =>
    HttpResponse.json({ items: [listed(ticketDto({ phase: 'CONTROL' }))], nextCursor: null }),
  ),
  http.get(`${TICKETS}/:ticketId`, () =>
    HttpResponse.json(
      ticketDto({
        phase: 'CONTROL',
        control: { from: '2026-11-01', to: '2026-11-30' },
        verification: {
          status: 'NOT_VERIFIED',
          baselineValue: 1920,
          controlValue: 1800,
          changePercent: -6.25,
        },
      }),
    ),
  ),
  http.get(`${TICKETS}/:ticketId/actions`, () =>
    HttpResponse.json({ items: [actionDto()], nextCursor: null }),
  ),
);
beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
afterEach(() => {
  server.resetHandlers();
});
afterAll(() => {
  server.close();
});

function openImprovement(search: string) {
  return renderShell({
    path: `/t/${TENANT_A}/improvement${search}`,
    user: editor(),
    today: '2026-12-09',
    areas: [IMPROVEMENT_AREA, DEVELOPMENT_VELOCITY_AREA],
  });
}

// @spec DMAIC-AREA-006
describe('a viewer who may not write tickets', () => {
  it('reads the ticket, its verification, and its actions as text, with no controls', async () => {
    openImprovement(`?ticket=${TICKET_ID}`);
    const view = await screen.findByRole('region', { name: TITLE });
    expect(within(view).getByText('PR Cycle Time (mean) · acme/payments-api')).toBeVisible();
    expect(within(view).getByRole('region', { name: 'Verification' })).toHaveTextContent(
      'Not verified',
    );
    const actions = within(view).getByRole('region', { name: 'Action tickets' });
    expect(
      await within(actions).findByRole('article', { name: 'Split the review rota' }),
    ).toBeVisible();
    expect(within(view).queryByRole('form')).toBeNull();
    expect(within(view).queryByRole('button')).toBeNull();
    expect(within(view).queryByLabelText('Move back to')).toBeNull();
    expect(screen.queryByRole('link', { name: 'New ticket' })).toBeNull();
  });

  it('is shown the list for a new-ticket link', async () => {
    openImprovement('?new');
    const list = await screen.findByRole('region', { name: 'RCA tickets' });
    expect(await within(list).findByRole('link', { name: new RegExp(TITLE) })).toBeVisible();
    expect(screen.queryByRole('form', { name: 'New ticket' })).toBeNull();
  });
});
