import type { DateRange } from '../../shared/domain/dateRange';
import type { TenantId } from '../../shared/domain/tenantId';
import type {
  ActionTicket,
  ActionUpdate,
  NewAction,
  NewTicket,
  Page,
  Phase,
  RcaTicket,
  RcaTicketSummary,
  TicketUpdate,
} from '../domain/ticket';

/** A ticket write the API refused because of the ticket's phase gate or its closed state. */
export class TicketRefused extends Error {
  readonly reason: 'phase-gate' | 'ticket-closed';
  /** For a phase gate, the API's names of the fields the move needs. */
  readonly missing: readonly string[];

  constructor(reason: 'phase-gate' | 'ticket-closed', missing: readonly string[] = []) {
    super(reason === 'phase-gate' ? 'The phase gate is not met.' : 'The ticket is closed.');
    this.name = 'TicketRefused';
    this.reason = reason;
    this.missing = missing;
  }
}

export interface ImprovementRepository {
  tickets(
    tenantId: TenantId,
    state: 'OPEN' | 'CLOSED' | null,
    cursor: string | null,
  ): Promise<Page<RcaTicketSummary>>;
  ticket(tenantId: TenantId, ticketId: string): Promise<RcaTicket>;
  create(tenantId: TenantId, ticket: NewTicket): Promise<RcaTicket>;
  update(tenantId: TenantId, ticketId: string, update: TicketUpdate): Promise<RcaTicket>;
  movePhase(
    tenantId: TenantId,
    ticketId: string,
    phase: Phase,
    version: number,
  ): Promise<RcaTicket>;
  close(tenantId: TenantId, ticketId: string, version: number): Promise<RcaTicket>;
  reopen(tenantId: TenantId, ticketId: string, version: number): Promise<RcaTicket>;
  actions(tenantId: TenantId, ticketId: string, cursor: string | null): Promise<Page<ActionTicket>>;
  createAction(tenantId: TenantId, ticketId: string, action: NewAction): Promise<ActionTicket>;
  updateAction(
    tenantId: TenantId,
    ticketId: string,
    actionId: string,
    update: ActionUpdate,
  ): Promise<ActionTicket>;
  /** A dimension's source items (`project` keys) for a range, in the API's order. */
  sourceItems(
    tenantId: TenantId,
    area: string,
    path: string,
    range: DateRange,
  ): Promise<readonly string[]>;
}
