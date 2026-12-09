import { readFileSync, readdirSync } from 'node:fs';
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

// @spec ACCESS-LIST-001, ACCESS-FORM-001
describe('the access-requests entries', () => {
  it('describe the administrator’s list and the public form', () => {
    const area = AREAS.find((candidate) => candidate.id === 'access-requests');
    expect(area).toMatchObject({
      group: 'administration',
      label: 'Access requests',
      scope: 'global',
      path: '/admin/access-requests',
      capability: 'readAccessRequests',
      availableInDemo: false,
      usesDateRange: false,
    });
    expect(PAGES.find((page) => page.path === '/request-access')).toMatchObject({
      title: 'Request access',
      requires: 'any',
    });
  });

  it('load lazily, each from its own module, with nothing imported up front', () => {
    const imports = moduleImports('src/access-requests/index.ts');
    expect(imports.sort()).toEqual(['./ui/AccessRequestsList', './ui/RequestAccessPage']);
    const source = readFileSync('src/access-requests/index.ts', 'utf8');
    expect(source).not.toMatch(/^import /m);
  });
});

// @spec DV-REG-001
describe('the Development Velocity entry', () => {
  it('is registered as a tenant dimension, readable in the demo, over the date range', () => {
    expect(AREAS.find((area) => area.id === 'development-velocity')).toMatchObject({
      label: 'Development Velocity',
      group: 'dimensions',
      scope: 'tenant',
      path: 'development-velocity',
      capability: 'viewReporting',
      availableInDemo: true,
      usesDateRange: true,
    });
  });
});
