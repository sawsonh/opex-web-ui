import { describe, expect, it } from 'vitest';
import { can, type Capability, type DemoVisitor } from './capabilities';
import type { UserContext } from './userContext';

const TENANT = '6b0480d6e2f81b78584bc4d6';
const OTHER = '6b0480d6e2f81b78584bc4d7';

const editor: UserContext = {
  pool: 'main',
  userId: 'editor-1',
  email: 'ana@example.com',
  role: 'opex-editor',
  tenants: { kind: 'listed', tenants: [TENANT] },
};
const noRole: UserContext = { ...editor, role: null };
const admin: UserContext = {
  pool: 'admin',
  userId: 'admin-1',
  email: 'root@example.com',
  role: 'opex-admin',
  tenants: { kind: 'all' },
};
const demo: DemoVisitor = { demoTenant: TENANT };

const READS: Capability[] = ['viewReporting', 'viewInsights'];
const MEMBER_ONLY: Capability[] = [
  'viewImprovement',
  'editTenantConfiguration',
  'requestInsightsRun',
  'giveAnomalyFeedback',
  'writeImprovementTickets',
];
const ADMIN_ONLY: Capability[] = ['readAccessRequests', 'manageTenants'];

// @spec AUTH-CAP-001
describe.each(READS)('%s', (capability) => {
  it('is granted in the demo only for the tenant in the route', () => {
    expect(can(demo, capability, TENANT)).toBe(true);
    expect(can(demo, capability, OTHER)).toBe(false);
    expect(can({ demoTenant: null }, capability, TENANT)).toBe(false);
  });
});

// @spec AUTH-CAP-002
describe.each(MEMBER_ONLY)('%s', (capability) => {
  it('is never granted in the demo', () => {
    expect(can(demo, capability, TENANT)).toBe(false);
  });
});

// @spec AUTH-CAP-001, AUTH-CAP-002
describe.each([...READS, ...MEMBER_ONLY])('%s for signed-in users', (capability) => {
  it('is granted to an editor for listed tenants only', () => {
    expect(can(editor, capability, TENANT)).toBe(true);
    expect(can(editor, capability, OTHER)).toBe(false);
  });

  it('is granted to the administrator for any tenant', () => {
    expect(can(admin, capability, TENANT)).toBe(true);
    expect(can(admin, capability, OTHER)).toBe(true);
  });

  it('is denied to a user with no role and to a signed-out visitor', () => {
    expect(can(noRole, capability, TENANT)).toBe(false);
    expect(can(null, capability, TENANT)).toBe(false);
  });

  // @spec AUTH-CAP-005
  it('is denied when no tenant is given', () => {
    expect(can(editor, capability)).toBe(false);
    expect(can(admin, capability)).toBe(false);
  });
});

// @spec AUTH-CAP-003
describe.each(ADMIN_ONLY)('%s', (capability) => {
  it('is granted only to the administrator', () => {
    expect(can(admin, capability)).toBe(true);
    for (const user of [editor, noRole, demo, null]) expect(can(user, capability)).toBe(false);
  });
});

// @spec AUTH-CAP-004
describe('submitAccessRequest', () => {
  it('is granted to everyone', () => {
    for (const user of [admin, editor, noRole, demo, null]) {
      expect(can(user, 'submitAccessRequest')).toBe(true);
    }
  });
});
