import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { importsAnyOf, moduleImports } from '../../test/moduleImports';

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

const PLOTLY = ['plotly.js', 'plotly.js-basic-dist-min', 'plotly.js-dist-min', 'react-plotly.js'];

// @spec CHART-MODEL-001
describe('the charting model', () => {
  it('imports no Plotly, React, or DOM code', () => {
    for (const file of sourceFiles('src/shared/charting/model')) {
      const imports = moduleImports(file);
      expect(importsAnyOf(imports, [...PLOTLY, 'react', 'react-dom']), file).toBe(false);
      expect(
        imports.filter((specifier) => /\/(ui|plotly|dimension)\//.test(specifier)),
        file,
      ).toEqual([]);
      expect(readFileSync(file, 'utf8'), file).not.toMatch(/\b(document|window|navigator)\./);
    }
  });
});

// @spec CHART-MODEL-002, CHART-PLOTLY-001
describe('Plotly', () => {
  it('is loaded only by loadPlotly, as the basic bundle, by a dynamic import', () => {
    const importers = sourceFiles('src').filter((file) => {
      const imports = moduleImports(file).filter((specifier) => importsAnyOf([specifier], PLOTLY));
      // Type-only imports of plotly.js's declarations carry no code.
      const source = readFileSync(file, 'utf8');
      return imports.some(
        (specifier) =>
          !new RegExp(`import type[^;]*from ['"]${specifier.replace(/\./g, '\\.')}['"]`).test(
            source,
          ),
      );
    });
    expect(importers).toEqual(['src/shared/charting/plotly/loadPlotly.ts']);
    const source = readFileSync('src/shared/charting/plotly/loadPlotly.ts', 'utf8');
    expect(source).toMatch(/import\(\s*['"]plotly\.js-basic-dist-min['"]\s*\)/);
    expect(source).not.toMatch(/^import [^t].*plotly/m);
  });

  it('is called only by PlotlyChart', () => {
    const callers = sourceFiles('src').filter((file) =>
      // Type-only imports carry no code.
      /^import \{[^}]*\} from ['"][./]*(?:\/|.*\/)loadPlotly['"]/m.test(readFileSync(file, 'utf8')),
    );
    expect(callers).toEqual(['src/shared/charting/plotly/PlotlyChart.tsx']);
  });
});
