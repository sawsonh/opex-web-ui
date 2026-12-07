import type { CalendarDate, DateRange, DateRangePreset } from '../shared/domain/dateRange';

export type SelectedRange =
  | { readonly kind: 'preset'; readonly preset: DateRangePreset }
  | { readonly kind: 'custom'; readonly from: CalendarDate; readonly to: CalendarDate };

export interface RangeReading {
  readonly selected: SelectedRange;
  readonly resolved: DateRange;
  readonly invalid: boolean;
}

export const DEFAULT_RANGE: SelectedRange = { kind: 'preset', preset: 'last-30-days' };

export function readRange(_search: URLSearchParams, _today: CalendarDate): RangeReading {
  throw new Error('Not implemented');
}

export function withRange(_search: URLSearchParams, _selected: SelectedRange): URLSearchParams {
  throw new Error('Not implemented');
}
