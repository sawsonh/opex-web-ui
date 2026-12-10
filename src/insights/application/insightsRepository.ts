import type { CalendarDate } from '../../shared/domain/dateRange';
import type { TenantId } from '../../shared/domain/tenantId';
import type { Availability, FeedbackEntry, Report, ReportPage, Workflow } from '../domain/report';

/** A write refused because the spending guard has paused insights. */
export class InsightsPaused extends Error {
  readonly resumesOn: CalendarDate;

  constructor(resumesOn: CalendarDate) {
    super(`Insights are paused until ${resumesOn}.`);
    this.name = 'InsightsPaused';
    this.resumesOn = resumesOn;
  }
}

export interface InsightsRepository {
  availability(tenantId: TenantId): Promise<Availability>;
  reports(tenantId: TenantId, cursor: string | null): Promise<ReportPage>;
  report(tenantId: TenantId, reportId: string): Promise<Report>;
  request(tenantId: TenantId, periodStart: CalendarDate, periodEnd: CalendarDate): Promise<Report>;
  submitFeedback(
    tenantId: TenantId,
    reportId: string,
    entries: readonly FeedbackEntry[],
  ): Promise<Report>;
  rerun(tenantId: TenantId, reportId: string, workflow: Workflow): Promise<Report>;
}
