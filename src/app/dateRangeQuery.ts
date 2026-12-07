import {
  isDateRangePreset,
  parseCalendarDate,
  resolvePreset,
  type CalendarDate,
  type DateRange,
  type DateRangePreset,
} from '../shared/domain/dateRange';

export type SelectedRange =
  | { readonly kind: 'preset'; readonly preset: DateRangePreset }
  | { readonly kind: 'custom'; readonly from: CalendarDate; readonly to: CalendarDate };

export interface RangeReading {
  readonly selected: SelectedRange;
  readonly resolved: DateRange;
  /** The query string had a range, and it was not valid. */
  readonly invalid: boolean;
}

export const DEFAULT_RANGE: SelectedRange = { kind: 'preset', preset: 'last-30-days' };

const RANGE_PARAMETERS = ['range', 'from', 'to'] as const;

export function resolveRange(selected: SelectedRange, today: CalendarDate): DateRange {
  return selected.kind === 'preset'
    ? resolvePreset(selected.preset, today)
    : { from: selected.from, to: selected.to };
}

/** Whether a custom range may be shown: real dates, `from` ≤ `to` ≤ today. */
export function isValidCustomRange(from: string, to: string, today: CalendarDate): boolean {
  const start = parseCalendarDate(from);
  const end = parseCalendarDate(to);
  return start !== null && end !== null && start <= end && end <= today;
}

/** The single value of a parameter, `undefined` when absent, `null` when repeated. */
function single(search: URLSearchParams, name: string): string | undefined | null {
  const values = search.getAll(name);
  if (values.length === 0) return undefined;
  return values.length === 1 ? (values[0] ?? null) : null;
}

function selectedIn(search: URLSearchParams, today: CalendarDate): SelectedRange | null {
  const [range, from, to] = RANGE_PARAMETERS.map((name) => single(search, name));
  if (range === undefined && from === undefined && to === undefined) return DEFAULT_RANGE;
  if (range !== undefined) {
    if (from !== undefined || to !== undefined || range === null) return null;
    return isDateRangePreset(range) ? { kind: 'preset', preset: range } : null;
  }
  if (typeof from !== 'string' || typeof to !== 'string') return null;
  return isValidCustomRange(from, to, today) ? { kind: 'custom', from, to } : null;
}

/** The range in the query string, resolved against `today`; the default if absent or invalid. */
// @spec SHELL-RANGE-003, SHELL-RANGE-004, SHELL-RANGE-006, SHELL-RANGE-007
export function readRange(search: URLSearchParams, today: CalendarDate): RangeReading {
  const selected = selectedIn(search, today);
  const chosen = selected ?? DEFAULT_RANGE;
  return { selected: chosen, resolved: resolveRange(chosen, today), invalid: selected === null };
}

/** A copy of `search` with its range replaced by `selected`. */
// @spec SHELL-RANGE-003
export function withRange(search: URLSearchParams, selected: SelectedRange): URLSearchParams {
  const next = withoutRange(search);
  if (selected.kind === 'preset') {
    next.set('range', selected.preset);
  } else {
    next.set('from', selected.from);
    next.set('to', selected.to);
  }
  return next;
}

export function withoutRange(search: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(search);
  for (const name of RANGE_PARAMETERS) next.delete(name);
  return next;
}
