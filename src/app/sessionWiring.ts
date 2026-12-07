import type { QueryClient } from '@tanstack/react-query';
import { createApiClient, type ApiClient } from '../platform/api/createApiClient';
import type { SessionGateway } from '../platform/auth/sessionGateway';
import { createTabSession } from '../platform/auth/tabSession';
import { routerTarget, type RouterTarget } from './routerNavigation';

const DRAFT_KEY_PREFIX = 'opex:draft:';

function clearDrafts(storage: Storage): void {
  const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
  for (const key of keys) if (key?.startsWith(DRAFT_KEY_PREFIX)) storage.removeItem(key);
}

export interface SessionWiringOptions {
  readonly gateway: SessionGateway;
  /** The tab's `sessionStorage`, holding both the session and form drafts. */
  readonly storage: Storage;
  readonly queryClient: QueryClient;
  readonly origin: string;
  /** The current route: path and query string. */
  readonly currentPath: () => string;
  /** Sends the router to a target. */
  readonly navigate: (target: RouterTarget) => void;
  /** Reads a demo visitor may send; see the API client. */
  readonly demoReadRoutes?: readonly string[];
}

/** Connects the tab session to the query cache, form drafts, router, and API client. */
// @spec AUTH-END-001, AUTH-END-002, AUTH-END-003, AUTH-END-004, AUTH-END-005
export function wireSession<Paths extends object = object>(options: SessionWiringOptions) {
  const { gateway, storage, queryClient, origin, currentPath, navigate, demoReadRoutes } = options;
  const session = createTabSession({
    gateway,
    storage,
    currentPath,
    navigate: (navigation) => {
      // The session changed or ended: what it loaded is not the next session's to see.
      queryClient.clear();
      navigate(routerTarget(navigation));
    },
    clearDrafts: () => {
      clearDrafts(storage);
    },
  });
  const api: ApiClient<Paths> = createApiClient<Paths>({
    origin,
    ...(demoReadRoutes === undefined ? {} : { demoReadRoutes }),
    credentials: {
      ...session.credentials,
      demoRejected: () => {
        api.invalidateDemoTenants();
        session.credentials.demoRejected();
      },
    },
  });
  return { session, api };
}
