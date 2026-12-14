import { parseCalendarDate, type CalendarDate } from '../../shared/domain/dateRange';

export const MAX_REPORT_DAYS = 60;

const MS_PER_DAY = 86_400_000;
const utcMs = (date: CalendarDate) => Date.parse(`${date}T00:00:00Z`);

/** Why a requested period can't be sent, or `null`. Dates are `YYYY-MM-DD` or empty. */
// @spec INS-REQ-002
export function periodProblem(
  start: string,
  end: string,
  today: CalendarDate,
): { readonly field: 'start' | 'end'; readonly message: string } | null {
  const from = parseCalendarDate(start);
  const to = parseCalendarDate(end);
  if (from === null) return { field: 'start', message: 'Choose a start date.' };
  if (to === null) return { field: 'end', message: 'Choose an end date.' };
  if (from > to) return { field: 'start', message: 'The start must be on or before the end.' };
  if (to > today) return { field: 'end', message: 'Choose an end no later than today.' };
  if ((utcMs(to) - utcMs(from)) / MS_PER_DAY + 1 > MAX_REPORT_DAYS) {
    return { field: 'start', message: 'Choose at most 60 days.' };
  }
  return null;
}
