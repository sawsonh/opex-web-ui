/** A calendar date in `YYYY-MM-DD` form, with no time or time zone. */
export type CalendarDate = string;

export type DateRangePreset =
  'last-7-days' | 'last-30-days' | 'last-90-days' | 'last-quarter' | 'year-to-date';

export interface DateRange {
  readonly from: CalendarDate;
  readonly to: CalendarDate;
}

export function resolvePreset(_preset: DateRangePreset, _today: CalendarDate): DateRange {
  throw new Error('Not implemented');
}

export function localCalendarDate(_now: Date): CalendarDate {
  throw new Error('Not implemented');
}
