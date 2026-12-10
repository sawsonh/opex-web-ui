import { defineConfig } from 'eslint/config';
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import boundaries from 'eslint-plugin-boundaries';
import globals from 'globals';

const AREAS = ['dimensions/*', 'insights', 'improvement', 'access-requests', 'administration'];

export default defineConfig(
  { ignores: ['dist', 'coverage', 'src/**/generated/**', 'smoke/test-results'] },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      globals: { ...globals.browser },
      parserOptions: {
        projectService: { allowDefaultProject: ['eslint.config.js'] },
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks, 'jsx-a11y': jsxA11y, boundaries },
    settings: {
      // Lets the boundaries plugin resolve TypeScript imports to files.
      'import/resolver': { typescript: { alwaysTryTypes: true } },
      // HLD § Module structure: app → areas, platform, shared; areas → platform, shared;
      // platform → shared; shared → shared. Areas never import each other.
      'boundaries/elements': [
        { type: 'app', pattern: 'src/app' },
        { type: 'platform', pattern: 'src/platform/*' },
        { type: 'shared', pattern: 'src/shared/*' },
        { type: 'test-support', pattern: 'src/test' },
        ...AREAS.map((area) => ({ type: 'area', pattern: `src/${area}` })),
      ],
      'boundaries/files': [{ pattern: '**/*.test.{ts,tsx}', category: 'test' }],
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.flatConfigs.recommended.rules,
      // Parameters prefixed with _ are intentionally unused (e.g. signature-only stubs).
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'boundaries/dependencies': [
        2,
        {
          default: 'disallow',
          policies: [
            {
              // Only tests may use test support.
              from: { file: { categories: 'test' } },
              allow: { to: { element: { type: 'test-support' } } },
            },
            {
              // Test support may assemble any part of the app for tests.
              from: { element: { type: 'test-support' } },
              allow: { to: { element: { types: ['app', 'area', 'platform', 'shared'] } } },
            },
            {
              from: { element: { type: 'app' } },
              allow: { to: { element: { types: ['area', 'platform', 'shared'] } } },
            },
            {
              from: { element: { type: 'area' } },
              allow: { to: { element: { types: ['platform', 'shared'] } } },
            },
            {
              from: { element: { type: 'platform' } },
              allow: { to: { element: { types: ['shared'] } } },
            },
            {
              from: { element: { type: 'shared' } },
              allow: { to: { element: { types: ['shared'] } } },
            },
          ],
        },
      ],
    },
  },
  {
    // The ESLint config is plain JavaScript importing untyped plugins.
    files: ['eslint.config.js'],
    extends: [tseslint.configs.disableTypeChecked],
  },
  {
    // Pipeline scripts, the smoke test, and tool configuration run in Node.js.
    files: ['*.config.{js,ts}', 'scripts/**/*.ts', 'smoke/**/*.ts'],
    languageOptions: { globals: { ...globals.node } },
  },
);
