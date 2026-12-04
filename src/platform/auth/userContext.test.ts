import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fakeJwt } from '../../test/jwt';
import { userContextFrom } from './userContext';

const TENANT_A = '6b0480d6e2f81b78584bc4d6';
const TENANT_B = '6b0480d6e2f81b78584bc4d7';

function contextFor(pool: 'main' | 'admin', groups?: unknown) {
  return userContextFrom({
    pool,
    accessToken: fakeJwt({
      sub: 'user-1',
      ...(groups === undefined ? {} : { 'cognito:groups': groups }),
    }),
    idToken: fakeJwt({ sub: 'user-1', email: 'ana@example.com' }),
  });
}

// @spec AUTH-CLAIMS-001
describe('main-pool role', () => {
  it('is opex-editor when the groups contain it', () => {
    expect(contextFor('main', ['opex-editor'])?.role).toBe('opex-editor');
  });

  it.each([
    ['no groups claim', undefined],
    ['an empty list', []],
    ['only a tenant group', [`tenant-${TENANT_A}`]],
    ['opex-admin, which means nothing in the main pool', ['opex-admin']],
    ['a groups claim that is not a list', 'opex-editor'],
  ])('is null with %s', (_name, groups) => {
    expect(contextFor('main', groups)?.role).toBeNull();
  });
});

// @spec AUTH-CLAIMS-002
describe('main-pool tenants', () => {
  it('lists tenant groups in group order without duplicates', () => {
    const groups = [
      `tenant-${TENANT_B}`,
      'opex-editor',
      `tenant-${TENANT_A}`,
      `tenant-${TENANT_B}`,
    ];
    expect(contextFor('main', groups)?.tenants).toEqual({
      kind: 'listed',
      tenants: [TENANT_B, TENANT_A],
    });
  });

  it('ignores tenant groups whose id is malformed', () => {
    const groups = ['tenant-acme', 'tenant-', `tenant-${TENANT_A.toUpperCase()}`, 42];
    expect(contextFor('main', groups)?.tenants).toEqual({ kind: 'listed', tenants: [] });
  });
});

// @spec AUTH-CLAIMS-003
describe('admin-pool context', () => {
  it.each([
    ['no groups', undefined],
    ['tenant groups', [`tenant-${TENANT_A}`]],
  ])('is opex-admin for all tenants with %s', (_name, groups) => {
    expect(contextFor('admin', groups)).toMatchObject({
      pool: 'admin',
      role: 'opex-admin',
      tenants: { kind: 'all' },
    });
  });
});

// @spec AUTH-CLAIMS-004
describe('identity', () => {
  it('takes userId from the access token and email from the ID token', () => {
    const context = userContextFrom({
      pool: 'main',
      accessToken: fakeJwt({ sub: 'access-sub' }),
      idToken: fakeJwt({ sub: 'id-sub', email: 'zoë@example.com' }),
    });
    expect(context).toMatchObject({ userId: 'access-sub', email: 'zoë@example.com' });
  });

  it('uses the label as the email of a LOCAL identity', () => {
    const context = userContextFrom({
      pool: 'main',
      accessToken: fakeJwt({ sub: 'dev-1' }),
      label: 'Editor (Acme)',
    });
    expect(context).toMatchObject({ userId: 'dev-1', email: 'Editor (Acme)' });
  });
});

// @spec AUTH-CLAIMS-005
describe('Cognito claim names', () => {
  it('appear only in platform/auth and in tests', () => {
    const offenders = readdirSync('src', { recursive: true, encoding: 'utf8' })
      .filter((path) => /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path))
      .filter((path) => !path.startsWith(join('platform', 'auth')))
      .filter((path) => readFileSync(join('src', path), 'utf8').includes('cognito:'));
    expect(offenders).toEqual([]);
  });
});

// @spec AUTH-CLAIMS-007
describe('unreadable access tokens', () => {
  it.each([
    ['a payload that is not base64url JSON', 'aaa.bbb.ccc'],
    ['a payload that is not an object', `e30.${btoa('null')}.x`],
    ['no payload', 'token'],
    ['no sub', fakeJwt({ 'cognito:groups': ['opex-editor'] })],
  ])('yield no context with %s', (_name, accessToken) => {
    expect(userContextFrom({ pool: 'main', accessToken, label: 'Dev' })).toBeNull();
  });
});
