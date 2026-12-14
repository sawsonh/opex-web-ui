// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { parseProfileConfig } from '../src/platform/config/profileConfig';

const ROOT = join(import.meta.dirname, '..');
const WORKFLOWS = join(ROOT, '.github', 'workflows');

interface Step {
  readonly id?: string;
  readonly name?: string;
  readonly uses?: string;
  readonly run?: string;
  readonly if?: string;
  readonly with?: Readonly<Record<string, unknown>>;
  readonly env?: Readonly<Record<string, string>>;
}

interface Job {
  readonly uses?: string;
  readonly with?: Readonly<Record<string, unknown>>;
  readonly needs?: string | readonly string[];
  readonly if?: string;
  readonly environment?: string;
  readonly permissions?: Readonly<Record<string, string>>;
  readonly concurrency?: { readonly group: string; readonly 'cancel-in-progress': boolean };
  readonly 'runs-on'?: string;
  readonly 'timeout-minutes'?: number;
  readonly steps?: readonly Step[];
}

interface Workflow {
  readonly on: Readonly<Record<string, unknown>>;
  readonly permissions?: Readonly<Record<string, string>>;
  readonly jobs: Readonly<Record<string, Job>>;
}

const FILES = ['pull-request.yml', 'main.yml', 'build-and-test.yml', 'deploy.yml'] as const;
type File = (typeof FILES)[number];

function workflow(file: File): Workflow {
  const path = join(WORKFLOWS, file);
  if (!existsSync(path)) throw new Error(`${file} does not exist`);
  return parse(readFileSync(path, 'utf8')) as Workflow;
}

function job(file: File, name: string): Job {
  const found = workflow(file).jobs[name];
  if (found === undefined) throw new Error(`${file} has no job ${name}`);
  return found;
}

const stepsOf = (file: File, name: string) => job(file, name).steps ?? [];
const needsOf = (j: Job) => (j.needs === undefined ? [] : [j.needs].flat());

/** The index of the first step whose `run` contains `command`; fails the test if there is none. */
function stepIndex(steps: readonly Step[], command: string): number {
  const index = steps.findIndex((step) => step.run?.includes(command) === true);
  expect(index, `a step running ${command}`).toBeGreaterThanOrEqual(0);
  return index;
}

function stepRunning(steps: readonly Step[], command: string): Step {
  const step = steps[stepIndex(steps, command)];
  if (step === undefined) throw new Error(`no step runs ${command}`);
  return step;
}

function stepUsing(steps: readonly Step[], action: string): Step {
  const step = steps.find((candidate) => candidate.uses?.startsWith(`${action}@`) === true);
  if (step === undefined) throw new Error(`no step uses ${action}`);
  return step;
}

const FORK_CONDITION = 'github.event.pull_request.head.repo.full_name == github.repository';

describe('the pull-request and main workflows', () => {
  // @spec PIPE-WF-001
  it('runs Build and Test, then deploys to qa, on pull requests to main', () => {
    expect(workflow('pull-request.yml').on).toEqual({
      pull_request: { branches: ['main'], types: ['opened', 'synchronize', 'reopened'] },
    });
    expect(Object.keys(workflow('pull-request.yml').jobs)).toEqual(['build-and-test', 'deploy']);
    expect(job('pull-request.yml', 'build-and-test').uses).toBe(
      './.github/workflows/build-and-test.yml',
    );
    const deploy = job('pull-request.yml', 'deploy');
    expect(deploy.uses).toBe('./.github/workflows/deploy.yml');
    expect(deploy.with).toEqual({ environment: 'qa' });
    expect(needsOf(deploy)).toEqual(['build-and-test']);
  });

  // @spec PIPE-WF-001
  it('runs Build and Test, then deploys to prod, on pushes to main', () => {
    expect(workflow('main.yml').on).toEqual({ push: { branches: ['main'] } });
    expect(Object.keys(workflow('main.yml').jobs)).toEqual(['build-and-test', 'deploy']);
    expect(job('main.yml', 'build-and-test').uses).toBe('./.github/workflows/build-and-test.yml');
    const deploy = job('main.yml', 'deploy');
    expect(deploy.uses).toBe('./.github/workflows/deploy.yml');
    expect(deploy.with).toEqual({ environment: 'prod' });
    expect(needsOf(deploy)).toEqual(['build-and-test']);
  });

  // @spec PIPE-WF-002
  it("cancels a pull request's superseded Build and Test, but never a running deploy", () => {
    expect(job('pull-request.yml', 'build-and-test').concurrency).toEqual({
      group: 'build-and-test-${{ github.event.pull_request.number }}',
      'cancel-in-progress': true,
    });
    expect(job('pull-request.yml', 'deploy').concurrency).toEqual({
      group: 'deploy-qa',
      'cancel-in-progress': false,
    });
    expect(job('main.yml', 'deploy').concurrency).toEqual({
      group: 'deploy-prod',
      'cancel-in-progress': false,
    });
    expect(job('main.yml', 'build-and-test').concurrency).toBeUndefined();
  });

  // @spec PIPE-DEPLOY-001
  it("deploys only a pull request from this repository, never a fork's", () => {
    expect(job('pull-request.yml', 'deploy').if).toBe(FORK_CONDITION);
    expect(job('main.yml', 'deploy').if).toBeUndefined();
  });
});

