import type { Pool } from '../../shared/domain/session';
import type { SessionGateway } from './sessionGateway';
import type { UserContext } from './userContext';

export type SignInStep =
  | { readonly step: 'done'; readonly user: UserContext }
  | { readonly step: 'newPasswordRequired' }
  | { readonly step: 'totpSetupRequired'; readonly secret: string; readonly otpauthUri: string }
  | { readonly step: 'totpRequired' };

/** Sign-in with passwords and challenges. Every method rejects with an `AuthError`. */
export interface AuthGateway extends SessionGateway {
  signIn(pool: Pool, email: string, password: string): Promise<SignInStep>;
  completeNewPassword(newPassword: string): Promise<SignInStep>;
  completeTotpSetup(code: string): Promise<SignInStep>;
  completeTotp(code: string): Promise<SignInStep>;
  changePassword(oldPassword: string, newPassword: string): Promise<void>;
  requestPasswordReset(pool: Pool, email: string): Promise<void>;
  confirmPasswordReset(pool: Pool, email: string, code: string, newPassword: string): Promise<void>;
}

export interface CognitoPool {
  readonly userPoolId: string;
  readonly clientId: string;
}

export function createCognitoGateway(_options: {
  readonly mainPool: CognitoPool;
  readonly adminPool: CognitoPool;
  readonly storage: Storage;
}): AuthGateway {
  throw new Error('not implemented');
}
