import { describe, expect, it } from 'vitest';
import { hasData, hasPartial, periodsWithoutData, type ChartSpec, type Point } from './chartSpec';

const value = (start: string, y: number, partial = false): Point => ({
  start,
  end: start,
  y,
  partial,
  sampleSize: null,
});
const gap = (start: string): Point => ({ start, end: start, y: null });

function spec(...series: Point[][]): ChartSpec {
  return {
    title: 'PR Cycle Time',
    kind: 'line',
    unit: { kind: 'duration' },
    range: { from: '2026-08-01', to: '2026-08-03' },
    series: series.map((points, index) => ({
      id: `s${String(index)}`,
      label: `S${String(index)}`,
      points,
    })),
    asOf: null,
    dataThrough: null,
  };
}

// @spec CHART-QUAL-002
describe('periodsWithoutData', () => {
  it('counts the buckets in which any series has no data, once each', () => {
    expect(
      periodsWithoutData(
        spec(
          [value('2026-08-01', 1), gap('2026-08-02'), value('2026-08-03', 1)],
          [gap('2026-08-01'), gap('2026-08-02'), value('2026-08-03', 2)],
        ),
      ),
    ).toBe(2);
    expect(periodsWithoutData(spec([value('2026-08-01', 1)]))).toBe(0);
  });
});

// @spec CHART-QUAL-005
describe('hasData', () => {
  it('is false with no points or only gaps', () => {
    expect(hasData(spec([]))).toBe(false);
    expect(hasData(spec([gap('2026-08-01')], [gap('2026-08-01')]))).toBe(false);
    expect(hasData(spec([gap('2026-08-01')], [value('2026-08-01', 0)]))).toBe(true);
  });
});

// @spec CHART-QUAL-004
describe('hasPartial', () => {
  it('is true only when a point says so', () => {
    expect(hasPartial(spec([value('2026-08-01', 1), gap('2026-08-02')]))).toBe(false);
    expect(hasPartial(spec([value('2026-08-01', 1)], [value('2026-08-01', 1, true)]))).toBe(true);
  });
});
