import { afterEach, describe, expect, it, vi } from 'vitest';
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
