import { useId, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { ReportListItem } from '../domain/report';
import { healthLabel, reportStatusLabel } from '../domain/wording';
import { formatCalendarDateRange, formatInstant } from '../../shared/ui/formatDate';
import { locale } from './insightsQueries';

function stateOf(item: ReportListItem): string {
  if (item.status === 'FAILED') return 'Failed';
  if (item.status === 'FINAL' && item.overallHealth !== null)
    return healthLabel(item.overallHealth);
  return reportStatusLabel({ status: item.status, failure: null });
}

/** The tenant's reports, newest first, each linking to itself. */
// @spec INS-LIST-001, INS-LIST-002, INS-LIST-003
export function ReportList({
  items,
  shownId,
  hasOlder,
  loadingOlder,
  onShowOlder,
}: {
  items: readonly ReportListItem[];
  shownId: string | null;
  hasOlder: boolean;
  loadingOlder: boolean;
  onShowOlder: () => void;
}) {
  return (
    <>
      <ul className="report-list">
        {items.map((item) => (
          <li key={item.id}>
            <Link to={`?report=${item.id}`} aria-current={item.id === shownId ? 'page' : undefined}>
              <span>
                {formatCalendarDateRange({ from: item.periodStart, to: item.periodEnd }, locale())}
              </span>{' '}
              <span>{stateOf(item)}</span>
              {item.paused !== null && <span> Paused</span>}{' '}
              <span>{formatInstant(item.requestedAt, locale())}</span>
            </Link>
          </li>
        ))}
      </ul>
      {hasOlder && (
        <button type="button" disabled={loadingOlder} onClick={onShowOlder}>
          Show older reports
        </button>
      )}
    </>
  );
}

export function ReportsRegion({ children }: { children: ReactNode }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="reports">
      <h2 id={headingId}>Reports</h2>
      {children}
    </section>
  );
}
