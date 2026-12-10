import { describe, expect, it } from 'vitest';
import { DEMO_READ_ROUTES } from '../platform/api/routes';

// @spec INS-AREA-002
describe('the demo', () => {
  it('may read reports and nothing else of insights', () => {
    expect(DEMO_READ_ROUTES.filter((route) => route.includes('/insights'))).toEqual([
      '/tenants/{tenantId}/insights/reports',
      '/tenants/{tenantId}/insights/reports/{reportId}',
    ]);
  });
});
