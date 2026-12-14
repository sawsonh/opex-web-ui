import { Link } from 'react-router';
import { newRcaTicketLink } from '../../ui/areaLinks';

/** A chart panel's link to Improvement's new-ticket form on its metric, for the whole tenant. */
// @spec CHART-KIT-010
export function OpenRcaTicket({
  area,
  metricId,
  label,
}: {
  readonly area: string;
  readonly metricId: string;
  readonly label: string;
}) {
  return (
    <Link
      to={newRcaTicketLink({ area, metric: metricId })}
      relative="path"
      aria-label={`Open RCA ticket for ${label}`}
    >
      Open RCA ticket
    </Link>
  );
}
