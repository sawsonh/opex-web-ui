import { describe, expect, it } from 'vitest';
import { MAX_REPORT_DAYS, periodProblem } from './period';

const TODAY = '2026-12-09';

// @spec INS-REQ-002
describe('a requested period', () => {
  it('may cover up to 60 days, counting both ends, ending today at the latest', () => {
    expect(MAX_REPORT_DAYS).toBe(60);
    expect(periodProblem('2026-10-11', '2026-12-09', TODAY)).toBeNull();
    expect(periodProblem('2026-12-09', '2026-12-09', TODAY)).toBeNull();
  });

  it.each([
    ['', '2026-12-01', 'start', 'Choose a start date.'],
    ['2026-11-01', '', 'end', 'Choose an end date.'],
    ['2026-11-31', '2026-12-01', 'start', 'Choose a start date.'],
    ['2026-12-02', '2026-12-01', 'start', 'The start must be on or before the end.'],
    ['2026-12-01', '2026-12-10', 'end', 'Choose an end no later than today.'],
    ['2026-10-09', '2026-12-08', 'start', 'Choose at most 60 days.'],
  ])('refuses %s – %s on the %s: %s', (start, end, field, message) => {
    expect(periodProblem(start, end, TODAY)).toEqual({ field, message });
  });
});
