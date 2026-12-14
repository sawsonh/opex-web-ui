import { describe, expect, it } from 'vitest';
import { controlStartProblem, periodProblem } from './periods';

// @spec DMAIC-EDIT-002
describe('a period', () => {
  it('may be empty or complete', () => {
    expect(periodProblem('', '')).toBeNull();
    expect(periodProblem('2026-09-01', '2026-09-30')).toBeNull();
    expect(periodProblem('2026-09-01', '2026-09-01')).toBeNull();
  });

  it('needs both dates or neither', () => {
    expect(periodProblem('2026-09-01', '')).toEqual({
      field: 'to',
      message: 'Choose both dates or neither.',
    });
    expect(periodProblem('', '2026-09-30')).toEqual({
      field: 'from',
      message: 'Choose both dates or neither.',
    });
  });

  it('starts on or before its end', () => {
    expect(periodProblem('2026-10-01', '2026-09-30')).toEqual({
      field: 'from',
      message: 'The start must be on or before the end.',
    });
  });

  it('covers at most 366 days, counting both ends', () => {
    expect(periodProblem('2026-01-01', '2027-01-01')).toBeNull();
    expect(periodProblem('2026-01-01', '2027-01-02')).toEqual({
      field: 'from',
      message: 'Choose at most 366 days.',
    });
  });
});

// @spec DMAIC-EDIT-003
describe('the control period', () => {
  it('starts after the baseline ends', () => {
    expect(controlStartProblem('2026-09-30', '2026-10-01')).toBeNull();
    expect(controlStartProblem('2026-09-30', '2026-09-30')).toBe(
      'The control period must start after the baseline ends.',
    );
  });

  it('isn’t checked while either date is missing', () => {
    expect(controlStartProblem('', '2026-09-01')).toBeNull();
    expect(controlStartProblem('2026-09-30', '')).toBeNull();
  });
});
