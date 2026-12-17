import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { validateProfileEnv } from './src/platform/config/profileConfig';

/** `opex-web-api`'s `Local` launch profile; the dev server proxies `/v1` there, as CloudFront does when deployed. */
const LOCAL_API = 'http://localhost:5080';

/**
 * Builds check the profile configuration and bundle only the sign-in adapter it selects.
 * The dev server and tests keep both adapters available.
 */
// @spec CFG-009, CFG-014, AUTH-LOCAL-004
export default defineConfig(({ command, mode }) => {
  const localAuthBundled =
    command !== 'build' ||
    validateProfileEnv(loadEnv(mode, process.cwd(), 'VITE_')).auth.kind === 'local';
  return {
    plugins: [react()],
    define: { __OPEX_LOCAL_AUTH__: JSON.stringify(localAuthBundled) },
    server: { proxy: { '/v1': LOCAL_API } },
  };
});
