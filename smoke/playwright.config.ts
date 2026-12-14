import { defineConfig, devices } from '@playwright/test';

const appUrl = process.env['APP_URL'];
if (appUrl === undefined || appUrl === '') throw new Error('Set APP_URL to the deployed app.');

/** The smoke test, run against a deployed environment by the pipeline's Smoke Test stage. */
export default defineConfig({
  testDir: '.',
  testMatch: '*.smoke.ts',
  outputDir: './test-results',
  // Each check retries for up to 2 minutes to absorb CloudFront propagation.
  timeout: 6 * 60_000,
  expect: { timeout: 2 * 60_000 },
  retries: 0,
  reporter: [['list']],
  use: { baseURL: appUrl, trace: 'retain-on-failure', ...devices['Desktop Chrome'] },
});
