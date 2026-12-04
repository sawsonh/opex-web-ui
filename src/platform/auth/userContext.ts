import type { Pool, TenantScope } from '../../shared/domain/session';

export type Role = 'opex-editor' | 'opex-admin';

export interface UserContext {
  readonly pool: Pool;
  /** The access token's `sub`; stable across email changes. */
  readonly userId: string;
  /** Display only. */
  readonly email: string;
  readonly role: Role | null;
  readonly tenants: TenantScope;
}

export type TokenSource =
  | { readonly pool: Pool; readonly accessToken: string; readonly idToken: string }
  | { readonly pool: Pool; readonly accessToken: string; readonly label: string };

/** Reads tokens without verifying them; `null` when the access token is unreadable. */
export function userContextFrom(_source: TokenSource): UserContext | null {
  throw new Error('not implemented');
}
