export type Unit = 'count' | 'percent' | 'duration' | 'ratio';

export interface SampleSize {
  readonly count: number;
  readonly noun: string;
}

export function formatValue(_value: number, _unit: Unit, _locale: string): string {
  throw new Error('Not implemented');
}

export function formatSampleSize(_sample: SampleSize, _locale: string): string {
  throw new Error('Not implemented');
}
