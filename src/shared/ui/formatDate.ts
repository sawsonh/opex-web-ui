export { formatCalendarDate, formatCalendarDateRange } from '../domain/calendarDateFormat';

/** An API timestamp (ISO 8601, usually UTC) in the browser's time zone. */
// @spec SHELL-RANGE-009
export function formatInstant(iso: string, locale: string): string {
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) return iso;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
    instant,
  );
}
