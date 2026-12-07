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

export function loadGateway(_auth: AuthConfig, _storage: Storage): Promise<LoadedGateway> {
  return Promise.reject(new Error('Not implemented'));
}
