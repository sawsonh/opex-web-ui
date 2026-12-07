import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { createApiClient } from '../platform/api/createApiClient';
import { mutationDefaults, queryRetryDelay, shouldRetryQuery } from '../platform/api/queryDefaults';
import { createTabSession } from '../platform/auth/tabSession';
import {
  parseProfileConfig,
  type ProfileConfig,
  type ProfileEnv,
} from '../platform/config/profileConfig';
import { localCalendarDate } from '../shared/domain/dateRange';
import { lastUsedTenant } from './activeTenant';
import { AREAS, PAGES } from './areas';
import { loadGateway } from './loadGateway';
import { Misconfigured } from './pages/Misconfigured';
import { routerTarget } from './routerNavigation';
import { shellRoutes } from './shell';
import { tenantDirectoryPendingContract } from './tenantDirectory';

export interface Started {
  /** Unmounts the app and closes the session channel. */
  stop(): void;
}

const DRAFT_KEY_PREFIX = 'opex:draft:';

function clearDrafts(storage: Storage): void {
  const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
  for (const key of keys) if (key?.startsWith(DRAFT_KEY_PREFIX)) storage.removeItem(key);
}

function StartupLoading() {
  return <p role="status">Loading OpEx…</p>;
}

async function start(config: ProfileConfig, render: (app: ReactNode) => void) {
  const storage = window.sessionStorage;
  const { gateway } = await loadGateway(config.auth, storage);
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: shouldRetryQuery, retryDelay: queryRetryDelay },
      mutations: mutationDefaults,
    },
  });

  const routerRef: { current?: ReturnType<typeof createBrowserRouter> } = {};
  const session = createTabSession({
    gateway,
    storage,
    currentPath: () => `${window.location.pathname}${window.location.search}`,
    navigate: (navigation) => {
      // The session changed or ended: what it loaded is not the next session's to see.
      queryClient.clear();
      const { to, state } = routerTarget(navigation);
      void routerRef.current?.navigate(to, { state });
    },
    clearDrafts: () => {
      clearDrafts(storage);
    },
  });
  const api = createApiClient({
    origin: window.location.origin,
    credentials: {
      ...session.credentials,
      demoRejected: () => {
        api.invalidateDemoTenants();
        session.credentials.demoRejected();
      },
    },
  });

  // Nothing but the loading state shows until the session has settled.
  // @spec AUTH-TAB-005
  await session.start();
  const router = createBrowserRouter(
    shellRoutes({
      config,
      session,
      areas: AREAS,
      pages: PAGES,
      demoTenants: () => api.demoTenants(),
      tenants: tenantDirectoryPendingContract,
      lastUsedTenant: lastUsedTenant(() => window.localStorage),
      today: () => localCalendarDate(new Date()),
      reload: () => {
        window.location.reload();
      },
    }),
  );
  routerRef.current = router;
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return session;
}

/**
 * The composition root: parses the configuration once, then creates the sign-in adapter,
 * waits for the session to settle, creates the API and query clients, and renders the router.
 */
// @spec SHELL-COMP-001, CFG-010, CFG-011
export async function bootstrap(env: ProfileEnv, container: HTMLElement): Promise<Started> {
  const root = createRoot(container);
  const parsed = parseProfileConfig(env);
  if (!parsed.ok) {
    flushSync(() => {
      root.render(<Misconfigured />);
    });
    return {
      stop: () => {
        root.unmount();
      },
    };
  }
  flushSync(() => {
    root.render(<StartupLoading />);
  });
  let stopped = false;
  const session = start(parsed.config, (app) => {
    if (!stopped) root.render(app);
  });
  await Promise.resolve();
  return {
    stop: () => {
      stopped = true;
      root.unmount();
      void session.then((started) => {
        started.close();
      });
    },
  };
}
