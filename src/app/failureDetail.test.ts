import { describe, expect, it } from 'vitest';
import type { ProfileConfig } from '../platform/config/profileConfig';
import { failureDetailEnabled } from './failureDetail';

const LOCAL: ProfileConfig = { profile: 'LOCAL', auth: { kind: 'local', identities: [] } };
const cognito = (profile: 'QA' | 'PROD'): ProfileConfig => ({
  profile,
  auth: {
    kind: 'cognito',
    region: 'eu-west-1',
    mainPool: { userPoolId: 'eu-west-1_Main', clientId: 'main' },
    adminPool: { userPoolId: 'eu-west-1_Admin', clientId: 'admin' },
  },
});

// @spec SHELL-FAIL-007
describe('failureDetailEnabled', () => {
  it('enables the failure detail in LOCAL', () => {
    expect(failureDetailEnabled(LOCAL)).toBe(true);
  });

  it.each(['QA', 'PROD'] as const)('disables it in %s', (profile) => {
    expect(failureDetailEnabled(cognito(profile))).toBe(false);
  });
});
