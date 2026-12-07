import type { AuthGateway } from '../platform/auth/cognitoGateway';
import type { LocalGateway } from '../platform/auth/localGateway';
import type { AuthConfig, LocalIdentity } from '../platform/config/profileConfig';

export type LoadedGateway =
  | {
      readonly kind: 'local';
      readonly gateway: LocalGateway;
      readonly identities: readonly LocalIdentity[];
    }
  | { readonly kind: 'cognito'; readonly gateway: AuthGateway };

/** The sign-in adapter for `auth.kind`; each is loaded only when it is the one configured. */
// @spec CFG-013
export async function loadGateway(auth: AuthConfig, storage: Storage): Promise<LoadedGateway> {
  if (auth.kind === 'local') {
    const { createLocalGateway } = await import('../platform/auth/localGateway');
    return {
      kind: 'local',
      gateway: createLocalGateway({ identities: auth.identities, storage }),
      identities: auth.identities,
    };
  }
  const { createCognitoGateway } = await import('../platform/auth/cognitoGateway');
  return {
    kind: 'cognito',
    gateway: createCognitoGateway({
      mainPool: auth.mainPool,
      adminPool: auth.adminPool,
      storage,
    }),
  };
}
