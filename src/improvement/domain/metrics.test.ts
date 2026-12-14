import { describe, expect, it } from 'vitest';
import type { ReportingAreaCatalog } from '../../shared/charting';
import { defaultGoal, findMetric, metricInWords } from './metrics';

const VELOCITY: ReportingAreaCatalog = {
  area: 'development-velocity',
  title: 'Development Velocity',
  sourceItems: { path: 'repositories', label: 'Repository', all: 'All repositories' },
  metrics: [
    {
      id: 'pr-cycle-time',
      label: 'PR Cycle Time (mean)',
      kind: 'line',
      unit: { kind: 'duration' },
      betterDirection: 'LOWER',
    },
  ],
};
const CATALOG = [VELOCITY];

// @spec DMAIC-CAT-001, DMAIC-CAT-002
describe('a ticket’s metric', () => {
  it('is found by area and metric id', () => {
    expect(findMetric(CATALOG, 'development-velocity', 'pr-cycle-time')).toEqual({
      area: VELOCITY,
      metric: VELOCITY.metrics[0],
    });
    expect(findMetric(CATALOG, 'development-velocity', 'bugs')).toBeUndefined();
    expect(findMetric(CATALOG, 'code-quality', 'pr-cycle-time')).toBeUndefined();
  });

  it('reads as its label and scope', () => {
    expect(
      metricInWords(CATALOG, {
        area: 'development-velocity',
        metric: 'pr-cycle-time',
        project: 'acme/api',
      }),
    ).toBe('PR Cycle Time (mean) · acme/api');
    expect(
      metricInWords(CATALOG, {
        area: 'development-velocity',
        metric: 'pr-cycle-time',
        project: null,
      }),
    ).toBe('PR Cycle Time (mean) · All repositories');
  });

  it('reads as area and id when the catalog doesn’t know it', () => {
    expect(metricInWords(CATALOG, { area: 'code-quality', metric: 'bugs', project: null })).toBe(
      'code-quality / bugs',
    );
    expect(
      metricInWords(CATALOG, { area: 'code-quality', metric: 'bugs', project: 'acme/api' }),
    ).toBe('code-quality / bugs · acme/api');
  });
});

// @spec DMAIC-CAT-006
describe('the default goal', () => {
  it('follows the metric’s better direction', () => {
    expect(defaultGoal('LOWER')).toBe('DECREASE');
    expect(defaultGoal('HIGHER')).toBe('INCREASE');
    expect(defaultGoal(null)).toBeNull();
  });
});
