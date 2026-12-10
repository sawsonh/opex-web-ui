import { describe, expect, it } from 'vitest';
import { healthLabel, reportStatusLabel } from './wording';

const failure = (workflow: 'ANALYZE' | 'PUBLISH') => ({ workflow, kind: 'ERROR', reason: 'x' });

// @spec INS-READ-001
describe('a report’s status in words', () => {
  it.each([
    ['ANALYZING', 'Analyzing'],
    ['PENDING_FEEDBACK', 'Awaiting feedback'],
    ['PUBLISHING', 'Publishing'],
    ['FINAL', 'Published'],
    ['ARCHIVED', 'ARCHIVED'],
  ])('%s is "%s"', (status, words) => {
    expect(reportStatusLabel({ status, failure: null })).toBe(words);
  });

  it('names the workflow that failed', () => {
    expect(reportStatusLabel({ status: 'FAILED', failure: failure('ANALYZE') })).toBe(
      'Analysis failed',
    );
    expect(reportStatusLabel({ status: 'FAILED', failure: failure('PUBLISH') })).toBe(
      'Publishing failed',
    );
  });
});

// @spec INS-READ-010
describe('health statuses in words', () => {
  it.each([
    ['HEALTHY', 'Healthy'],
    ['STABLE', 'Stable'],
    ['WARNING', 'Warning'],
    ['CRITICAL', 'Critical'],
    ['UNKNOWN', 'UNKNOWN'],
  ])('%s is "%s"', (status, words) => {
    expect(healthLabel(status)).toBe(words);
  });
});
