import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { ApiClientProvider } from '../platform/api/apiClientContext';
import { FailureDetailProvider } from '../shared/ui/FailureDetail';
import { failureDetailEnabled } from './failureDetail';
import { mutationDefaults, queryRetryDelay, shouldRetryQuery } from '../platform/api/queryDefaults';
import {
  parseProfileConfig,
  type ProfileConfig,
  type ProfileEnv,
} from '../platform/config/profileConfig';
import { localCalendarDate } from '../shared/domain/dateRange';
import { createUnsavedChanges } from '../shared/forms/unsavedChanges';
import { lastUsedTenant } from './activeTenant';
import { AREAS, PAGES } from './areas';
import { loadGateway } from './loadGateway';
import { Misconfigured } from './pages/Misconfigured';
import { wireSession } from './sessionWiring';
import { shellRoutes } from './shell';
import { apiTenantDirectory } from './tenantDirectory';
import type { TenantPaths } from './tenantApiPaths';

export interface Started {
  /** Unmounts the app and closes the session channel. */
  stop(): void;
}

function StartupLoading() {
  return <p role="status">Loading OpEx…</p>;
}

async function start(config: ProfileConfig, render: (app: ReactNode) => void) {
  const storage = window.sessionStorage;
  const signIn = await loadGateway(config.auth, storage);
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: shouldRetryQuery, retryDelay: queryRetryDelay },
      mutations: mutationDefaults,
    },
  });

  const unsavedChanges = createUnsavedChanges();
  const routerRef: { current?: ReturnType<typeof createBrowserRouter> } = {};
  const { session, api } = wireSession<TenantPaths>({
    gateway: signIn.gateway,
    storage,
    queryClient,
    origin: window.location.origin,
    currentPath: () => `${window.location.pathname}${window.location.search}`,
    navigate: ({ to, state }) => {
      // The session decided this; unsaved-changes prompts do not apply.
      unsavedChanges.allowNextNavigation();
      void routerRef.current?.navigate(to, { state });
    },
  });

  // Nothing but the loading state shows until the session has settled.
  // @spec AUTH-TAB-005
  await session.start();
  const router = createBrowserRouter(
    shellRoutes({
      config,
      session,
      signIn,
      areas: AREAS,
      pages: PAGES,
      demoTenants: () => api.demoTenants(),
      tenants: apiTenantDirectory(api),
      lastUsedTenant: lastUsedTenant(() => window.localStorage),
      today: () => localCalendarDate(new Date()),
      unsavedChanges,
      draftStorage: storage,
      reload: () => {
        window.location.reload();
      },
    }),
  );
  routerRef.current = router;
  render(
    <QueryClientProvider client={queryClient}>
      <ApiClientProvider value={api}>
        <FailureDetailProvider value={failureDetailEnabled(config)}>
          <RouterProvider router={router} />
        </FailureDetailProvider>
      </ApiClientProvider>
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
