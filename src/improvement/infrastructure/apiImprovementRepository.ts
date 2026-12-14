import { useMemo } from 'react';
import { useApiClient } from '../../platform/api/apiClientContext';
import { isApiError } from '../../platform/api/apiError';
import type { ApiClient } from '../../platform/api/createApiClient';
import { TicketRefused, type ImprovementRepository } from '../application/improvementRepository';
import {
  TICKET_PAGE_SIZE,
  type ActionTicket,
  type RcaTicket,
  type RcaTicketSummary,
} from '../domain/ticket';
import type { ActionTicketDto, ImprovementPaths, RcaTicketDto } from './apiPaths';

const PHASE_GATE = 'urn:opex:problem:phase-gate';
const TICKET_CLOSED = 'urn:opex:problem:ticket-closed';
const NOT_STARTED = {
  status: 'NOT_STARTED',
  baselineValue: null,
  controlValue: null,
  changePercent: null,
};

function summaryOf(dto: RcaTicketDto): RcaTicketSummary {
  return {
    id: dto.id,
    title: dto.title,
    problem: dto.problem,
    metric: dto.metric === null ? null : { ...dto.metric },
    goal: dto.goal,
    baseline: dto.baseline === null ? null : { ...dto.baseline },
    rca: dto.rca,
    control: dto.control === null ? null : { ...dto.control },
    phase: dto.phase,
    state: dto.state,
    origin:
      dto.reportId === null || dto.anomaly === null
        ? null
        : { reportId: dto.reportId, anomalyId: dto.anomalyId ?? '', ...dto.anomaly },
    version: dto.version,
    createdAt: dto.created.at,
    updatedAt: dto.updated.at,
  };
}

/** A served RCA ticket in the domain's terms; one without verification reads as not started. */
// @spec DMAIC-API-001
export function ticketOf(dto: RcaTicketDto): RcaTicket {
  return { ...summaryOf(dto), verification: { ...(dto.verification ?? NOT_STARTED) } };
}

function actionOf(dto: ActionTicketDto): ActionTicket {
  return {
    id: dto.id,
    rcaTicketId: dto.rcaTicketId,
    title: dto.title,
    description: dto.description,
    status: dto.status,
    version: dto.version,
  };
}

/** A phase-gate or closed-ticket refusal becomes `TicketRefused`; others pass through. */
function refusedOrSame(error: unknown): unknown {
  if (!isApiError(error) || error.kind !== 'conflict') return error;
  const problem = error.details.problem;
  if (problem?.type === PHASE_GATE) {
    const missing = Array.isArray(problem.missing)
      ? problem.missing.filter((field): field is string => typeof field === 'string')
      : [];
    return new TicketRefused('phase-gate', missing);
  }
  if (problem?.type === TICKET_CLOSED) return new TicketRefused('ticket-closed');
  return error;
}

async function writing<T>(call: Promise<T>): Promise<T> {
  try {
    return await call;
  } catch (error) {
    throw refusedOrSame(error);
  }
}

const paging = (cursor: string | null) =>
  cursor === null ? { limit: TICKET_PAGE_SIZE } : { limit: TICKET_PAGE_SIZE, cursor };

