import { describe, expect, it } from 'vitest';
import { importsAnyOf, moduleImports } from '../../../test/moduleImports';
import { formatSampleSize, formatValue, type Unit } from './format';

// @spec CHART-FMT-001
describe('formatValue', () => {
  it.each<[number, Unit, string, string]>([
    [1204, 'count', 'en-US', '1,204'],
    [1204, 'count', 'de-DE', '1.204'],
    [0, 'count', 'en-US', '0'],
    [3.6, 'count', 'en-US', '4'],
    [83.44, 'percent', 'en-US', '83.4%'],
    [83.44, 'percent', 'de-DE', '83,4%'],
    [100, 'percent', 'en-US', '100.0%'],
    [0, 'percent', 'en-US', '0.0%'],
    [0.4719, 'ratio', 'en-US', '0.47'],
    [2, 'ratio', 'en-US', '2.00'],
    [30, 'duration', 'en-US', '0.5 min'],
    [90, 'duration', 'en-US', '1.5 min'],
    [3600, 'duration', 'en-US', '1.0 h'],
    [11520, 'duration', 'en-US', '3.2 h'],
    [11520, 'duration', 'de-DE', '3,2 h'],
    [86400, 'duration', 'en-US', '1.0 d'],
    [172800, 'duration', 'en-US', '2.0 d'],
  ])('formats %s %s in %s as %j', (value, unit, locale, expected) => {
    expect(formatValue(value, unit, locale)).toBe(expected);
  });
});

// @spec CHART-FMT-005
describe('formatSampleSize', () => {
  it.each([
    [{ count: 14, noun: 'PR' }, 'based on 14 PRs'],
    [{ count: 1, noun: 'PR' }, 'based on 1 PR'],
    [{ count: 1204, noun: 'incident' }, 'based on 1,204 incidents'],
    [{ count: 0, noun: 'ticket' }, 'based on 0 tickets'],
    [{ count: 3, noun: 'incident', lead: 'mean of' }, 'mean of 3 incidents'],
  ])('formats %j as %j', (sample, expected) => {
    expect(formatSampleSize(sample, 'en-US')).toBe(expected);
  });
});

// @spec CHART-MODEL-001
describe('dependencies', () => {
  it('imports nothing from Plotly, React, or the browser', () => {
    const imports = moduleImports('src/shared/charting/model/format.ts');
    expect(
      importsAnyOf(imports, ['plotly.js', 'plotly.js-basic-dist-min', 'react', 'react-dom']),
    ).toBe(false);
  });
});
