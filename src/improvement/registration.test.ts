import { describe, expect, it } from 'vitest';
import { DEMO_READ_ROUTES } from '../platform/api/routes';

// @spec DMAIC-AREA-002
describe('the demo', () => {
  it('may read no improvement route', () => {
    expect(DEMO_READ_ROUTES.filter((route) => route.includes('/improvement'))).toEqual([]);
  });
});