describe('every pipeline workflow', () => {
  // @spec PIPE-WF-004
  it('reads contents by default and grants an OIDC token only to deploy jobs', () => {
    for (const file of FILES) {
      expect(workflow(file).permissions, file).toEqual({ contents: 'read' });
    }
    for (const file of ['pull-request.yml', 'main.yml'] as const) {
      expect(job(file, 'build-and-test').permissions, file).toBeUndefined();
      expect(job(file, 'deploy').permissions, file).toEqual({
        contents: 'read',
        'id-token': 'write',
      });
    }
    expect(job('build-and-test.yml', 'build-and-test').permissions).toBeUndefined();
    expect(job('deploy.yml', 'deploy').permissions).toEqual({
      contents: 'read',
      'id-token': 'write',
    });
    expect(job('deploy.yml', 'smoke-test').permissions).toEqual({ contents: 'read' });
  });

  // @spec PIPE-WF-005
  it('pins actions to commit SHAs and sets up every job the same way', () => {
    for (const file of FILES) {
      for (const [name, j] of Object.entries(workflow(file).jobs)) {
        if (j.uses !== undefined) continue;
        expect(j['timeout-minutes'], `${file} ${name} timeout`).toBeGreaterThan(0);
        const steps = j.steps ?? [];
        for (const step of steps) {
          if (step.uses === undefined) continue;
          expect(step.uses, `${file} ${name}`).toMatch(/^[\w-]+\/[\w-]+@[0-9a-f]{40}$/);
        }
        expect(stepUsing(steps, 'actions/checkout').with).toEqual({
          'persist-credentials': false,
        });
        expect(stepUsing(steps, 'actions/setup-node').with).toEqual({
          'node-version-file': '.nvmrc',
          cache: 'npm',
        });
        expect(stepIndex(steps, 'npm ci')).toBeGreaterThan(
          steps.findIndex((step) => step.uses?.startsWith('actions/setup-node@') === true),
        );
      }
    }
  });

  it('keeps expressions out of shell scripts', () => {
    for (const file of FILES) {
      for (const [name, j] of Object.entries(workflow(file).jobs)) {
        for (const step of j.steps ?? []) {
          expect(step.run ?? '', `${file} ${name} ${step.name ?? ''}`).not.toContain('${{');
        }
      }
    }
  });

  it('pins every action with its version in a trailing comment', () => {
    for (const file of FILES) {
      const lines = readFileSync(join(WORKFLOWS, file), 'utf8').split('\n');
      for (const line of lines.filter((text) => /^\s*-?\s*uses: [\w-]+\/[\w-]+@/.test(text))) {
        expect(line, file).toMatch(/@[0-9a-f]{40} # v\d+(\.\d+)*$/);
      }
    }
  });
});

describe('the Build and Test workflow', () => {
  const steps = () => stepsOf('build-and-test.yml', 'build-and-test');

  // @spec PIPE-BUILD-001, PIPE-WF-003
  it('checks, builds, guards the bundle, and then tests, in that order', () => {
    expect(workflow('build-and-test.yml').on).toEqual({ workflow_call: null });
    expect(Object.keys(workflow('build-and-test.yml').jobs)).toEqual(['build-and-test']);
    const order = [
      'npm ci',
      'npm run typecheck',
      'npm run lint',
      'npm run format:check',
      'npm run build',
      'node scripts/checkBundle.ts dist',
      'npm run test:coverage',
    ].map((command) => stepIndex(steps(), command));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    for (const step of steps()) expect(step.if ?? '', step.name).not.toMatch(/always\(\)/);
  });

  // @spec PIPE-BUILD-001
  it('builds with placeholder QA values that pass Profile Config', () => {
    const env = stepRunning(steps(), 'npm run build').env ?? {};
    expect(env['VITE_PROFILE']).toBe('QA');
    expect(parseProfileConfig(env).ok).toBe(true);
    expect(Object.values(env).join(' ')).not.toContain('${{');
  });

  // @spec PIPE-TEST-001
  it('runs the tests with V8 coverage held to 90% on every measure', () => {
    expect(stepRunning(steps(), 'npm run test:coverage').run).toBe('npm run test:coverage');
    const scripts = (
      JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
        scripts: Record<string, string>;
      }
    ).scripts;
    expect(scripts['test:coverage']).toBe('vitest run --coverage');
    const config = readFileSync(join(ROOT, 'vitest.config.ts'), 'utf8');
    expect(config).toContain("provider: 'v8'");
    expect(config).toContain(
      'thresholds: { lines: 90, branches: 90, functions: 90, statements: 90 }',
    );
  });

  // @spec PIPE-TEST-002
  it('publishes coverage whenever the tests ran', () => {
    const tests = stepRunning(steps(), 'npm run test:coverage');
    expect(tests.id).toBe('tests');
    const upload = stepUsing(steps(), 'actions/upload-artifact');
    expect(upload.with).toMatchObject({ name: 'coverage', path: 'coverage/' });
    const summary = stepRunning(steps(), 'node scripts/coverageSummary.ts');
    expect(summary.run).toContain('>> "$GITHUB_STEP_SUMMARY"');
    for (const step of [upload, summary]) {
      expect(step.if).toBe("${{ !cancelled() && steps.tests.outcome != 'skipped' }}");
    }
  });
});

