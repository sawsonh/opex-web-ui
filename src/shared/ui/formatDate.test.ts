import { describe, expect, it } from 'vitest';
import { formatCalendarDate, formatCalendarDateRange, formatInstant } from './formatDate';

/** Intl separates parts with thin and narrow no-break spaces; compare the words only. */
function plain(text: string): string {
  return text.replace(/\s/g, ' ');
}

// @spec SHELL-RANGE-009
describe('formatInstant', () => {
  it("shows an API timestamp (UTC) in the browser's time zone", () => {
    // 03:00 UTC on 22 August is 20:00 on 21 August in Los Angeles (the test zone).
    expect(plain(formatInstant('2026-08-22T03:00:00Z', 'en-US'))).toBe('Aug 21, 2026, 8:00 PM');
  });

  it('honours an explicit offset in the timestamp', () => {
    expect(plain(formatInstant('2026-08-22T03:00:00+02:00', 'en-US'))).toBe(
      'Aug 21, 2026, 6:00 PM',
    );
  });

  it('uses the given locale', () => {
    expect(plain(formatInstant('2026-08-22T03:00:00Z', 'en-GB'))).toBe('21 Aug 2026, 20:00');
  });

  it('shows an unparsable timestamp as it was received rather than "Invalid Date"', () => {
    expect(plain(formatInstant('not a time', 'en-US'))).toBe('not a time');
  });
});

// @spec SHELL-RANGE-005
describe('formatCalendarDateRange', () => {
  it('shows a range within one year with the year once', () => {
    expect(plain(formatCalendarDateRange({ from: '2026-07-24', to: '2026-08-22' }, 'en-US'))).toBe(
      'Jul 24 – Aug 22, 2026',
    );
  });

  it('shows both years when the range crosses a year', () => {
    expect(plain(formatCalendarDateRange({ from: '2025-12-28', to: '2026-01-03' }, 'en-US'))).toBe(
      'Dec 28, 2025 – Jan 3, 2026',
    );
  });

  it('shows a one-day range as one date', () => {
    expect(plain(formatCalendarDateRange({ from: '2026-01-01', to: '2026-01-01' }, 'en-US'))).toBe(
      'Jan 1, 2026',
    );
  });

  it('never shifts a calendar date by the time zone', () => {
    // Midnight UTC on 1 August is still 31 July in Los Angeles; a calendar date must not move.
    expect(plain(formatCalendarDateRange({ from: '2026-08-01', to: '2026-08-31' }, 'en-US'))).toBe(
      'Aug 1 – 31, 2026',
    );
  });
});

// @spec SHELL-RANGE-009
describe('formatCalendarDate', () => {
  it('shows a calendar date from the API as given, in a time zone behind UTC', () => {
    expect(new Date().getTimezoneOffset()).toBeGreaterThan(0);
    expect(formatCalendarDate('2026-01-01', 'en-US')).toBe('Jan 1, 2026');
    expect(formatCalendarDate('2026-08-12', 'en-GB')).toBe('12 Aug 2026');
  });
});
