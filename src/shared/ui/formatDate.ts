import type { CalendarDate, DateRange } from '../domain/dateRange';

/** An API timestamp (ISO 8601, usually UTC) in the browser's time zone. */
// @spec SHELL-RANGE-009
export function formatInstant(iso: string, locale: string): string {
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) return iso;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
    instant,
  );
}

/** Calendar dates carry no time zone; formatting them in UTC keeps each on its own day. */
function calendarInstant(date: CalendarDate): Date {
  return new Date(`${date}T00:00:00Z`);
}

// @spec SHELL-RANGE-005
export function formatCalendarDateRange(range: DateRange, locale: string): string {
  const format = new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return format.formatRange(calendarInstant(range.from), calendarInstant(range.to));
}
