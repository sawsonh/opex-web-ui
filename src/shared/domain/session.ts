import type { TenantId } from './tenantId';

/** The user pool a session belongs to: `main` for editors, `admin` for the administrator. */
export type Pool = 'main' | 'admin';

export type SessionMode = 'none' | 'demo' | 'signedIn';

export type TenantScope =
  { readonly kind: 'all' } | { readonly kind: 'listed'; readonly tenants: readonly TenantId[] };
