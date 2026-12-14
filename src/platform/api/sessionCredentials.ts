import type { SessionMode, TenantScope } from '../../shared/domain/session';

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
