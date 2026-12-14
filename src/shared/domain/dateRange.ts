/** A calendar date in `YYYY-MM-DD` form, with no time or time zone. */
export type CalendarDate = string;

export type DateRangePreset =
  'last-7-days' | 'last-30-days' | 'last-90-days' | 'last-quarter' | 'year-to-date';

export interface DateRange {
  readonly from: CalendarDate;
  readonly to: CalendarDate;
}

const MS_PER_DAY = 86_400_000;

interface YearMonthDay {
  readonly year: number;
  readonly month: number; // 1–12
  readonly day: number;
}

function parse(date: CalendarDate): YearMonthDay {
  return {
    year: Number(date.slice(0, 4)),
    month: Number(date.slice(5, 7)),
    day: Number(date.slice(8, 10)),
  };
}

function format({ year, month, day }: YearMonthDay): CalendarDate {
  const pad = (n: number, width: number) => String(n).padStart(width, '0');
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

function fromUtcMs(ms: number): YearMonthDay {
  const date = new Date(ms);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

function addDays(date: CalendarDate, days: number): CalendarDate {
  const { year, month, day } = parse(date);
  return format(fromUtcMs(Date.UTC(year, month - 1, day) + days * MS_PER_DAY));
}

function previousQuarter(today: CalendarDate): DateRange {
  const { year, month } = parse(today);
  const currentQuarterStartMonth = Math.floor((month - 1) / 3) * 3 + 1;
  const startMonth = currentQuarterStartMonth - 3;
  const start =
    startMonth >= 1
      ? { year, month: startMonth, day: 1 }
      : { year: year - 1, month: startMonth + 12, day: 1 };
  const currentQuarterStart = format({ year, month: currentQuarterStartMonth, day: 1 });
  return { from: format(start), to: addDays(currentQuarterStart, -1) };
}

/**
 * Resolves a preset against `today`, a calendar date supplied by the caller (the user's
 * local date), so this logic stays free of clocks and time zones. Ranges are inclusive.
 */
// @spec SHELL-RANGE-001, SHELL-RANGE-002
export function resolvePreset(preset: DateRangePreset, today: CalendarDate): DateRange {
  switch (preset) {
    case 'last-7-days':
      return { from: addDays(today, -6), to: today };
    case 'last-30-days':
      return { from: addDays(today, -29), to: today };
    case 'last-90-days':
      return { from: addDays(today, -89), to: today };
    case 'last-quarter':
      return previousQuarter(today);
    case 'year-to-date':
      return { from: format({ year: parse(today).year, month: 1, day: 1 }), to: today };
  }
}

/** The calendar date of `now` in the runtime's (the browser's) time zone. */
// @spec SHELL-RANGE-001
export function localCalendarDate(now: Date): CalendarDate {
  return format({ year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() });
}

const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** `value` if it is a real calendar date in `YYYY-MM-DD` form, otherwise `null`. */
// @spec SHELL-RANGE-007
export function parseCalendarDate(value: string): CalendarDate | null {
  const match = CALENDAR_DATE.exec(value);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < 1) return null;
  const date = fromUtcMs(Date.UTC(year, month - 1, day));
  return date.year === year && date.month === month && date.day === day ? value : null;
}

const PRESETS: readonly string[] = [
  'last-7-days',
  'last-30-days',
  'last-90-days',
  'last-quarter',
  'year-to-date',
] satisfies DateRangePreset[];

// @spec SHELL-RANGE-007
export function isDateRangePreset(value: string): value is DateRangePreset {
  return PRESETS.includes(value);
}
