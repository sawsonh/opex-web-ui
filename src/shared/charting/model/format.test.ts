import { describe, expect, it } from 'vitest';
import { formatChange, formatSampleSize, formatValue, periodName, type Unit } from './format';

const COUNT: Unit = { kind: 'count' };
const LINES: Unit = { kind: 'number', label: 'lines' };
const PERCENT: Unit = { kind: 'percent' };
const DURATION: Unit = { kind: 'duration' };
const PER_100: Unit = { kind: 'rate', label: 'comments per 100 lines' };

// @spec CHART-FMT-001
describe('formatValue', () => {
  it.each([
    [1204, COUNT, '1,204'],
    [3.6, COUNT, '4'],
    [182.44, LINES, '182.4 lines'],
    [7, LINES, '7.0 lines'],
    [83.44, PERCENT, '83.4%'],
    [100, PERCENT, '100.0%'],
    [2.437, PER_100, '2.4 comments per 100 lines'],
    [0.5, DURATION, '0.5 min'],
    [45, DURATION, '45.0 min'],
    [60, DURATION, '1.0 h'],
    [192, DURATION, '3.2 h'],
    [1439, DURATION, '24.0 h'],
    [1440, DURATION, '1.0 d'],
    [4320, DURATION, '3.0 d'],
  ] as const)('formats %d as %s', (value, unit, expected) => {
    expect(formatValue(value, unit, 'en-US')).toBe(expected);
  });
});

// @spec CHART-FMT-002
describe('the locale', () => {
  it('decides the separators', () => {
    expect(formatValue(1204, COUNT, 'de-DE')).toBe('1.204');
    expect(formatValue(182.44, LINES, 'de-DE')).toBe('182,4 lines');
    expect(formatValue(192, DURATION, 'de-DE')).toBe('3,2 h');
  });
});

// @spec CHART-FMT-005
describe('formatSampleSize', () => {
  const PRS = { one: 'pull request', other: 'pull requests' };

  it('uses the singular for one and the plural otherwise', () => {
    expect(formatSampleSize(1, PRS, 'en-US')).toBe('based on 1 pull request');
    expect(formatSampleSize(0, PRS, 'en-US')).toBe('based on 0 pull requests');
    expect(formatSampleSize(1204, PRS, 'en-US')).toBe('based on 1,204 pull requests');
  });
});

// @spec CHART-COLOR-005
describe('formatChange', () => {
  it('signs the percentage and gives it one decimal', () => {
    expect(formatChange(9.83, 'en-US')).toBe('+9.8%');
    expect(formatChange(-9.83, 'en-US')).toBe('−9.8%');
    expect(formatChange(0.04, 'en-US')).toBe('+0.0%');
  });
});

// @spec CHART-FMT-004
describe('periodName', () => {
  it('names a one-day bucket by its date', () => {
    expect(periodName('2026-08-12', '2026-08-12', 'en-US')).toBe('Aug 12, 2026');
  });

  it('names a longer bucket by its first and last days, as clipped', () => {
    expect(periodName('2026-09-01', '2026-09-06', 'en-US')).toBe('Sep 1 – 6, 2026');
    expect(periodName('2026-08-30', '2026-09-05', 'en-GB')).toBe('30 Aug – 5 Sept 2026');
  });

  it('keeps each calendar date on its own day in a time zone behind UTC', () => {
    expect(new Date().getTimezoneOffset()).toBeGreaterThan(0);
    expect(periodName('2026-01-01', '2026-01-01', 'en-US')).toBe('Jan 1, 2026');
  });
});
