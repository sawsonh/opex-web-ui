import type { CalendarDate } from '../../domain/dateRange';
import { formatCalendarDate, formatCalendarDateRange } from '../../domain/calendarDateFormat';

/** How a metric's values read; see the Charting design, Formatting. */
export type Unit =
  | { readonly kind: 'count' }
  | { readonly kind: 'number'; readonly label: string }
  | { readonly kind: 'percent' }
  | { readonly kind: 'duration' }
  | { readonly kind: 'rate'; readonly label: string };

/** What a metric's sample size counts, e.g. pull requests. */
export interface SampleNoun {
  readonly one: string;
  readonly other: string;
}

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;

function oneDecimal(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value);
}

/** Durations arrive in minutes and read in the largest unit that keeps them at least 1. */
function formatDuration(minutes: number, locale: string): string {
  if (Math.abs(minutes) >= MINUTES_PER_DAY) {
    return `${oneDecimal(minutes / MINUTES_PER_DAY, locale)} d`;
  }
  if (Math.abs(minutes) >= MINUTES_PER_HOUR) {
    return `${oneDecimal(minutes / MINUTES_PER_HOUR, locale)} h`;
  }
  return `${oneDecimal(minutes, locale)} min`;
}

// @spec CHART-FMT-001, CHART-FMT-002
export function formatValue(value: number, unit: Unit, locale: string): string {
  switch (unit.kind) {
    case 'count':
      return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value);
    case 'number':
    case 'rate':
      return `${oneDecimal(value, locale)} ${unit.label}`;
    case 'percent':
      return `${oneDecimal(value, locale)}%`;
    case 'duration':
      return formatDuration(value, locale);
  }
}

// @spec CHART-FMT-005
export function formatSampleSize(count: number, noun: SampleNoun, locale: string): string {
  const plural = new Intl.PluralRules(locale).select(count);
  const word = plural === 'one' ? noun.one : noun.other;
  return `based on ${new Intl.NumberFormat(locale).format(count)} ${word}`;
}

const MINUS = '−';

// @spec CHART-COLOR-005
export function formatChange(changePercent: number, locale: string): string {
  const magnitude = oneDecimal(Math.abs(changePercent), locale);
  return `${changePercent < 0 ? MINUS : '+'}${magnitude}%`;
}

/** A bucket's name: its date, or its first and last days. Plain spaces, whatever Intl uses. */
// @spec CHART-FMT-004
export function periodName(start: CalendarDate, end: CalendarDate, locale: string): string {
  const name =
    start === end
      ? formatCalendarDate(start, locale)
      : formatCalendarDateRange({ from: start, to: end }, locale);
  return name.replace(/\s/g, ' ');
}
