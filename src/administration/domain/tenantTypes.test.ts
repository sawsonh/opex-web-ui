import { describe, expect, it } from 'vitest';
import { MAX_TENANT_NAME_LENGTH, TENANT_TYPES, tenantTypeLabel } from './tenantTypes';

// @spec ADMIN-TEN-004
describe('tenant types', () => {
  it('are offered as Customer, Sandbox, and Demo, with what each means', () => {
    expect(TENANT_TYPES).toEqual([
      { type: 'CUSTOMER', label: 'Customer' },
      { type: 'SANDBOX', label: 'Sandbox', description: 'Behaves like Customer; for testing.' },
      {
        type: 'DEMO',
        label: 'Demo',
        description: 'Its reporting data and insights are visible to anyone without signing in.',
      },
    ]);
    expect(tenantTypeLabel('DEMO')).toBe('Demo');
    expect(MAX_TENANT_NAME_LENGTH).toBe(100);
  });
});
