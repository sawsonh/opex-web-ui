import { afterEach, describe, expect, it, vi } from 'vitest';
import { build, type Rolldown } from 'vite';
import viteConfig from '../../../vite.config';

afterEach(() => {
  vi.unstubAllEnvs();
});

function resolve(command: 'build' | 'serve') {
  return viteConfig({ command, mode: 'production', isSsrBuild: false, isPreview: false });
}

// @spec CFG-009
describe('the Vite configuration', () => {
  it('fails the build when the profile configuration is invalid', () => {
    vi.stubEnv('VITE_PROFILE', 'STAGING');
    expect(() => resolve('build')).toThrow(/VITE_PROFILE/);
  });

  it('builds when the profile configuration is valid', () => {
    vi.stubEnv('VITE_PROFILE', 'LOCAL');
    vi.stubEnv(
      'VITE_LOCAL_IDENTITIES',
      JSON.stringify([{ label: 'Editor', pool: 'main', token: 'aaa.bbb.ccc' }]),
    );
    expect(() => resolve('build')).not.toThrow();
  });

  it('does not check the configuration for the dev server or tests', () => {
    vi.stubEnv('VITE_PROFILE', 'STAGING');
    expect(() => resolve('serve')).not.toThrow();
  });
});

// @spec CFG-014
describe('the dev server', () => {
  it('proxies /v1 to opex-web-api on localhost:5080', () => {
    vi.stubEnv('VITE_PROFILE', 'LOCAL');
    expect(resolve('serve').server?.proxy).toEqual({ '/v1': 'http://localhost:5080' });
  });
});

const QA_ENV = {
  VITE_PROFILE: 'QA',
  VITE_COGNITO_REGION: 'eu-west-1',
  VITE_MAIN_USER_POOL_ID: 'eu-west-1_MainPool1',
  VITE_MAIN_USER_POOL_CLIENT_ID: 'mainclient1',
  VITE_ADMIN_USER_POOL_ID: 'eu-west-1_AdminPool2',
  VITE_ADMIN_USER_POOL_CLIENT_ID: 'adminclient2',
};

function stubEnv(env: Record<string, string>): void {
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
}

// @spec AUTH-LOCAL-004
describe('the LOCAL sign-in adapter in bundles', () => {
  it('is switched off for a Cognito build', () => {
    stubEnv(QA_ENV);
    expect(resolve('build').define).toEqual({ __OPEX_LOCAL_AUTH__: 'false' });
  });

  it('is switched on for a LOCAL build, the dev server, and tests', () => {
    stubEnv({
      VITE_PROFILE: 'LOCAL',
      VITE_LOCAL_IDENTITIES: JSON.stringify([{ label: 'Editor', pool: 'main', token: 'a.b.c' }]),
    });
    expect(resolve('build').define).toEqual({ __OPEX_LOCAL_AUTH__: 'true' });
    vi.stubEnv('VITE_PROFILE', 'QA');
    expect(resolve('serve').define).toEqual({ __OPEX_LOCAL_AUTH__: 'true' });
  });

  it('is absent from every chunk of a Cognito build', { timeout: 60_000 }, async () => {
    stubEnv(QA_ENV);
    const output = await build({ logLevel: 'silent', build: { write: false } });
    const results = (Array.isArray(output) ? output : [output]) as Rolldown.RolldownOutput[];
    const chunks = results.flatMap((result) => result.output);
    const code = chunks.map((chunk) => (chunk.type === 'chunk' ? chunk.code : '')).join('\n');

    expect(code).toContain('eu-west-1_MainPool1');
    expect(code).not.toContain('local/start.sh');
  });
});
