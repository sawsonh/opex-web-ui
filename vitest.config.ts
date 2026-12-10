import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

export default defineConfig((configEnv) =>
  mergeConfig(
    viteConfig(configEnv),
    defineConfig({
      test: {
        environment: 'jsdom',
        setupFiles: ['./src/test/setup.ts'],
        // Pipeline scripts are tested here too; coverage stays on the app.
        include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
        // A fixed zone makes local-calendar-date behavior deterministic in tests.
        env: { TZ: 'America/Los_Angeles' },
        // SRP crypto and lazy chunks are slow when coverage and the bundle test load the CPU.
        testTimeout: 15_000,
        coverage: {
          provider: 'v8',
          reporter: ['text', 'html', 'json-summary'],
          include: ['src/**/*.{ts,tsx}'],
          exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/**/generated/**'],
          thresholds: { lines: 90, branches: 90, functions: 90, statements: 90 },
        },
      },
    }),
  ),
);
