import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

interface Metric {
  readonly covered: number;
  readonly total: number;
  readonly pct: number;
}

/** The `total` entry of Vitest's `json-summary` coverage report. */
export interface CoverageSummary {
  readonly total: Readonly<Record<'lines' | 'statements' | 'functions' | 'branches', Metric>>;
}

const ROWS = [
  ['Lines', 'lines'],
  ['Statements', 'statements'],
  ['Functions', 'functions'],
  ['Branches', 'branches'],
] as const;

/** The coverage totals as a Markdown table for the job summary. */
// @spec PIPE-TEST-002
export function coverageTable(summary: CoverageSummary): string {
  const rows = ROWS.map(([label, key]) => {
    const { covered, total, pct } = summary.total[key];
    return `| ${label} | ${String(covered)} | ${String(total)} | ${String(pct)} |`;
  });
  return [
    '### Coverage',
    '',
    '| Metric | Covered | Total | % |',
    '|---|---:|---:|---:|',
    ...rows,
    '',
  ].join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const path = process.argv[2];
  if (path === undefined) throw new Error('usage: coverageSummary.ts <coverage-summary.json>');
  process.stdout.write(coverageTable(JSON.parse(readFileSync(path, 'utf8')) as CoverageSummary));
}
