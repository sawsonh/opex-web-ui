import { useMemo } from 'react';
import { useApiClient } from '../../platform/api/apiClientContext';
import { isApiError } from '../../platform/api/apiError';
import type { ApiClient } from '../../platform/api/createApiClient';
import { InsightsPaused, type InsightsRepository } from '../application/insightsRepository';
import {
  REPORT_PAGE_SIZE,
  type Report,
  type ReportListItem,
  type SectionAnomalies,
  type SubmittedFeedback,
  type SummaryPart,
} from '../domain/report';
import type {
  InsightsPaths,
  ReportDto,
  ReportSummaryDto,
  SectionAnomaliesDto,
  SummaryPartDto,
} from './apiPaths';

const PAUSED_PROBLEM = 'urn:opex:problem:insights-paused';

function anomaliesOf(dto: SectionAnomaliesDto): SectionAnomalies {
  return {
    outcome: dto.outcome,
    failureReason: dto.failureReason ?? null,
    items: dto.items.map((item) => ({
      anomalyId: item.anomalyId,
      metric: item.metric,
      scope: item.scope,
      direction: item.direction,
      observation: item.observation,
      questionnaire: item.questionnaire.map((question) => ({
        questionId: question.questionId,
        question: question.question,
        choices: question.choices.map(({ choiceId, text }) => ({ choiceId, text })),
      })),
      hypothesizedRca: { ...item.hypothesizedRca },
      recommendedAction: { ...item.recommendedAction },
    })),
  };
}

function summaryPartOf(dto: SummaryPartDto): SummaryPart {
  return {
    outcome: dto.outcome,
    failureReason: dto.failureReason ?? null,
    executiveSummary: dto.executiveSummary ?? null,
    healthStatus: dto.healthStatus ?? null,
    healthRationale: dto.healthRationale ?? null,
    healthBasis: dto.healthBasis ?? [],
  };
}

const mapValues = <T, U>(record: Record<string, T>, map: (value: T) => U) =>
  Object.fromEntries(Object.entries(record).map(([key, value]) => [key, map(value)]));

/** A served report in the domain's terms; absent parts are not yet produced. */
// @spec INS-API-001
export function reportOf(dto: ReportDto): Report {
  return {
    id: dto.id,
    periodStart: dto.periodStart,
    periodEnd: dto.periodEnd,
    status: dto.status,
    failure:
      dto.failure === null
        ? null
        : { workflow: dto.failure.workflow, kind: dto.failure.kind, reason: dto.failure.reason },
    paused: dto.paused === null ? null : { resumesOn: dto.paused.resumesOn },
    metricSections: dto.metrics === undefined ? null : Object.keys(dto.metrics),
    anomalies: dto.anomalies === undefined ? null : mapValues(dto.anomalies, anomaliesOf),
    summary:
      dto.summary === undefined
        ? null
        : {
            overall: dto.summary.overall === undefined ? null : summaryPartOf(dto.summary.overall),
            sections: mapValues(dto.summary.sections ?? {}, summaryPartOf),
          },
    feedback:
      dto.feedback === undefined
        ? null
        : Object.fromEntries(
            dto.feedback.map((entry): [string, SubmittedFeedback] => [
              entry.anomalyId,
              {
                verdict: entry.verdict,
                answers: entry.answers.map(({ questionId, choiceId, otherText }) => ({
                  questionId,
                  choiceId,
                  otherText,
                })),
              },
            ]),
          ),
    requestedAt: dto.created.at,
    canSubmitFeedback: dto.canSubmitFeedback,
    canRerun: dto.canRerun,
  };
}

function listItemOf(dto: ReportSummaryDto): ReportListItem {
  return {
    id: dto.id,
    periodStart: dto.periodStart,
    periodEnd: dto.periodEnd,
    status: dto.status,
    paused: dto.paused === null ? null : { resumesOn: dto.paused.resumesOn },
    overallHealth: dto.healthStatus,
    requestedAt: dto.created.at,
  };
}

/** A write refused because insights are paused becomes `InsightsPaused`; others pass through. */
// @spec INS-PAUSE-003
function pausedOrSame(error: unknown): unknown {
  if (!isApiError(error) || error.kind !== 'conflict') return error;
  const problem = error.details.problem;
  if (problem?.type !== PAUSED_PROBLEM || typeof problem.resumesOn !== 'string') return error;
  return new InsightsPaused(problem.resumesOn);
}

async function writing<T>(call: Promise<T>): Promise<T> {
  try {
    return await call;
  } catch (error) {
    throw pausedOrSame(error);
  }
}

/** Insights over the API client. */
// @spec INS-API-001, INS-REQ-003, INS-FB-007, INS-RERUN-002
export function createInsightsRepository(api: ApiClient<InsightsPaths>): InsightsRepository {
  return {
    async availability(tenantId) {
      const dto = await api.call(
        api.client.GET('/tenants/{tenantId}/insights/availability', {
          params: { path: { tenantId } },
        }),
      );
      return { paused: dto.paused, resumesOn: dto.resumesOn };
    },
    async reports(tenantId, cursor) {
      const query: { limit: number; cursor?: string } =
        cursor === null ? { limit: REPORT_PAGE_SIZE } : { limit: REPORT_PAGE_SIZE, cursor };
      const page = await api.call(
        api.client.GET('/tenants/{tenantId}/insights/reports', {
          params: { path: { tenantId }, query },
        }),
      );
      return { items: page.items.map(listItemOf), nextCursor: page.nextCursor };
    },
    async report(tenantId, reportId) {
      return reportOf(
        await api.call(
          api.client.GET('/tenants/{tenantId}/insights/reports/{reportId}', {
            params: { path: { tenantId, reportId } },
          }),
        ),
      );
    },
    async request(tenantId, periodStart, periodEnd) {
      return reportOf(
        await writing(
          api.call(
            api.client.POST('/tenants/{tenantId}/insights/reports', {
              params: { path: { tenantId } },
              body: { periodStart, periodEnd },
            }),
          ),
        ),
      );
    },
    async submitFeedback(tenantId, reportId, entries) {
      return reportOf(
        await writing(
          api.call(
            api.client.POST('/tenants/{tenantId}/insights/reports/{reportId}/feedback', {
              params: { path: { tenantId, reportId } },
              body: {
                entries: entries.map((entry) => ({ ...entry, answers: [...entry.answers] })),
              },
            }),
          ),
        ),
      );
    },
    async rerun(tenantId, reportId, workflow) {
      return reportOf(
        await writing(
          api.call(
            api.client.POST('/tenants/{tenantId}/insights/reports/{reportId}/reruns', {
              params: { path: { tenantId, reportId } },
              body: { workflow },
            }),
          ),
        ),
      );
    },
  };
}

export function useInsightsRepository(): InsightsRepository {
  const api = useApiClient<InsightsPaths>();
  return useMemo(() => createInsightsRepository(api), [api]);
}
