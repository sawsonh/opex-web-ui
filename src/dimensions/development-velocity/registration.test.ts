import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEMO_READ_ROUTES } from '../../platform/api/routes';
import { moduleImports } from '../../test/moduleImports';

// @spec DV-REG-001, DV-REG-003
describe('the Development Velocity entry point', () => {
  it('loads the page lazily, with only its catalog entry up front', () => {
    const entry = 'src/dimensions/development-velocity/index.ts';
    expect(moduleImports(entry).sort()).toEqual([
      './domain/metrics',
      './ui/DevelopmentVelocityPage',
    ]);
    expect(readFileSync(entry, 'utf8')).not.toMatch(/^import /m);
  });
});

// @spec DV-REG-002
describe('the demo', () => {
  it('may read the six metrics and the repositories', () => {
    const base = '/tenants/{tenantId}/development-velocity';
    expect(DEMO_READ_ROUTES).toEqual(
      expect.arrayContaining([
        `${base}/pr-cycle-time`,
        `${base}/pr-time-to-first-engagement`,
        `${base}/pr-first-engagement-to-merge`,
        `${base}/pr-complexity`,
        `${base}/pr-changed-files`,
        `${base}/pr-complexity-comment-ratio`,
        `${base}/repositories`,
      ]),
    );
  });
});
