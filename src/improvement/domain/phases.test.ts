import { describe, expect, it } from 'vitest';
import { earlierPhases, missingFor, nextPhase, requiredIn } from './phases';

const COMPLETE = {
  metric: { area: 'development-velocity', metric: 'pr-cycle-time', project: null },
  goal: 'DECREASE' as const,
  baseline: { from: '2026-09-01', to: '2026-09-30' },
  rca: 'One reviewer.',
};
const EMPTY = { metric: null, goal: null, baseline: null, rca: null };

// @spec DMAIC-PHASE-001, DMAIC-PHASE-003
describe('phase order', () => {
  it('moves forward one phase at a time and stops at Control', () => {
    expect(nextPhase('DEFINE')).toBe('MEASURE');
    expect(nextPhase('MEASURE')).toBe('ANALYZE');
    expect(nextPhase('ANALYZE')).toBe('IMPROVE');
    expect(nextPhase('IMPROVE')).toBe('CONTROL');
    expect(nextPhase('CONTROL')).toBeNull();
  });

  it('lists every earlier phase, in order', () => {
    expect(earlierPhases('DEFINE')).toEqual([]);
    expect(earlierPhases('ANALYZE')).toEqual(['DEFINE', 'MEASURE']);
    expect(earlierPhases('CONTROL')).toEqual(['DEFINE', 'MEASURE', 'ANALYZE', 'IMPROVE']);
  });
});

// @spec DMAIC-PHASE-002
describe('phase gates', () => {
  it('needs a metric and a goal for Measure', () => {
    expect(missingFor(EMPTY, 'MEASURE')).toEqual(['metric', 'goal']);
    expect(missingFor({ ...EMPTY, metric: COMPLETE.metric }, 'MEASURE')).toEqual(['goal']);
    expect(missingFor(COMPLETE, 'MEASURE')).toEqual([]);
  });

  it('needs a baseline for Analyze, a root cause for Improve, and nothing more for Control', () => {
    expect(missingFor(EMPTY, 'ANALYZE')).toEqual(['baseline']);
    expect(missingFor(EMPTY, 'IMPROVE')).toEqual(['rca']);
    expect(missingFor(EMPTY, 'CONTROL')).toEqual([]);
    expect(missingFor(EMPTY, 'DEFINE')).toEqual([]);
  });

  it('counts a metric the catalog doesn’t know as a metric', () => {
    const unknown = {
      ...COMPLETE,
      metric: { area: 'code-quality', metric: 'bugs', project: null },
    };
    expect(missingFor(unknown, 'MEASURE')).toEqual([]);
  });
});

// @spec DMAIC-EDIT-004
describe('fields a phase depends on', () => {
  it('holds nothing in Define', () => {
    expect([...requiredIn('DEFINE')]).toEqual([]);
  });

  it('holds each gate field from the phase it opens on', () => {
    expect([...requiredIn('MEASURE')]).toEqual([
      ['metric', 'MEASURE'],
      ['goal', 'MEASURE'],
    ]);
    expect([...requiredIn('IMPROVE')]).toEqual([
      ['metric', 'MEASURE'],
      ['goal', 'MEASURE'],
      ['baseline', 'ANALYZE'],
      ['rca', 'IMPROVE'],
    ]);
    expect([...requiredIn('CONTROL')]).toEqual([...requiredIn('IMPROVE')]);
  });
});
