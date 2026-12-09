import type { AnomalyDto, ReportDto, ReportSummaryDto } from '../infrastructure/apiPaths';

export const REPORT_ID = '6b0480d6e2f81b78584bc4d6';
export const OLDER_ID = '6b0480d6e2f81b78584bc4d5';
const STAMP = { subject: 'ed', pool: 'main', at: '2026-12-02T17:14:00Z' };

export function anomaly(overrides: Partial<AnomalyDto> = {}): AnomalyDto {
  return {
    anomalyId: 'a1',
    metric: 'totalCycleTimeMinutes',
    scope: 'combined',
    direction: 'UP',
    observation: 'PR Cycle Time rose 17% to 32 hours.',
    questionnaire: [
      {
        questionId: 'q1',
        question: 'Was the team short-staffed?',
        choices: [
          { choiceId: 'c1', text: 'Yes' },
          { choiceId: 'c2', text: 'No' },
        ],
      },
    ],
    hypothesizedRca: { determined: true, text: 'Reviews waited on one reviewer.' },
    recommendedAction: { determined: false, text: 'Too little data to recommend one.' },
    ...overrides,
  };
}

export function reportDto(overrides: Partial<ReportDto> = {}): ReportDto {
  return {
    id: REPORT_ID,
    periodStart: '2026-11-01',
    periodEnd: '2026-11-30',
    status: 'PENDING_FEEDBACK',
    failure: null,
    paused: null,
    metrics: { development_velocity: {} },
    anomalies: {
      development_velocity: { outcome: 'COMPLETED', items: [anomaly()] },
    },
    created: STAMP,
    updated: STAMP,
    canSubmitFeedback: true,
    canRerun: 'ANALYZE',
    ...overrides,
  };
}

export const FINAL_SUMMARY: NonNullable<ReportDto['summary']> = {
  overall: {
    outcome: 'COMPLETED',
    executiveSummary: 'Delivery slowed in November.',
    healthStatus: 'WARNING',
    healthRationale: 'Cycle time rose in Development Velocity.',
  },
  sections: {
    development_velocity: {
      outcome: 'COMPLETED',
      executiveSummary: 'Pull requests took longer to merge.',
      healthStatus: 'WARNING',
      healthRationale: 'PR Cycle Time rose 17%.',
      healthBasis: ['totalCycleTimeMinutes'],
    },
  },
};

export function summaryDto(overrides: Partial<ReportSummaryDto> = {}): ReportSummaryDto {
  return {
    id: REPORT_ID,
    periodStart: '2026-11-01',
    periodEnd: '2026-11-30',
    status: 'PENDING_FEEDBACK',
    paused: null,
    healthStatus: null,
    created: STAMP,
    ...overrides,
  };
}
