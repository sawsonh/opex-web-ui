import type { SessionMode, TenantScope } from '../../shared/domain/session';
import type { Viewer } from './capabilities';
import type { SessionGateway } from './sessionGateway';
import type { UserContext } from './userContext';

export interface Navigation {
  readonly to: string;
  readonly notice?: string;
  readonly returnTo?: string;
}

export interface TabSessionOptions {
  readonly gateway: SessionGateway;
  /** The tab's `sessionStorage`. */
  readonly storage: Storage;
  /** The current route: path and query string. */
  readonly currentPath: () => string;
  readonly navigate: (navigation: Navigation) => void;
  readonly clearDrafts: () => void;
}

export interface TabSession {
  /** Restores this tab's session or adopts another tab's; resolves once the state is settled. */
  start(): Promise<void>;
  /** Call when sign-in completes. */
  signedIn(user: UserContext): void;
  signOut(): Promise<void>;
  viewer(): Viewer;
  /** Satisfies the API client's `SessionCredentials` port. */
  readonly credentials: {
    mode(): SessionMode;
    accessToken(options?: { forceRefresh?: boolean }): Promise<string>;
    tenantScope(): TenantScope;
    sessionRejected(): void;
    demoRejected(): void;
  };
  close(): void;
}

export function createTabSession(_options: TabSessionOptions): TabSession {
  throw new Error('not implemented');
}
