// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { coverageTable } from './coverageSummary.ts';

const metric = (pct: number, covered: number, total: number) => ({ pct, covered, total });

describe('the coverage summary', () => {
  // @spec PIPE-TEST-002
  it('is a Markdown table of the four totals', () => {
    expect(
      coverageTable({
        total: {
          lines: metric(97.77, 977, 999),
          statements: metric(96.9, 969, 1000),
          functions: metric(97.42, 377, 387),
          branches: metric(92.7, 927, 1000),
        },
      }),
    ).toBe(
      [
        '### Coverage',
        '',
        '| Metric | Covered | Total | % |',
        '|---|---:|---:|---:|',
        '| Lines | 977 | 999 | 97.77 |',
        '| Statements | 969 | 1000 | 96.9 |',
        '| Functions | 377 | 387 | 97.42 |',
        '| Branches | 927 | 1000 | 92.7 |',
        '',
      ].join('\n'),
    );
  });
});
