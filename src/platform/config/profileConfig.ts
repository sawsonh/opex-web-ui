import type { Pool } from '../../shared/domain/session';

export type Profile = 'LOCAL' | 'QA' | 'PROD';

export interface LocalIdentity {
  readonly label: string;
  readonly pool: Pool;
  readonly token: string;
}

export interface PoolConfig {
  readonly userPoolId: string;
  readonly clientId: string;
}

export type AuthConfig =
  | { readonly kind: 'local'; readonly identities: readonly LocalIdentity[] }
  | {
      readonly kind: 'cognito';
      readonly region: string;
      readonly mainPool: PoolConfig;
      readonly adminPool: PoolConfig;
    };

export interface ProfileConfig {
  readonly profile: Profile;
  readonly auth: AuthConfig;
}

export interface ConfigProblem {
  readonly variable: string;
  readonly reason: string;
}

export type ProfileConfigResult =
  | { readonly ok: true; readonly config: ProfileConfig }
  | { readonly ok: false; readonly problems: readonly ConfigProblem[] };

export type ProfileEnv = Readonly<Record<string, string | undefined>>;

const PROFILES: readonly Profile[] = ['LOCAL', 'QA', 'PROD'];

const COGNITO_VARIABLES = [
  'VITE_COGNITO_REGION',
  'VITE_MAIN_USER_POOL_ID',
  'VITE_MAIN_USER_POOL_CLIENT_ID',
  'VITE_ADMIN_USER_POOL_ID',
  'VITE_ADMIN_USER_POOL_CLIENT_ID',
] as const;

const REGION = /^[a-z]{2}(?:-gov)?-[a-z]+-\d$/;
const USER_POOL_ID = /^([a-z]{2}(?:-gov)?-[a-z]+-\d)_[A-Za-z0-9]+$/;
const APP_CLIENT_ID = /^[A-Za-z0-9]+$/;
const JWT = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

