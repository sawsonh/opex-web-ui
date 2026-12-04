import type { Pool } from '../../shared/domain/session';
import type { SessionGateway } from './sessionGateway';
import type { UserContext } from './userContext';

export interface DevelopmentIdentity {
  readonly label: string;
  readonly pool: Pool;
  readonly token: string;
}

export interface LocalGateway extends SessionGateway {
  signInAs(label: string): Promise<UserContext>;
}

export function createLocalGateway(_options: {
  readonly identities: readonly DevelopmentIdentity[];
  readonly storage: Storage;
}): LocalGateway {
  throw new Error('not implemented');
}
