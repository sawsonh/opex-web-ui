import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { isApiError } from '../../platform/api/apiError';
import type { TenantId } from '../../shared/domain/tenantId';
import { useAreaContext } from '../../shared/ui/areaContext';
import { LoadFailure } from './LoadFailure';
import { useImprovementRepository } from '../infrastructure/apiImprovementRepository';
import { improvementKeys, isTicketId, listFilterOf, searchWith } from './improvementQueries';
import { NewTicketForm } from './TicketForms';
import { TicketList } from './TicketList';
import { TicketView } from './TicketView';

/**
 * The chosen ticket, or why it can't be shown. Each ticket gets its own view, so choosing
 * another closes the form (its draft keeps unsaved changes) and returning restores it.
 */
// @spec DMAIC-AREA-004, DMAIC-VIEW-004, DMAIC-EDIT-011
function TicketPanel({
  tenantId,
  ticketId,
  canWrite,
}: {
  tenantId: TenantId;
  ticketId: string;
  canWrite: boolean;
}) {
  const repository = useImprovementRepository();
  const [params] = useSearchParams();
  const ticket = useQuery({
    queryKey: improvementKeys.ticket(tenantId, ticketId),
    queryFn: () => repository.ticket(tenantId, ticketId),
  });
  if (ticket.isError) {
    if (isApiError(ticket.error) && ticket.error.kind === 'notFound') {
      return (
        <div>
          <p>This ticket doesn&apos;t exist.</p>
          <Link to={{ search: searchWith(params, { ticket: null }) }}>Go to the ticket list</Link>
        </div>
      );
    }
    return (
      <LoadFailure
        error={ticket.error}
        onRetry={() => {
          void ticket.refetch();
        }}
      />
    );
  }
  if (ticket.data === undefined) return <p role="status">Loading the ticket…</p>;
  return <TicketView key={ticketId} tenantId={tenantId} ticket={ticket.data} canWrite={canWrite} />;
}

/** The Improvement area: RCA tickets, their DMAIC phases, verification, and action tickets. */
// @spec DMAIC-AREA-003, DMAIC-AREA-005, DMAIC-AREA-006
export default function ImprovementPage() {
  const { tenantId, tenantName, may } = useAreaContext();
  const [params] = useSearchParams();
  if (tenantId === null) throw new Error('Improvement is shown only for a tenant.');
  const canWrite = may('writeImprovementTickets');
  const filter = listFilterOf(params.get('state'));
  const showNew = canWrite && params.has('new');
  const ticketParam = params.get('ticket');
  const ticketId = !showNew && isTicketId(ticketParam) ? ticketParam : null;
  return (
    <>
      <h1>{`Improvement · ${tenantName ?? tenantId}`}</h1>
      <div className="improvement">
        <TicketList tenantId={tenantId} filter={filter} shownId={ticketId} canWrite={canWrite} />
        {showNew ? (
          <NewTicketForm tenantId={tenantId} />
        ) : (
          ticketId !== null && (
            <TicketPanel
              key={ticketId}
              tenantId={tenantId}
              ticketId={ticketId}
              canWrite={canWrite}
            />
          )
        )}
      </div>
    </>
  );
}
