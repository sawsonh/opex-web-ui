import type { Pool } from '../../shared/domain/session';
import { POOL_KEY, SESSION_KEY_PREFIX, type SessionGateway } from './sessionGateway';
import { userContextFrom, type UserContext } from './userContext';

export interface DevelopmentIdentity {
  readonly label: string;
  readonly pool: Pool;
  readonly token: string;
}

export interface LocalGateway extends SessionGateway {
  signInAs(label: string): Promise<UserContext>;
}

const LABEL_KEY = `${SESSION_KEY_PREFIX}label`;
const TOKEN_KEY = `${SESSION_KEY_PREFIX}token`;

/** Sign-in for the LOCAL profile: a development token stands in for Cognito. */
// @spec AUTH-LOCAL-001, AUTH-LOCAL-003
export function createLocalGateway(options: {
  readonly identities: readonly DevelopmentIdentity[];
  readonly storage: Storage;
}): LocalGateway {
  const { identities, storage } = options;

  function signInAs(label: string): UserContext {
    const identity = identities.find((candidate) => candidate.label === label);
    const user =
      identity && userContextFrom({ pool: identity.pool, accessToken: identity.token, label });
    if (!identity || !user) throw new Error(`Cannot sign in as development identity "${label}".`);
    storage.setItem(LABEL_KEY, label);
    storage.setItem(POOL_KEY, identity.pool);
    storage.setItem(TOKEN_KEY, identity.token);
    return user;
  }

  function restore(): UserContext | null {
    const label = storage.getItem(LABEL_KEY);
    const pool = storage.getItem(POOL_KEY);
    const accessToken = storage.getItem(TOKEN_KEY);
    if (label === null || accessToken === null || (pool !== 'main' && pool !== 'admin')) {
      return null;
    }
    return userContextFrom({ pool, accessToken, label });
  }

  function accessToken(): string {
    const token = storage.getItem(TOKEN_KEY);
    if (token === null) throw new Error('There is no development session.');
    return token;
  }

  return {
    // `async` turns a thrown error into a rejection, as the port's callers expect.
    signInAs: async (label) => Promise.resolve(signInAs(label)),
    restore: async () => Promise.resolve(restore()),
    accessToken: async () => Promise.resolve(accessToken()),
    signOut: () => Promise.resolve(),
    sessionEndedMessage:
      'This development token is no longer accepted: it expired, or the local stack restarted with new keys. Sign in again; if that fails, restart the local stack with `local/start.sh up`.',
  };
}
