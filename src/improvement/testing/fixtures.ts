import type { ActionTicketDto, RcaTicketDto } from '../infrastructure/apiPaths';

export const TICKET_ID = '7c0480d6e2f81b78584bc4e1';
export const OTHER_ID = '7c0480d6e2f81b78584bc4e2';
export const ACTION_ID = '7c0480d6e2f81b78584bc4f1';
export const REPORT_ID = '6b0480d6e2f81b78584bc4d6';

const CREATED = { subject: 'sub-ed', pool: 'main', at: '2026-11-03T17:00:00Z' };
const UPDATED = { subject: 'sub-ed', pool: 'main', at: '2026-12-01T18:30:00Z' };

/** An open RCA ticket in Improve, on PR Cycle Time for one repository, with every field set. */
export function ticketDto(overrides: Partial<RcaTicketDto> = {}): RcaTicketDto {
  return {
    id: TICKET_ID,
    title: 'PR cycle time doubled in payments-api',
    problem: 'Reviews wait days for a second reviewer.',
    metric: { area: 'development-velocity', metric: 'pr-cycle-time', project: 'acme/payments-api' },
    goal: 'DECREASE',
    baseline: { from: '2026-09-01', to: '2026-09-30' },
    rca: 'One reviewer covers the whole service.',
    control: null,
    phase: 'IMPROVE',
    state: 'OPEN',
    reportId: null,
    anomalyId: null,
    anomaly: null,
    version: 4,
    created: CREATED,
    updated: UPDATED,
    verification: {
      status: 'NOT_STARTED',
      baselineValue: null,
      controlValue: null,
      changePercent: null,
    },
    ...overrides,
  };
}

/** A ticket opened by anomaly feedback: no metric yet, the write-up, and its anomaly. */
export function feedbackTicketDto(overrides: Partial<RcaTicketDto> = {}): RcaTicketDto {
  return ticketDto({
    id: OTHER_ID,
    title: 'PR Cycle Time rose 17% to 32 hours.',
    problem: null,
    metric: null,
    goal: null,
    baseline: null,
    rca: 'Reviews waited on one reviewer.',
    phase: 'DEFINE',
    reportId: REPORT_ID,
    anomalyId: 'a1',
    anomaly: {
      sectionKey: 'development_velocity',
      metric: 'totalCycleTimeMinutes',
      scope: 'combined',
      direction: 'UP',
      observation: 'PR Cycle Time rose 17% to 32 hours.',
    },
    version: 1,
    created: { ...CREATED, at: '2026-12-02T17:14:00Z' },
    updated: { ...CREATED, at: '2026-12-02T17:14:00Z' },
    ...overrides,
  });
}

export function actionDto(overrides: Partial<ActionTicketDto> = {}): ActionTicketDto {
  return {
    id: ACTION_ID,
    rcaTicketId: TICKET_ID,
    title: 'Split the review rota',
    description: 'Two reviewers per week.',
    status: 'OPEN',
    version: 1,
    created: CREATED,
    updated: CREATED,
    ...overrides,
  };
}

/** A list entry: the list doesn't carry verification. */
export function listed(dto: RcaTicketDto): RcaTicketDto {
  const entry = { ...dto };
  delete entry.verification;
  return entry;
}
