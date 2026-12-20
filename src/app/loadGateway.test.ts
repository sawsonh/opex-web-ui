import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ProfileConfig } from '../platform/config/profileConfig';
import { fakeJwt } from '../test/jwt';
import { memoryStorage } from '../test/memoryStorage';
import { loadGateway } from './loadGateway';

const editorToken = fakeJwt({
  sub: 'dev-editor',
  email: 'ed@example.com',
  'cognito:groups': ['opex-editor', 'tenant-aaaaaaaaaaaaaaaaaaaaaaaa'],
});

// @spec CFG-013
describe('loadGateway', () => {
  it('uses the development identities when auth.kind is local, whatever the profile', async () => {
    const config: ProfileConfig = {
      profile: 'QA',
      auth: { kind: 'local', identities: [{ label: 'Editor', pool: 'main', token: editorToken }] },
    };
    const loaded = await loadGateway(config.auth, memoryStorage());
    if (loaded.kind !== 'local') throw new Error('expected the LOCAL gateway');
    expect(loaded.identities.map((identity) => identity.label)).toEqual(['Editor']);
    await expect(loaded.gateway.signInAs('Editor')).resolves.toMatchObject({
      email: 'Editor',
      role: 'opex-editor',
    });
  });

  it('uses Cognito when auth.kind is cognito, whatever the profile', async () => {
    const config: ProfileConfig = {
      profile: 'LOCAL',
      auth: {
        kind: 'cognito',
        region: 'eu-west-1',
        mainPool: { userPoolId: 'eu-west-1_MainPool1', clientId: 'mainclient1' },
        adminPool: { userPoolId: 'eu-west-1_AdminPool2', clientId: 'adminclient2' },
      },
    };
    const loaded = await loadGateway(config.auth, memoryStorage());
    expect(loaded.kind).toBe('cognito');
    expect(typeof (loaded.gateway as { signIn?: unknown }).signIn).toBe('function');
  });
});

/** Every non-test source file, relative to the repository root. */
function sourceFiles(directory = 'src'): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

// @spec CFG-013, SHELL-FAIL-007
describe('use of the profile name', () => {
  it('is read only for display: the environment badge and the failure detail', () => {
    const readers = sourceFiles()
      .filter((path) => !path.startsWith(join('src', 'test')))
      .filter((path) => /\.profile\b/.test(readFileSync(path, 'utf8')))
      .map((path) => relative('.', path));
    expect(readers.sort()).toEqual([
      'src/app/failureDetail.ts',
      'src/app/layout/EnvironmentBadge.tsx',
    ]);
  });
});
