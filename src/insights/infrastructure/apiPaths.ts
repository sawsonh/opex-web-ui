/**
 * The insights endpoints, transcribed from opex-web-api's insights design until its OAS exists.
 * Shapes of `anomalies` and `summary` come from opex-insights-workflow's report contract.
 */

interface Stamp {
  subject: string;
  pool: string;
  at: string;
}

export interface FailureDto {
  workflow: 'ANALYZE' | 'PUBLISH';
  step: string | null;
  kind: string;
  reason: string;
  at: string;
}

export interface AnomalyDto {
  anomalyId: string;
  metric: string;
  scope: string;
  direction: string;
  observation: string;
  questionnaire: {
    questionId: string;
    question: string;
    choices: { choiceId: string; text: string }[];
  }[];
  hypothesizedRca: { determined: boolean; text: string };
  recommendedAction: { determined: boolean; text: string };
}

export interface SectionAnomaliesDto {
  outcome: string;
  failureReason?: string;
  items: AnomalyDto[];
}

export interface SummaryPartDto {
  outcome: string;
  failureReason?: string;
  executiveSummary?: string;
  healthStatus?: string;
  healthRationale?: string;
  healthBasis?: string[];
}

export interface FeedbackDto {
  anomalyId: string;
  verdict: 'LEGITIMATE' | 'FALSE_FLAG';
  answers: { questionId: string; choiceId: string | null; otherText: string | null }[];
}

export interface ReportDto {
  id: string;
  periodStart: string;
  periodEnd: string;
  status: string;
  failure: FailureDto | null;
  paused: { resumesOn: string } | null;
  metrics?: Record<string, unknown>;
  anomalies?: Record<string, SectionAnomaliesDto>;
  summary?: { overall?: SummaryPartDto; sections?: Record<string, SummaryPartDto> };
  feedback?: FeedbackDto[];
  created: Stamp;
  updated: Stamp;
  canSubmitFeedback: boolean;
  canRerun: 'ANALYZE' | 'PUBLISH' | null;
}

export interface ReportSummaryDto {
  id: string;
  periodStart: string;
  periodEnd: string;
  status: string;
  paused: { resumesOn: string } | null;
  healthStatus: string | null;
  created: Stamp;
}

export interface AvailabilityDto {
  paused: boolean;
  resumesOn: string | null;
}

export interface FeedbackEntryDto {
  anomalyId: string;
  verdict: 'LEGITIMATE' | 'FALSE_FLAG';
  answers: ({ questionId: string; choiceId: string } | { questionId: string; otherText: string })[];
  rca?: string;
  action?: { title: string };
}

interface Json<T> {
  headers: Record<string, unknown>;
  content: { 'application/json': T };
}

type TenantPath = { query?: never; header?: never; path: { tenantId: string }; cookie?: never };
type ReportPath = {
  query?: never;
  header?: never;
  path: { tenantId: string; reportId: string };
  cookie?: never;
};

export interface InsightsPaths {
  '/tenants/{tenantId}/insights/availability': {
    get: { parameters: TenantPath; requestBody?: never; responses: { 200: Json<AvailabilityDto> } };
  };
  '/tenants/{tenantId}/insights/reports': {
    get: {
      parameters: {
        query?: { limit?: number; cursor?: string };
        header?: never;
        path: { tenantId: string };
        cookie?: never;
      };
      requestBody?: never;
      responses: { 200: Json<{ items: ReportSummaryDto[]; nextCursor: string | null }> };
    };
    post: {
      parameters: TenantPath;
      requestBody: { content: { 'application/json': { periodStart: string; periodEnd: string } } };
      responses: { 201: Json<ReportDto> };
    };
  };
  '/tenants/{tenantId}/insights/reports/{reportId}': {
    get: { parameters: ReportPath; requestBody?: never; responses: { 200: Json<ReportDto> } };
  };
  '/tenants/{tenantId}/insights/reports/{reportId}/feedback': {
    post: {
      parameters: ReportPath;
      requestBody: { content: { 'application/json': { entries: FeedbackEntryDto[] } } };
      responses: { 200: Json<ReportDto> };
    };
  };
  '/tenants/{tenantId}/insights/reports/{reportId}/reruns': {
    post: {
      parameters: ReportPath;
      requestBody: { content: { 'application/json': { workflow: 'ANALYZE' | 'PUBLISH' } } };
      responses: { 200: Json<ReportDto> };
    };
  };
}
