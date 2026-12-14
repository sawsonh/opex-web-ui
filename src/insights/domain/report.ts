// @spec INS-LAYER-001 — the domain layer: no React, HTTP, or outer layer.
import type { CalendarDate } from '../../shared/domain/dateRange';

/** Statuses the API serves; any other is shown as sent. */
export type ReportStatus = 'ANALYZING' | 'PENDING_FEEDBACK' | 'PUBLISHING' | 'FINAL' | 'FAILED';
export type HealthStatus = 'HEALTHY' | 'STABLE' | 'WARNING' | 'CRITICAL';
export type Workflow = 'ANALYZE' | 'PUBLISH';
export type Verdict = 'LEGITIMATE' | 'FALSE_FLAG';

export interface ReportFailure {
  readonly workflow: Workflow;
  readonly kind: string;
  readonly reason: string;
}

export interface Paused {
  readonly resumesOn: CalendarDate;
}

export interface Choice {
  readonly choiceId: string;
  readonly text: string;
}

export interface Question {
  readonly questionId: string;
  readonly question: string;
  readonly choices: readonly Choice[];
}

export interface Suggestion {
  readonly determined: boolean;
  readonly text: string;
}

export interface Anomaly {
  readonly anomalyId: string;
  readonly metric: string;
  readonly scope: string;
  readonly direction: string;
  readonly observation: string;
  readonly questionnaire: readonly Question[];
  readonly hypothesizedRca: Suggestion;
  readonly recommendedAction: Suggestion;
}

/** One section's anomaly analysis. */
export interface SectionAnomalies {
  readonly outcome: string;
  readonly failureReason: string | null;
  readonly items: readonly Anomaly[];
}

/** An executive summary, overall or for one section. */
export interface SummaryPart {
  readonly outcome: string;
  readonly failureReason: string | null;
  readonly executiveSummary: string | null;
  readonly healthStatus: string | null;
  readonly healthRationale: string | null;
  readonly healthBasis: readonly string[];
}

export interface ReportSummary {
  readonly overall: SummaryPart | null;
  readonly sections: Readonly<Record<string, SummaryPart>>;
}

export interface Answer {
  readonly questionId: string;
  readonly choiceId: string | null;
  readonly otherText: string | null;
}

export interface SubmittedFeedback {
  readonly verdict: Verdict;
  readonly answers: readonly Answer[];
}

export interface Report {
  readonly id: string;
  readonly periodStart: CalendarDate;
  readonly periodEnd: CalendarDate;
  readonly status: string;
  readonly failure: ReportFailure | null;
  readonly paused: Paused | null;
  /** Section keys with figures; `null` until the figures are built. */
  readonly metricSections: readonly string[] | null;
  readonly anomalies: Readonly<Record<string, SectionAnomalies>> | null;
  readonly summary: ReportSummary | null;
  /** Submitted feedback by anomaly id; `null` before feedback is submitted. */
  readonly feedback: Readonly<Record<string, SubmittedFeedback>> | null;
  /** When the report was requested, as a UTC instant. */
  readonly requestedAt: string;
  readonly canSubmitFeedback: boolean;
  readonly canRerun: Workflow | null;
}

export interface ReportListItem {
  readonly id: string;
  readonly periodStart: CalendarDate;
  readonly periodEnd: CalendarDate;
  readonly status: string;
  readonly paused: Paused | null;
  readonly overallHealth: string | null;
  readonly requestedAt: string;
}

export interface ReportPage {
  readonly items: readonly ReportListItem[];
  readonly nextCursor: string | null;
}

export interface Availability {
  readonly paused: boolean;
  readonly resumesOn: CalendarDate | null;
}

/** One anomaly's feedback as sent. */
export interface FeedbackEntry {
  readonly anomalyId: string;
  readonly verdict: Verdict;
  readonly answers: readonly (
    | { readonly questionId: string; readonly choiceId: string }
    | { readonly questionId: string; readonly otherText: string }
  )[];
  readonly rca?: string;
  readonly action?: { readonly title: string };
}

export const REPORT_PAGE_SIZE = 25;
export const IN_PROGRESS_POLL_MS = 10_000;
