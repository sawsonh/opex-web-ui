export type Profile = 'LOCAL' | 'QA' | 'PROD';
export type Pool = 'main' | 'admin';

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

export function parseProfileConfig(_env: ProfileEnv): ProfileConfigResult {
  throw new Error('Not implemented');
}
