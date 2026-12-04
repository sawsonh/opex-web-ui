import type { UserContext } from './userContext';

/** Keeps an existing session going; implemented by the Cognito and LOCAL adapters. */
export interface SessionGateway {
  accessToken(options?: { forceRefresh?: boolean }): Promise<string>;
  signOut(): Promise<void>;
  /** The session held in the tab's storage, if any. */
  restore(): Promise<UserContext | null>;
  /** Shown on the sign-in page when the API rejects the session. */
  readonly sessionEndedMessage: string;
}

/** Every session entry in `sessionStorage` has a key beginning with this. */
export const SESSION_KEY_PREFIX = 'opex:session:';
