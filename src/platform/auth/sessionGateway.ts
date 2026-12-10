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

/** Which pool the stored session belongs to. */
export const POOL_KEY = `${SESSION_KEY_PREFIX}pool`;

export function sessionEntries(storage: Storage): Record<string, string> {
  const entries: Record<string, string> = {};
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key?.startsWith(SESSION_KEY_PREFIX)) entries[key] = storage.getItem(key) ?? '';
  }
  return entries;
}

export function clearSessionEntries(storage: Storage): void {
  for (const key of Object.keys(sessionEntries(storage))) storage.removeItem(key);
}
