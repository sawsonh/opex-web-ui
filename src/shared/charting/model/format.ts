export type Unit = 'count' | 'percent' | 'duration' | 'ratio';

export interface SampleSize {
  readonly count: number;
  readonly noun: string;
  /** Replaces the default lead-in "based on", e.g. "mean of". */
  readonly lead?: string;
}

const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3_600;
const SECONDS_PER_DAY = 86_400;

function decimals(value: number, digits: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

function formatDuration(seconds: number, locale: string): string {
  if (seconds / SECONDS_PER_DAY >= 1) return `${decimals(seconds / SECONDS_PER_DAY, 1, locale)} d`;
  if (seconds / SECONDS_PER_HOUR >= 1)
    return `${decimals(seconds / SECONDS_PER_HOUR, 1, locale)} h`;
  return `${decimals(seconds / SECONDS_PER_MINUTE, 1, locale)} min`;
}

/**
 * Formats a metric value for axes, hovers, and tables. The caller supplies the locale
 * (the browser's, in the UI layer) so this model stays free of browser APIs.
 */
// @spec CHART-FMT-001, CHART-MODEL-001
export function formatValue(value: number, unit: Unit, locale: string): string {
  switch (unit) {
    case 'count':
      return decimals(value, 0, locale);
    case 'percent':
      return `${decimals(value, 1, locale)}%`;
    case 'ratio':
      return decimals(value, 2, locale);
    case 'duration':
      return formatDuration(value, locale);
  }
}

// @spec CHART-FMT-005
export function formatSampleSize(sample: SampleSize, locale: string): string {
  const noun = sample.count === 1 ? sample.noun : `${sample.noun}s`;
  return `${sample.lead ?? 'based on'} ${decimals(sample.count, 0, locale)} ${noun}`;
}
