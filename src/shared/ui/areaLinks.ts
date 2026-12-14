/**
 * Links from one area to another, relative to the current area's route
 * (`/t/{tenantId}/{area}`; follow them with `relative="path"`), so each target's path and
 * parameters are written once.
 */

export interface NewRcaTicketTarget {
  readonly area: string;
  readonly metric: string;
  readonly project?: string;
}

/** Improvement's new-ticket form with a metric chosen. */
// @spec DMAIC-LINK-001
export function newRcaTicketLink(target: NewRcaTicketTarget): string {
  const query = new URLSearchParams({ new: '', area: target.area, metric: target.metric });
  if (target.project !== undefined) query.set('project', target.project);
  return `../improvement?${query.toString()}`;
}

/** An Insights report. */
export function insightsReportLink(reportId: string): string {
  return `../insights?${new URLSearchParams({ report: reportId }).toString()}`;
}
