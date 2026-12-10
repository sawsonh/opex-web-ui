import { useInfiniteQuery } from '@tanstack/react-query';
import { useId } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useMetricCatalog } from '../../shared/charting';
import type { TenantId } from '../../shared/domain/tenantId';
import { LoadFailure } from './LoadFailure';
import { metricInWords } from '../domain/metrics';
import type { ListFilter } from '../domain/ticket';
import { phaseLabel } from '../domain/wording';
import { useImprovementRepository } from '../infrastructure/apiImprovementRepository';
import { formatDay, improvementKeys, searchWith } from './improvementQueries';

const FILTERS: readonly { readonly filter: ListFilter; readonly label: string }[] = [
  { filter: 'OPEN', label: 'Open' },
  { filter: 'CLOSED', label: 'Closed' },
  { filter: 'ALL', label: 'All' },
];

const EMPTY: Readonly<Record<ListFilter, string>> = {
  OPEN: 'No open tickets.',
  CLOSED: 'No closed tickets.',
  ALL: 'No tickets yet.',
};

const NEW_TICKET_PARAMS = { new: null, area: null, metric: null, project: null } as const;

/** The tenant's RCA tickets, newest first, filtered by state. */
// @spec DMAIC-LIST-001, DMAIC-LIST-002, DMAIC-LIST-003, DMAIC-LIST-004, DMAIC-LIST-005
// @spec DMAIC-LIST-006
export function TicketList({
  tenantId,
  filter,
  shownId,
  canWrite,
}: {
  tenantId: TenantId;
  filter: ListFilter;
  shownId: string | null;
  canWrite: boolean;
}) {
  const repository = useImprovementRepository();
  const catalog = useMetricCatalog();
  const [params] = useSearchParams();
  const headingId = useId();
  const tickets = useInfiniteQuery({
    queryKey: improvementKeys.list(tenantId, filter),
    queryFn: ({ pageParam }) =>
      repository.tickets(tenantId, filter === 'ALL' ? null : filter, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
  });
  const items = tickets.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId}>RCA tickets</h2>
      <nav aria-label="Ticket filter">
        {FILTERS.map((option) => (
          <Link
            key={option.filter}
            to={{
              search: searchWith(params, {
                ...NEW_TICKET_PARAMS,
                state: option.filter === 'OPEN' ? null : option.filter,
              }),
            }}
            aria-current={option.filter === filter ? 'true' : undefined}
          >
            {option.label}
          </Link>
        ))}
      </nav>
      {canWrite && (
        <Link to={{ search: searchWith(params, { ...NEW_TICKET_PARAMS, ticket: null, new: '' }) }}>
          New ticket
        </Link>
      )}
      {tickets.isError ? (
        <LoadFailure
          error={tickets.error}
          onRetry={() => {
            void tickets.refetch();
          }}
        />
      ) : tickets.data !== undefined && items.length === 0 ? (
        <p>{EMPTY[filter]}</p>
      ) : (
        <ul>
          {items.map((ticket) => (
            <li key={ticket.id}>
              <Link
                to={{ search: searchWith(params, { ...NEW_TICKET_PARAMS, ticket: ticket.id }) }}
                aria-current={ticket.id === shownId ? 'page' : undefined}
              >
                <span>{ticket.title}</span> <span>{phaseLabel(ticket.phase)}</span>{' '}
                {ticket.state === 'CLOSED' && <span>Closed </span>}
                <span>
                  {ticket.metric === null ? 'No metric yet' : metricInWords(catalog, ticket.metric)}
                </span>{' '}
                {ticket.origin !== null && <span>From insights </span>}
                <span>{`Opened ${formatDay(ticket.createdAt)}`}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {tickets.hasNextPage && (
        <button
          type="button"
          disabled={tickets.isFetchingNextPage}
          onClick={() => {
            void tickets.fetchNextPage();
          }}
        >
          Show older tickets
        </button>
      )}
    </section>
  );
}
