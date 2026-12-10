import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { moduleImports } from '../test/moduleImports';
import { DEVELOPMENT_VELOCITY_METRICS } from '../dimensions/development-velocity/domain/metrics';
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

// @spec ADMIN-SET-001, ADMIN-TEN-001
describe('the Tenant Administration entries', () => {
  it('describe Settings for a tenant and the administrator’s Tenants page', () => {
    expect(AREAS.find((area) => area.id === 'tenant-administration')).toMatchObject({
      label: 'Settings',
      group: 'administration',
      scope: 'tenant',
      path: 'settings',
      capability: 'editTenantConfiguration',
      availableInDemo: false,
      usesDateRange: false,
    });
    expect(AREAS.find((area) => area.id === 'tenants')).toMatchObject({
      label: 'Tenants',
      group: 'administration',
      scope: 'global',
      path: '/admin/tenants',
      capability: 'manageTenants',
      availableInDemo: false,
      usesDateRange: false,
    });
  });

  it('load lazily, each page from its own module', () => {
    const imports = moduleImports('src/administration/index.ts');
    expect(imports.sort()).toEqual(['./ui/SettingsPage', './ui/TenantsPage']);
    expect(readFileSync('src/administration/index.ts', 'utf8')).not.toMatch(/^import /m);
  });
});

// @spec INS-AREA-001
describe('the Insights entry', () => {
  it('is registered for a tenant, readable in the demo, without the date range', () => {
    expect(AREAS.find((area) => area.id === 'insights')).toMatchObject({
      label: 'Insights',
      group: 'insights',
      scope: 'tenant',
      path: 'insights',
      capability: 'viewInsights',
      availableInDemo: true,
      usesDateRange: false,
    });
  });

  it('loads lazily', () => {
    expect(moduleImports('src/insights/index.ts')).toEqual(['./ui/InsightsPage']);
    expect(readFileSync('src/insights/index.ts', 'utf8')).not.toMatch(/^import /m);
  });
});

// @spec DMAIC-AREA-001
describe('the Improvement entry', () => {
  it('is registered for a tenant, after Insights, outside the demo, without the date range', () => {
    const ids = AREAS.map((area) => area.id);
    expect(ids.indexOf('improvement')).toBe(ids.indexOf('insights') + 1);
    expect(AREAS.find((area) => area.id === 'improvement')).toMatchObject({
      label: 'Improvement',
      group: 'improvement',
      scope: 'tenant',
      path: 'improvement',
      capability: 'viewImprovement',
      availableInDemo: false,
      usesDateRange: false,
    });
  });

  it('loads lazily', () => {
    expect(moduleImports('src/improvement/index.ts')).toEqual(['./ui/ImprovementPage']);
    expect(readFileSync('src/improvement/index.ts', 'utf8')).not.toMatch(/^import /m);
  });
});

// @spec DV-REG-003
describe('the Development Velocity catalog entry', () => {
  it('names the dimension, its repositories, and the metrics its page uses', () => {
    const entry = AREAS.find((area) => area.id === 'development-velocity')?.reportingArea;
    expect(entry).toEqual({
      area: 'development-velocity',
      title: 'Development Velocity',
      sourceItems: { path: 'repositories', label: 'Repository', all: 'All repositories' },
      metrics: DEVELOPMENT_VELOCITY_METRICS,
    });
  });
});
