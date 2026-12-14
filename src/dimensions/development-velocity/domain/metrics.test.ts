import { describe, expect, it } from 'vitest';
import { DEVELOPMENT_VELOCITY_METRICS, developmentVelocityMetric } from './metrics';

const PRS = { one: 'pull request', other: 'pull requests' };
const ENGAGED = { one: 'engaged pull request', other: 'engaged pull requests' };
const DURATION = { kind: 'duration' } as const;

// @spec DV-001, DV-002
describe('the Development Velocity metrics', () => {
  it('are the API’s six, in page order, with their labels, units, and directions', () => {
    expect(DEVELOPMENT_VELOCITY_METRICS).toEqual([
      {
        id: 'pr-cycle-time',
        label: 'PR Cycle Time (mean)',
        kind: 'line',
        unit: DURATION,
        apiUnit: 'MINUTES',
        betterDirection: 'LOWER',
        sampleNoun: PRS,
      },
      {
        id: 'pr-time-to-first-engagement',
        label: 'Time to First Engagement (mean)',
        kind: 'line',
        unit: DURATION,
        apiUnit: 'MINUTES',
        betterDirection: 'LOWER',
        sampleNoun: ENGAGED,
      },
      {
        id: 'pr-first-engagement-to-merge',
        label: 'First Engagement → Merge (mean)',
        kind: 'line',
        unit: DURATION,
        apiUnit: 'MINUTES',
        betterDirection: 'LOWER',
        sampleNoun: ENGAGED,
      },
      {
        id: 'pr-complexity',
        label: 'PR Complexity: Lines Changed (mean)',
        kind: 'line',
        unit: { kind: 'number', label: 'lines' },
        apiUnit: 'LINES',
        betterDirection: 'LOWER',
        sampleNoun: PRS,
      },
      {
        id: 'pr-changed-files',
        label: 'PR Complexity: Files Changed (mean)',
        kind: 'line',
        unit: { kind: 'number', label: 'files' },
        apiUnit: 'FILES',
        betterDirection: 'LOWER',
        sampleNoun: PRS,
      },
      {
        id: 'pr-complexity-comment-ratio',
        label: 'Comments per 100 Lines',
        kind: 'line',
        unit: { kind: 'rate', label: 'comments per 100 lines' },
        apiUnit: 'COMMENTS_PER_100_LINES',
        betterDirection: null,
        sampleNoun: PRS,
      },
    ]);
  });

  it('are found by id, and nothing else is', () => {
    expect(developmentVelocityMetric('pr-changed-files')?.label).toBe(
      'PR Complexity: Files Changed (mean)',
    );
    expect(developmentVelocityMetric('pr-review-count')).toBeUndefined();
  });
});
