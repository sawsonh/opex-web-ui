import { describe, expect, it } from 'vitest';
import { importsAnyOf, moduleImports } from '../../test/moduleImports';
import {
  parseProfileConfig,
  validateProfileEnv,
  type ProfileConfigResult,
  type ProfileEnv,
} from './profileConfig';

const QA_ENV = {
  VITE_PROFILE: 'QA',
  VITE_COGNITO_REGION: 'eu-west-1',
  VITE_MAIN_USER_POOL_ID: 'eu-west-1_MainPool1',
  VITE_MAIN_USER_POOL_CLIENT_ID: '1a2b3c4d5e6f7g8h9i0j1k2l3m',
  VITE_ADMIN_USER_POOL_ID: 'eu-west-1_AdminPool2',
  VITE_ADMIN_USER_POOL_CLIENT_ID: '9z8y7x6w5v4u3t2s1r0q9p8o7n',
} as const satisfies ProfileEnv;

const IDENTITIES = [
  {
    label: 'Editor — tenant acme',
    pool: 'main',
    token: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJlIn0.c2ln',
  },
  { label: 'Administrator', pool: 'admin', token: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJhIn0.c2ln' },
];

const LOCAL_ENV = {
  VITE_PROFILE: 'LOCAL',
  VITE_LOCAL_IDENTITIES: JSON.stringify(IDENTITIES),
} as const satisfies ProfileEnv;

const COGNITO_VARIABLES = [
  'VITE_COGNITO_REGION',
  'VITE_MAIN_USER_POOL_ID',
  'VITE_MAIN_USER_POOL_CLIENT_ID',
  'VITE_ADMIN_USER_POOL_ID',
  'VITE_ADMIN_USER_POOL_CLIENT_ID',
] as const;

function problemVariables(result: ProfileConfigResult): string[] {
  return result.ok ? [] : result.problems.map((problem) => problem.variable);
}

function expectProblemFor(env: ProfileEnv, variable: string): void {
  const result = parseProfileConfig(env);
  expect(result.ok).toBe(false);
  expect(problemVariables(result)).toContain(variable);
}

// @spec CFG-001
describe('VITE_PROFILE', () => {
  it.each(['QA', 'PROD'])('accepts %s with valid Cognito values', (profile) => {
    expect(parseProfileConfig({ ...QA_ENV, VITE_PROFILE: profile }).ok).toBe(true);
  });

  it('accepts LOCAL with valid development identities', () => {
    expect(parseProfileConfig(LOCAL_ENV).ok).toBe(true);
  });

  it.each([undefined, '', 'qa', 'DEV', ' QA'])('rejects %j', (profile) => {
    expectProblemFor({ ...QA_ENV, VITE_PROFILE: profile }, 'VITE_PROFILE');
  });
});

// @spec CFG-002
describe('required Cognito variables in QA and PROD', () => {
  it.each(COGNITO_VARIABLES.flatMap((variable) => ['QA', 'PROD'].map((p) => [p, variable])))(
    '%s requires %s',
    (profile, variable) => {
      expectProblemFor({ ...QA_ENV, VITE_PROFILE: profile, [variable]: undefined }, variable);
    },
  );
});

// @spec CFG-003
describe('Cognito value formats in QA and PROD', () => {
  it.each(['europe', 'EU-WEST-1', 'eu-west'])('rejects region %j', (region) => {
    expectProblemFor({ ...QA_ENV, VITE_COGNITO_REGION: region }, 'VITE_COGNITO_REGION');
  });

  it.each(['MainPool1', 'eu-west-1-MainPool1', 'eu-west-1_'])('rejects pool id %j', (poolId) => {
    expectProblemFor({ ...QA_ENV, VITE_MAIN_USER_POOL_ID: poolId }, 'VITE_MAIN_USER_POOL_ID');
  });

  it('rejects a pool id whose region prefix differs from the region', () => {
    expectProblemFor(
      { ...QA_ENV, VITE_ADMIN_USER_POOL_ID: 'us-east-1_AdminPool2' },
      'VITE_ADMIN_USER_POOL_ID',
    );
  });

  it.each(['', 'has-dash', 'has space'])('rejects app client id %j', (clientId) => {
    expectProblemFor(
      { ...QA_ENV, VITE_MAIN_USER_POOL_CLIENT_ID: clientId },
      'VITE_MAIN_USER_POOL_CLIENT_ID',
    );
  });

  it('rejects identical main and admin pool ids', () => {
    expectProblemFor(
      { ...QA_ENV, VITE_ADMIN_USER_POOL_ID: QA_ENV.VITE_MAIN_USER_POOL_ID },
      'VITE_ADMIN_USER_POOL_ID',
    );
  });
});

// @spec CFG-004
describe('development identities in deployed profiles', () => {
  it.each(['QA', 'PROD'])('rejects VITE_LOCAL_IDENTITIES in %s', (profile) => {
    expectProblemFor(
      { ...QA_ENV, VITE_PROFILE: profile, VITE_LOCAL_IDENTITIES: LOCAL_ENV.VITE_LOCAL_IDENTITIES },
      'VITE_LOCAL_IDENTITIES',
    );
  });
});

// @spec CFG-005
describe('Cognito variables in LOCAL', () => {
  it.each(COGNITO_VARIABLES)('rejects %s', (variable) => {
    expectProblemFor({ ...LOCAL_ENV, [variable]: QA_ENV[variable] }, variable);
  });
});

// @spec CFG-006
describe('VITE_LOCAL_IDENTITIES in LOCAL', () => {
  const withIdentities = (value: string | undefined): ProfileEnv => ({
    ...LOCAL_ENV,
    VITE_LOCAL_IDENTITIES: value,
  });
  const identity = IDENTITIES[0];

  it.each([
    ['missing', undefined],
    ['not JSON', 'not json'],
    ['not an array', JSON.stringify(identity)],
    ['empty', '[]'],
    ['duplicate labels', JSON.stringify([identity, { ...identity }])],
    ['unknown pool', JSON.stringify([{ ...identity, pool: 'other' }])],
    ['missing label', JSON.stringify([{ pool: 'main', token: identity?.token }])],
    ['token with two segments', JSON.stringify([{ ...identity, token: 'aaa.bbb' }])],
    ['token with a non-base64url character', JSON.stringify([{ ...identity, token: 'a.b.c!' }])],
    ['token with an empty segment', JSON.stringify([{ ...identity, token: 'aaa..ccc' }])],
  ])('rejects %s', (_case, value) => {
    expectProblemFor(withIdentities(value), 'VITE_LOCAL_IDENTITIES');
  });
});

// @spec CFG-007
describe('problem reporting', () => {
  it('reports every problem at once', () => {
    const result = parseProfileConfig({
      ...QA_ENV,
      VITE_COGNITO_REGION: 'europe',
      VITE_MAIN_USER_POOL_CLIENT_ID: undefined,
      VITE_LOCAL_IDENTITIES: '[]',
    });
    expect(problemVariables(result)).toEqual(
      expect.arrayContaining([
        'VITE_COGNITO_REGION',
        'VITE_MAIN_USER_POOL_CLIENT_ID',
        'VITE_LOCAL_IDENTITIES',
      ]),
    );
  });

  it('reports each invalid development identity, not only the first', () => {
    const result = parseProfileConfig({
      ...LOCAL_ENV,
      VITE_LOCAL_IDENTITIES: JSON.stringify([
        { label: 'a', pool: 'other', token: 'x.y.z' },
        { label: 'b', pool: 'main', token: 'not-a-jwt' },
      ]),
    });
    expect(problemVariables(result).filter((v) => v === 'VITE_LOCAL_IDENTITIES')).toHaveLength(2);
  });

  it('gives a reason for each problem without echoing any value', () => {
    const secretToken = 'c2VjcmV0.dG9rZW4.dmFsdWU';
    const result = parseProfileConfig({
      ...QA_ENV,
      VITE_MAIN_USER_POOL_ID: 'us-east-1_LeakCheck',
      VITE_LOCAL_IDENTITIES: JSON.stringify([{ label: 'x', pool: 'main', token: secretToken }]),
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    for (const problem of result.problems) {
      expect(problem.reason.length).toBeGreaterThan(0);
      const text = `${problem.variable} ${problem.reason}`;
      expect(text).not.toContain('us-east-1_LeakCheck');
      expect(text).not.toContain(secretToken);
    }
  });
});

// @spec CFG-008
describe('dependencies', () => {
  it('imports nothing from Vite, React, or the browser', () => {
    const path = 'src/platform/config/profileConfig.ts';
    expect(importsAnyOf(moduleImports(path), ['vite', 'react', 'react-dom'])).toBe(false);
  });
});

// @spec CFG-012
describe('ProfileConfig shape', () => {
  it('describes QA and PROD sign-in as cognito with both pools', () => {
    const result = parseProfileConfig(QA_ENV);
    expect(result).toEqual({
      ok: true,
      config: {
        profile: 'QA',
        auth: {
          kind: 'cognito',
          region: 'eu-west-1',
          mainPool: { userPoolId: 'eu-west-1_MainPool1', clientId: '1a2b3c4d5e6f7g8h9i0j1k2l3m' },
          adminPool: { userPoolId: 'eu-west-1_AdminPool2', clientId: '9z8y7x6w5v4u3t2s1r0q9p8o7n' },
        },
      },
    });
  });

  it('describes LOCAL sign-in as local with the development identities', () => {
    expect(parseProfileConfig(LOCAL_ENV)).toEqual({
      ok: true,
      config: { profile: 'LOCAL', auth: { kind: 'local', identities: IDENTITIES } },
    });
  });

  it('returns a deeply frozen configuration', () => {
    const result = parseProfileConfig(QA_ENV);
    if (!result.ok) throw new Error('expected a valid configuration');
    expect(Object.isFrozen(result.config)).toBe(true);
    expect(Object.isFrozen(result.config.auth)).toBe(true);
    if (result.config.auth.kind !== 'cognito') throw new Error('expected cognito');
    expect(Object.isFrozen(result.config.auth.mainPool)).toBe(true);
  });
});

// @spec CFG-009
describe('validateProfileEnv', () => {
  it('accepts a valid build environment', () => {
    expect(() => {
      validateProfileEnv(QA_ENV);
    }).not.toThrow();
  });

  it('fails with every problem listed, naming variables but no values', () => {
    const env = { ...QA_ENV, VITE_COGNITO_REGION: 'nowhere', VITE_MAIN_USER_POOL_CLIENT_ID: '' };
    expect(() => {
      validateProfileEnv(env);
    }).toThrow(/VITE_COGNITO_REGION/);
    expect(() => {
      validateProfileEnv(env);
    }).toThrow(/VITE_MAIN_USER_POOL_CLIENT_ID/);
    expect(() => {
      validateProfileEnv(env);
    }).not.toThrow(/nowhere/);
  });
});
