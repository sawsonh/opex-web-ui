import { describe, expect, it } from 'vitest';
import type { ChartSpec } from './chartSpec';
import { tableOf } from './table';

const SPEC: ChartSpec = {
  title: 'PR Cycle Time',
  kind: 'line',
  unit: { kind: 'duration' },
  range: { from: '2026-08-30', to: '2026-09-15' },
  series: [
    {
      id: 'tenant',
      label: 'All repositories',
      points: [
        { start: '2026-08-30', end: '2026-08-30', y: 60, partial: true, sampleSize: 2 },
        { start: '2026-08-31', end: '2026-09-06', y: 192, partial: false, sampleSize: 14 },
        { start: '2026-09-07', end: '2026-09-13', y: null },
        { start: '2026-09-14', end: '2026-09-15', y: 30, partial: true, sampleSize: 1 },
      ],
    },
    {
      id: 'acme/api',
      label: 'acme/api',
      points: [
        { start: '2026-08-30', end: '2026-08-30', y: null },
        { start: '2026-08-31', end: '2026-09-06', y: 45, partial: false, sampleSize: 3 },
        { start: '2026-09-07', end: '2026-09-13', y: null },
        { start: '2026-09-14', end: '2026-09-15', y: null },
      ],
    },
  ],
  asOf: null,
  dataThrough: '2026-09-14',
};

// @spec CHART-INT-007
describe('tableOf', () => {
  it('gives a row per bucket and a column per series, marking gaps and partial values', () => {
    expect(tableOf(SPEC, 'en-US')).toEqual({
      columns: ['All repositories', 'acme/api'],
      rows: [
        { period: 'Aug 30, 2026', cells: ['1.0 h (partial)', 'No data'] },
        { period: 'Aug 31 – Sep 6, 2026', cells: ['3.2 h', '45.0 min'] },
        { period: 'Sep 7 – 13, 2026', cells: ['No data', 'No data'] },
        { period: 'Sep 14 – 15, 2026', cells: ['30.0 min (partial)', 'No data'] },
      ],
    });
  });
});
