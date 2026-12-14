import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { importsAnyOf, moduleImports } from '../test/moduleImports';

const sourceFiles = (dir: string) =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((path) => /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path))
    .map((path) => join(dir, path));

// @spec DMAIC-LAYER-001
describe('the Improvement module', () => {
  it('keeps its domain free of React, HTTP, and outer layers', () => {
    const files = sourceFiles('src/improvement/domain');
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const imports = moduleImports(file);
      expect(importsAnyOf(imports, ['react', 'react-dom', 'openapi-fetch']), file).toBe(false);
      expect(
        imports.filter((specifier) => /(application|infrastructure|ui|platform)\//.test(specifier)),
        file,
      ).toEqual([]);
    }
  });

  it('imports no other area module', () => {
    for (const file of sourceFiles('src/improvement')) {
      expect(
        moduleImports(file).filter((specifier) =>
          /(^|\/)(dimensions|insights|access-requests|administration|app)(\/|$)/.test(specifier),
        ),
        file,
      ).toEqual([]);
    }
  });
});
