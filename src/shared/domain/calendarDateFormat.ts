import type { CalendarDate, DateRange } from './dateRange';

/** Calendar dates carry no time zone; formatting them in UTC keeps each on its own day. */
function calendarInstant(date: CalendarDate): Date {
  return new Date(`${date}T00:00:00Z`);
}

function calendarFormat(locale: string): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

// @spec SHELL-RANGE-009
export function formatCalendarDate(date: CalendarDate, locale: string): string {
  return calendarFormat(locale).format(calendarInstant(date));
}

// @spec SHELL-RANGE-005
export function formatCalendarDateRange(range: DateRange, locale: string): string {
  return calendarFormat(locale).formatRange(calendarInstant(range.from), calendarInstant(range.to));
}