function isSet(value: string | undefined): value is string {
  return value !== undefined && value !== '';
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

/** Collects problems; reasons never include a variable's value. */
class Problems {
  readonly list: ConfigProblem[] = [];
  add(variable: string, reason: string): void {
    this.list.push({ variable, reason });
  }
}

function parseCognito(env: ProfileEnv, problems: Problems): AuthConfig | undefined {
  for (const variable of COGNITO_VARIABLES) {
    if (!isSet(env[variable])) problems.add(variable, 'is required for QA and PROD');
  }
  if (isSet(env.VITE_LOCAL_IDENTITIES)) {
    problems.add('VITE_LOCAL_IDENTITIES', 'must not be set for QA or PROD');
  }

  const region = env.VITE_COGNITO_REGION;
  const regionValid = isSet(region) && REGION.test(region);
  if (isSet(region) && !regionValid) {
    problems.add('VITE_COGNITO_REGION', 'is not an AWS region (e.g. eu-west-1)');
  }

  const checkPool = (variable: string, poolId: string | undefined): void => {
    if (!isSet(poolId)) return;
    const match = USER_POOL_ID.exec(poolId);
    if (!match) problems.add(variable, 'is not a Cognito user pool id ({region}_{id})');
    else if (regionValid && match[1] !== region) {
      problems.add(variable, 'has a region prefix that differs from VITE_COGNITO_REGION');
    }
  };
  checkPool('VITE_MAIN_USER_POOL_ID', env.VITE_MAIN_USER_POOL_ID);
  checkPool('VITE_ADMIN_USER_POOL_ID', env.VITE_ADMIN_USER_POOL_ID);
  if (
    isSet(env.VITE_MAIN_USER_POOL_ID) &&
    env.VITE_MAIN_USER_POOL_ID === env.VITE_ADMIN_USER_POOL_ID
  ) {
    problems.add('VITE_ADMIN_USER_POOL_ID', 'must differ from VITE_MAIN_USER_POOL_ID');
  }

  for (const variable of ['VITE_MAIN_USER_POOL_CLIENT_ID', 'VITE_ADMIN_USER_POOL_CLIENT_ID']) {
    const clientId = env[variable];
    if (isSet(clientId) && !APP_CLIENT_ID.test(clientId)) {
      problems.add(variable, 'is not an alphanumeric app client id');
    }
  }

  if (problems.list.length > 0 || !isSet(region)) return undefined;
  return {
    kind: 'cognito',
    region,
    mainPool: {
      userPoolId: env.VITE_MAIN_USER_POOL_ID ?? '',
      clientId: env.VITE_MAIN_USER_POOL_CLIENT_ID ?? '',
    },
    adminPool: {
      userPoolId: env.VITE_ADMIN_USER_POOL_ID ?? '',
      clientId: env.VITE_ADMIN_USER_POOL_CLIENT_ID ?? '',
    },
  };
}

function parseIdentity(entry: unknown): LocalIdentity | string {
  if (typeof entry !== 'object' || entry === null) return 'is not an object';
  const { label, pool, token } = entry as Record<string, unknown>;
  if (typeof label !== 'string' || label === '') return 'has no label';
  if (pool !== 'main' && pool !== 'admin') return 'has a pool that is not main or admin';
  if (typeof token !== 'string' || !JWT.test(token)) {
    return 'has a token that is not a well-formed JWT';
  }
  return { label, pool, token };
}

function parseLocal(env: ProfileEnv, problems: Problems): AuthConfig | undefined {
  for (const variable of COGNITO_VARIABLES) {
    if (isSet(env[variable])) problems.add(variable, 'must not be set for LOCAL');
  }

  const variable = 'VITE_LOCAL_IDENTITIES';
  const raw = env[variable];
  if (!isSet(raw)) {
    problems.add(variable, 'is required for LOCAL');
    return undefined;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    problems.add(variable, 'is not valid JSON');
    return undefined;
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    problems.add(variable, 'must be a non-empty JSON array');
    return undefined;
  }

  const identities: LocalIdentity[] = [];
  (parsed as unknown[]).forEach((entry, index) => {
    const identity = parseIdentity(entry);
    if (typeof identity === 'string')
      problems.add(variable, `entry ${String(index + 1)} ${identity}`);
    else identities.push(identity);
  });
  if (new Set(identities.map((identity) => identity.label)).size !== identities.length) {
    problems.add(variable, 'has duplicate labels');
  }
  return problems.list.length > 0 ? undefined : { kind: 'local', identities };
}

/**
 * Parses and validates build-time profile variables. Pure: no Vite, React, or browser
 * dependency, so the Vite config and the app's startup share it.
 */
// @spec CFG-001, CFG-002, CFG-003, CFG-004, CFG-005, CFG-006, CFG-007, CFG-008, CFG-012
export function parseProfileConfig(env: ProfileEnv): ProfileConfigResult {
  const problems = new Problems();
  const profile = PROFILES.find((candidate) => candidate === env.VITE_PROFILE);
  if (profile === undefined) {
    problems.add('VITE_PROFILE', 'must be exactly LOCAL, QA, or PROD');
    return { ok: false, problems: problems.list };
  }

  const auth = profile === 'LOCAL' ? parseLocal(env, problems) : parseCognito(env, problems);
  if (auth === undefined) return { ok: false, problems: problems.list };
  return { ok: true, config: deepFreeze({ profile, auth }) };
}

/** For the build: the configuration, or an error listing every problem with it. */
// @spec CFG-009
export function validateProfileEnv(env: ProfileEnv): ProfileConfig {
  const result = parseProfileConfig(env);
  if (result.ok) return result.config;
  const lines = result.problems.map((problem) => `  ${problem.variable} ${problem.reason}`);
  throw new Error(`Invalid profile configuration:\n${lines.join('\n')}`);
}