/** Improvement over the API client. */
// @spec DMAIC-API-001
export function createImprovementRepository(
  api: ApiClient<ImprovementPaths>,
): ImprovementRepository {
  const ticketPath = (tenantId: string, rcaTicketId: string) => ({
    params: { path: { tenantId, rcaTicketId } },
  });
  return {
    async tickets(tenantId, state, cursor) {
      const query = state === null ? paging(cursor) : { ...paging(cursor), state };
      const page = await api.call(
        api.client.GET('/tenants/{tenantId}/improvement/rca-tickets', {
          params: { path: { tenantId }, query },
        }),
      );
      return { items: page.items.map(summaryOf), nextCursor: page.nextCursor };
    },
    async ticket(tenantId, rcaTicketId) {
      return ticketOf(
        await api.call(
          api.client.GET(
            '/tenants/{tenantId}/improvement/rca-tickets/{rcaTicketId}',
            ticketPath(tenantId, rcaTicketId),
          ),
        ),
      );
    },
    async create(tenantId, ticket) {
      return ticketOf(
        await writing(
          api.call(
            api.client.POST('/tenants/{tenantId}/improvement/rca-tickets', {
              params: { path: { tenantId } },
              body: { ...ticket, metric: ticket.metric === null ? null : { ...ticket.metric } },
            }),
          ),
        ),
      );
    },
    async update(tenantId, rcaTicketId, update) {
      return ticketOf(
        await writing(
          api.call(
            api.client.PUT('/tenants/{tenantId}/improvement/rca-tickets/{rcaTicketId}', {
              ...ticketPath(tenantId, rcaTicketId),
              body: {
                ...update,
                metric: update.metric === null ? null : { ...update.metric },
                baseline: update.baseline === null ? null : { ...update.baseline },
                control: update.control === null ? null : { ...update.control },
              },
            }),
          ),
        ),
      );
    },
    async movePhase(tenantId, rcaTicketId, phase, version) {
      return ticketOf(
        await writing(
          api.call(
            api.client.POST('/tenants/{tenantId}/improvement/rca-tickets/{rcaTicketId}/phase', {
              ...ticketPath(tenantId, rcaTicketId),
              body: { phase, version },
            }),
          ),
        ),
      );
    },
    async close(tenantId, rcaTicketId, version) {
      return ticketOf(
        await writing(
          api.call(
            api.client.POST('/tenants/{tenantId}/improvement/rca-tickets/{rcaTicketId}/close', {
              ...ticketPath(tenantId, rcaTicketId),
              body: { version },
            }),
          ),
        ),
      );
    },
    async reopen(tenantId, rcaTicketId, version) {
      return ticketOf(
        await writing(
          api.call(
            api.client.POST('/tenants/{tenantId}/improvement/rca-tickets/{rcaTicketId}/reopen', {
              ...ticketPath(tenantId, rcaTicketId),
              body: { version },
            }),
          ),
        ),
      );
    },
    async actions(tenantId, rcaTicketId, cursor) {
      const page = await api.call(
        api.client.GET('/tenants/{tenantId}/improvement/rca-tickets/{rcaTicketId}/actions', {
          params: { path: { tenantId, rcaTicketId }, query: paging(cursor) },
        }),
      );
      return { items: page.items.map(actionOf), nextCursor: page.nextCursor };
    },
    async createAction(tenantId, rcaTicketId, action) {
      return actionOf(
        await writing(
          api.call(
            api.client.POST('/tenants/{tenantId}/improvement/rca-tickets/{rcaTicketId}/actions', {
              ...ticketPath(tenantId, rcaTicketId),
              body: { ...action },
            }),
          ),
        ),
      );
    },
    async updateAction(tenantId, rcaTicketId, actionTicketId, update) {
      return actionOf(
        await writing(
          api.call(
            api.client.PUT(
              '/tenants/{tenantId}/improvement/rca-tickets/{rcaTicketId}/actions/{actionTicketId}',
              {
                params: { path: { tenantId, rcaTicketId, actionTicketId } },
                body: { ...update },
              },
            ),
          ),
        ),
      );
    },
    async sourceItems(tenantId, area, sourceItems, range) {
      const dto = await api.call(
        api.client.GET('/tenants/{tenantId}/{area}/{sourceItems}', {
          params: {
            path: { tenantId, area, sourceItems },
            query: { from: range.from, to: range.to },
          },
        }),
      );
      return dto.items.map((item) => item.project);
    },
  };
}

export function useImprovementRepository(): ImprovementRepository {
  const api = useApiClient<ImprovementPaths>();
  return useMemo(() => createImprovementRepository(api), [api]);
}
