import type { TenantId } from '../../shared/domain/tenantId';

export type SessionMode = 'none' | 'demo' | 'signedIn';

export type TenantScope =
  { readonly kind: 'all' } | { readonly kind: 'listed'; readonly tenants: readonly TenantId[] };

/** Implemented by Auth & Session; tells the API client what kind of session the tab has. */
export interface SessionCredentials {
  mode(): SessionMode;
  /** signedIn only. */
  accessToken(options?: { forceRefresh?: boolean }): Promise<string>;
  /** signedIn only. */
  tenantScope(): TenantScope;
  /** The API rejected the signed-in session after a refresh. */
  sessionRejected(): void;
  /** The API answered a demo read with 401. */
  demoRejected(): void;
}
