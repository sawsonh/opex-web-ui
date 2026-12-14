import { describe, expect, it } from 'vitest';
import type { RcaTicket } from './ticket';
import { BLANK_TICKET, newActionOf, newTicketOf, ticketUpdateOf, ticketValues } from './ticketForm';

const TICKET: RcaTicket = {
  id: 't1',
  title: 'PR cycle time doubled',
  problem: null,
  metric: { area: 'development-velocity', metric: 'pr-cycle-time', project: null },
  goal: 'DECREASE',
  baseline: { from: '2026-09-01', to: '2026-09-30' },
  rca: 'One reviewer.',
  control: null,
  phase: 'IMPROVE',
  state: 'OPEN',
  origin: null,
  version: 4,
  createdAt: '2026-11-03T17:00:00Z',
  updatedAt: '2026-12-01T18:30:00Z',
  verification: {
    status: 'NOT_STARTED',
    baselineValue: null,
    controlValue: null,
    changePercent: null,
  },
};

// @spec DMAIC-EDIT-001
describe('a stored ticket as form values', () => {
  it('fills each field, empty where unset, with the ticket’s version', () => {
    expect(ticketValues(TICKET)).toEqual({
      title: 'PR cycle time doubled',
      problem: '',
      area: 'development-velocity',
      metric: 'pr-cycle-time',
      project: '',
      goal: 'DECREASE',
      baselineFrom: '2026-09-01',
      baselineTo: '2026-09-30',
      rca: 'One reviewer.',
      controlFrom: '',
      controlTo: '',
      version: 4,
    });
  });
});

// @spec DMAIC-NEW-002
describe('the creation body', () => {
  it('trims text and sends unset parts as null', () => {
    expect(newTicketOf({ ...BLANK_TICKET, title: '  Slow reviews ', problem: '   ' })).toEqual({
      title: 'Slow reviews',
      problem: null,
      metric: null,
      goal: null,
    });
  });

  it('sends the chosen metric for one source item or the whole tenant', () => {
    const chosen = {
      ...BLANK_TICKET,
      title: 'Slow reviews',
      problem: ' Waits. ',
      area: 'development-velocity',
      metric: 'pr-cycle-time',
      goal: 'DECREASE' as const,
    };
    expect(newTicketOf(chosen)).toEqual({
      title: 'Slow reviews',
      problem: 'Waits.',
      metric: { area: 'development-velocity', metric: 'pr-cycle-time', project: null },
      goal: 'DECREASE',
    });
    expect(newTicketOf({ ...chosen, project: 'acme/api' }).metric).toEqual({
      area: 'development-velocity',
      metric: 'pr-cycle-time',
      project: 'acme/api',
    });
  });
});

// @spec DMAIC-EDIT-005
describe('the save body', () => {
  it('sends every field, periods as from and to or null, and the form’s version', () => {
    expect(
      ticketUpdateOf({
        ...ticketValues(TICKET),
        rca: '  ',
        controlFrom: '2026-11-01',
        controlTo: '2026-11-30',
      }),
    ).toEqual({
      title: 'PR cycle time doubled',
      problem: null,
      metric: { area: 'development-velocity', metric: 'pr-cycle-time', project: null },
      goal: 'DECREASE',
      baseline: { from: '2026-09-01', to: '2026-09-30' },
      rca: null,
      control: { from: '2026-11-01', to: '2026-11-30' },
      version: 4,
    });
  });
});

// @spec DMAIC-ACT-002
describe('an action’s body', () => {
  it('trims text and sends an empty description as null', () => {
    expect(newActionOf({ title: ' Split the rota ', description: ' ' })).toEqual({
      title: 'Split the rota',
      description: null,
    });
    expect(newActionOf({ title: 'Split', description: ' Two reviewers. ' })).toEqual({
      title: 'Split',
      description: 'Two reviewers.',
    });
  });
});
