import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { moduleImports } from '../test/moduleImports';
import { AREAS, PAGES } from './areas';

const AREA_MODULES =
  /^\.\.\/(dimensions|insights|improvement|access-requests|administration)(\/|$)/;

// @spec SHELL-COMP-002
describe('the area registry', () => {
  it('has unique ids and paths', () => {
    const ids = AREAS.map((area) => area.id);
    const paths = [
      ...AREAS.map((area) => `${area.scope}:${area.path}`),
      ...PAGES.map((p) => p.path),
    ];
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it('gives global areas absolute paths and tenant areas single segments', () => {
    for (const area of AREAS) {
      expect(area.path).toMatch(area.scope === 'global' ? /^\/[a-z/-]+$/ : /^[a-z-]+$/);
    }
  });

  it('is the only shell module that imports area modules, and only their entry points', () => {
    const shellFiles = readdirSync('src/app', { recursive: true, encoding: 'utf8' })
      .filter((path) => /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path))
      .map((path) => join('src/app', path));
    for (const file of shellFiles) {
      const areaImports = moduleImports(file).filter((specifier) => AREA_MODULES.test(specifier));
      if (file === join('src/app', 'areas.ts')) {
        for (const specifier of areaImports) {
          expect(specifier).toMatch(/^\.\.\/(dimensions\/[a-z-]+|[a-z-]+)(\/index)?$/);
        }
      } else {
        expect(areaImports, file).toEqual([]);
      }
    }
  });
});