describe('the Deploy workflow', () => {
  const steps = () => stepsOf('deploy.yml', 'deploy');

  // @spec PIPE-WF-003, PIPE-SMOKE-007
  it('takes an environment and smoke-tests only after deploying', () => {
    expect(workflow('deploy.yml').on).toEqual({
      workflow_call: {
        inputs: {
          environment: {
            description: 'The GitHub Environment to deploy to',
            type: 'string',
            required: true,
          },
        },
      },
    });
    expect(Object.keys(workflow('deploy.yml').jobs)).toEqual(['deploy', 'smoke-test']);
    for (const name of ['deploy', 'smoke-test']) {
      expect(job('deploy.yml', name).environment).toBe('${{ inputs.environment }}');
    }
    expect(needsOf(job('deploy.yml', 'smoke-test'))).toEqual(['deploy']);
  });

  // @spec PIPE-BUILD-003, PIPE-BUILD-002
  it("builds with the environment's profile and Cognito values, then guards the bundle", () => {
    const build = stepRunning(steps(), 'npm run build');
    expect(build.env).toEqual({
      ENVIRONMENT: '${{ inputs.environment }}',
      VITE_COGNITO_REGION: '${{ vars.COGNITO_REGION }}',
      VITE_MAIN_USER_POOL_ID: '${{ vars.MAIN_USER_POOL_ID }}',
      VITE_MAIN_USER_POOL_CLIENT_ID: '${{ vars.MAIN_USER_POOL_CLIENT_ID }}',
      VITE_ADMIN_USER_POOL_ID: '${{ vars.ADMIN_USER_POOL_ID }}',
      VITE_ADMIN_USER_POOL_CLIENT_ID: '${{ vars.ADMIN_USER_POOL_CLIENT_ID }}',
    });
    expect(build.run).toContain('VITE_PROFILE="${ENVIRONMENT^^}" npm run build');
    expect(stepIndex(steps(), 'node scripts/checkBundle.ts dist')).toBeGreaterThan(
      stepIndex(steps(), 'npm run build'),
    );
  });

  // @spec PIPE-DEPLOY-002
  it('assumes the deploy role through OIDC after the bundle is built and guarded', () => {
    const deploy = steps();
    const credentials = stepUsing(deploy, 'aws-actions/configure-aws-credentials');
    expect(credentials.with).toEqual({
      'role-to-assume': '${{ vars.AWS_ROLE_ARN }}',
      'aws-region': '${{ vars.AWS_REGION }}',
    });
    expect(deploy.indexOf(credentials)).toBeGreaterThan(
      stepIndex(deploy, 'node scripts/checkBundle.ts dist'),
    );
    expect(deploy.indexOf(credentials)).toBeLessThan(stepIndex(deploy, 'scripts/publish.sh'));
  });

  // @spec PIPE-DEPLOY-003, PIPE-DEPLOY-004, PIPE-DEPLOY-005
  it('publishes the bundle it built to the environment bucket', () => {
    const publish = stepRunning(steps(), 'scripts/publish.sh');
    expect(publish.run).toContain('scripts/publish.sh "$S3_BUCKET" dist "$GITHUB_SHA"');
    expect(publish.env).toEqual({ S3_BUCKET: '${{ vars.S3_BUCKET }}' });
  });

  // @spec PIPE-DEPLOY-006
  it('invalidates index.html and / after publishing, and waits for it', () => {
    const deploy = steps();
    const invalidate = stepRunning(deploy, 'aws cloudfront create-invalidation');
    expect(invalidate.env).toEqual({
      DISTRIBUTION_ID: '${{ vars.CLOUDFRONT_DISTRIBUTION_ID }}',
    });
    expect(invalidate.run).toContain('--paths /index.html /');
    expect(invalidate.run).toContain('aws cloudfront wait invalidation-completed');
    expect(deploy.indexOf(invalidate)).toBeGreaterThan(stepIndex(deploy, 'scripts/publish.sh'));
  });

  // @spec PIPE-SMOKE-001, PIPE-SMOKE-004
  it('smoke-tests the deployed app and keeps the trace on failure', () => {
    const smoke = stepsOf('deploy.yml', 'smoke-test');
    expect(stepIndex(smoke, 'npx playwright install --with-deps chromium')).toBeLessThan(
      stepIndex(smoke, 'npm run smoke'),
    );
    expect(stepRunning(smoke, 'npm run smoke').env).toEqual({ APP_URL: '${{ vars.APP_URL }}' });
    const trace = stepUsing(smoke, 'actions/upload-artifact');
    expect(trace.if).toBe('${{ failure() }}');
    expect(trace.with).toMatchObject({ name: 'smoke-trace' });
  });
});
