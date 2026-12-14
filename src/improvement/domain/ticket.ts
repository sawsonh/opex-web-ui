import type { CalendarDate } from '../../shared/domain/dateRange';

export const MAX_TICKET_TITLE_LENGTH = 200;
/** Problem statement, root cause, and action description. */
export const MAX_TICKET_TEXT_LENGTH = 4000;
export const MAX_PERIOD_DAYS = 366;
export const TICKET_PAGE_SIZE = 25;
export const SOURCE_ITEM_LOOKBACK_DAYS = 365;

export type Phase = 'DEFINE' | 'MEASURE' | 'ANALYZE' | 'IMPROVE' | 'CONTROL';
export const PHASES: readonly Phase[] = ['DEFINE', 'MEASURE', 'ANALYZE', 'IMPROVE', 'CONTROL'];

export type Goal = 'INCREASE' | 'DECREASE';
export type ListFilter = 'OPEN' | 'CLOSED' | 'ALL';

export interface Period {
  readonly from: CalendarDate;
  readonly to: CalendarDate;
}

/** A reporting dimension's metric, for the whole tenant (`project: null`) or one source item. */
export interface TicketMetric {
  readonly area: string;
  readonly metric: string;
  readonly project: string | null;
}

/** The anomaly a feedback-opened ticket came from. */
export interface AnomalyOrigin {
  readonly reportId: string;
  readonly anomalyId: string;
  readonly sectionKey: string;
  readonly metric: string;
  readonly scope: string;
  readonly direction: string;
  readonly observation: string;
}

export interface Verification {
  readonly status: string;
  readonly baselineValue: number | null;
  readonly controlValue: number | null;
  readonly changePercent: number | null;
}

/** An RCA ticket as listed: everything but its verification. */
export interface RcaTicketSummary {
  readonly id: string;
  readonly title: string;
  readonly problem: string | null;
  readonly metric: TicketMetric | null;
  readonly goal: Goal | null;
  readonly baseline: Period | null;
  readonly rca: string | null;
  readonly control: Period | null;
  /** One of `PHASES`, or a value this UI doesn't know. */
  readonly phase: string;
  /** `OPEN` or `CLOSED`, or a value this UI doesn't know. */
  readonly state: string;
  readonly origin: AnomalyOrigin | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface RcaTicket extends RcaTicketSummary {
  readonly verification: Verification;
}

export interface ActionTicket {
  readonly id: string;
  readonly rcaTicketId: string;
  readonly title: string;
  readonly description: string | null;
  readonly status: string;
  readonly version: number;
}

export interface Page<T> {
  readonly items: readonly T[];
  readonly nextCursor: string | null;
}

/** The body of a ticket creation. */
export interface NewTicket {
  readonly title: string;
  readonly problem: string | null;
  readonly metric: TicketMetric | null;
  readonly goal: Goal | null;
}

/** The body of a ticket save: every editable field and the version it was made against. */
export interface TicketUpdate extends NewTicket {
  readonly baseline: Period | null;
  readonly rca: string | null;
  readonly control: Period | null;
  readonly version: number;
}

export interface NewAction {
  readonly title: string;
  readonly description: string | null;
}

export interface ActionUpdate extends NewAction {
  readonly status: string;
  readonly version: number;
}

export function isPhase(value: string): value is Phase {
  return (PHASES as readonly string[]).includes(value);
}
