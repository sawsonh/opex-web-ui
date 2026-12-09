import { describe, expect, it } from 'vitest';
import type { Report } from './report';
import { metricTitle, reportSectionKeys, scopeLabel, sectionTitle } from './sections';

// @spec INS-READ-011
describe('the insights section registry', () => {
  it('titles Development Velocity and its metric', () => {
    expect(sectionTitle('development_velocity')).toBe('Development Velocity');
    expect(scopeLabel('development_velocity', 'combined')).toBe('All repositories');
    expect(scopeLabel('development_velocity', 'acme/api')).toBe('acme/api');
    expect(metricTitle('development_velocity', 'totalCycleTimeMinutes')).toBe('PR Cycle Time');
  });

  it('derives a title for a section it doesn’t know, and shows unknown metrics by identifier', () => {
    expect(sectionTitle('support_health')).toBe('Support health');
    expect(scopeLabel('support_health', 'combined')).toBe('Combined');
    expect(metricTitle('support_health', 'mttaMinutes')).toBe('mttaMinutes');
    expect(metricTitle('development_velocity', 'prComplexity')).toBe('prComplexity');
  });
});

const EMPTY: Report = {
  id: 'r',
  periodStart: '2026-11-01',
  periodEnd: '2026-11-30',
  status: 'FINAL',
  failure: null,
  paused: null,
  metricSections: null,
  anomalies: null,
  summary: null,
  feedback: null,
  requestedAt: '2026-12-02T17:14:00Z',
  canSubmitFeedback: false,
  canRerun: null,
};
const completed = { outcome: 'COMPLETED', failureReason: null, items: [] };
const part = {
  outcome: 'FAILED',
  failureReason: 'x',
  executiveSummary: null,
  healthStatus: null,
  healthRationale: null,
  healthBasis: [],
};

// @spec INS-READ-005
describe('a report’s sections', () => {
  it('are every key with figures, anomalies, or a summary: registry order, then by key', () => {
    const report: Report = {
      ...EMPTY,
      metricSections: ['work_throughput'],
      anomalies: { support_health: completed },
      summary: { overall: null, sections: { development_velocity: part, code_quality: part } },
    };
    expect(reportSectionKeys(report)).toEqual([
      'development_velocity',
      'code_quality',
      'support_health',
      'work_throughput',
    ]);
  });

  it('are none before anything is produced', () => {
    expect(reportSectionKeys(EMPTY)).toEqual([]);
  });
});
