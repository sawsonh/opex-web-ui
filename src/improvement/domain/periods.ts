import { parseCalendarDate } from '../../shared/domain/dateRange';
import { MAX_PERIOD_DAYS } from './ticket';

const MS_PER_DAY = 86_400_000;
const utcMs = (date: string) => Date.parse(`${date}T00:00:00Z`);

/** Why a period's two dates (`YYYY-MM-DD` or empty) can't be saved, or `null`. */
// @spec DMAIC-EDIT-002
export function periodProblem(
  from: string,
  to: string,
): { readonly field: 'from' | 'to'; readonly message: string } | null {
  if (from === '' && to === '') return null;
  const start = parseCalendarDate(from);
  const end = parseCalendarDate(to);
  if (start === null) return { field: 'from', message: 'Choose both dates or neither.' };
  if (end === null) return { field: 'to', message: 'Choose both dates or neither.' };
  if (start > end) return { field: 'from', message: 'The start must be on or before the end.' };
  if ((utcMs(end) - utcMs(start)) / MS_PER_DAY + 1 > MAX_PERIOD_DAYS) {
    return { field: 'from', message: `Choose at most ${String(MAX_PERIOD_DAYS)} days.` };
  }
  return null;
}

/** Why a control period that starts on `controlFrom` can't follow a baseline ending `baselineTo`. */
// @spec DMAIC-EDIT-003
export function controlStartProblem(baselineTo: string, controlFrom: string): string | null {
  const end = parseCalendarDate(baselineTo);
  const start = parseCalendarDate(controlFrom);
  if (end === null || start === null || start > end) return null;
  return 'The control period must start after the baseline ends.';
}
