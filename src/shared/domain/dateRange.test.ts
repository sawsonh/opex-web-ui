import { describe, expect, it } from 'vitest';
import { importsAnyOf, moduleImports } from '../../test/moduleImports';
import { localCalendarDate, resolvePreset, type DateRangePreset } from './dateRange';

// @spec SHELL-RANGE-001
describe('resolvePreset', () => {
  it.each<[DateRangePreset, string, string, string]>([
    ['last-7-days', '2026-11-24', '2026-11-18', '2026-11-24'],
    ['last-30-days', '2026-11-24', '2026-10-26', '2026-11-24'],
    ['last-90-days', '2026-11-24', '2026-08-27', '2026-11-24'],
    ['last-quarter', '2026-11-24', '2026-07-01', '2026-09-30'],
    ['last-quarter', '2026-02-10', '2025-10-01', '2025-12-31'],
    ['last-quarter', '2026-04-01', '2026-01-01', '2026-03-31'],
    ['year-to-date', '2026-11-24', '2026-01-01', '2026-11-24'],
    ['year-to-date', '2026-01-01', '2026-01-01', '2026-01-01'],
    ['last-7-days', '2027-01-03', '2026-12-28', '2027-01-03'],
    ['last-7-days', '2028-03-01', '2028-02-24', '2028-03-01'],
  ])('%s on %s is %s … %s', (preset, today, from, to) => {
    expect(resolvePreset(preset, today)).toEqual({ from, to });
  });
});

// @spec SHELL-RANGE-001
describe('localCalendarDate', () => {
  it('runs in a fixed non-UTC zone for these tests', () => {
    expect(new Date('2026-11-25T03:00:00Z').getTimezoneOffset()).toBe(480);
  });

  it("uses the browser time zone's calendar date, not UTC's", () => {
    expect(localCalendarDate(new Date('2026-11-25T03:00:00Z'))).toBe('2026-11-24');
  });

  it('pads month and day to two digits', () => {
    expect(localCalendarDate(new Date('2026-03-05T20:00:00Z'))).toBe('2026-03-05');
  });
});

// @spec SHELL-RANGE-002
describe('dependencies', () => {
  it('imports nothing from React or the browser', () => {
    const imports = moduleImports('src/shared/domain/dateRange.ts');
    expect(importsAnyOf(imports, ['react', 'react-dom'])).toBe(false);
  });
});
