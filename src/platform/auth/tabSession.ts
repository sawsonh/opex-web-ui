import type { Pool, SessionMode, TenantScope } from '../../shared/domain/session';
import { isTenantId } from '../../shared/domain/tenantId';
import type { DemoVisitor, Viewer } from './capabilities';
import { SESSION_KEY_PREFIX, type SessionGateway } from './sessionGateway';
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

const CHANNEL = 'opex-session';
const HANDOFF_TIMEOUT_MS = 300;

/** What tabs say to each other; the channel is same-origin, so only this app posts to it. */
type SessionMessage =
  | { readonly type: 'session-request'; readonly nonce: string }
  | {
      readonly type: 'session-offer';
      readonly nonce: string;
      readonly pool: Pool;
      readonly entries: Readonly<Record<string, string>>;
    }
  | { readonly type: 'signed-out' };

function sessionEntries(storage: Storage): Record<string, string> {
  const entries: Record<string, string> = {};
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key?.startsWith(SESSION_KEY_PREFIX)) entries[key] = storage.getItem(key) ?? '';
  }
  return entries;
}

/** The viewer of a tab with no session, which its route alone decides. */
function visitorAt(path: string): DemoVisitor | null {
  const [, area, tenant] = path.replace(/[?#].*$/, '').split('/');
  if (area !== 'demo') return null;
  return { demoTenant: isTenantId(tenant) ? tenant : null };
}

/** The tab's one session: its state, its handoff to and from other tabs, and how it ends. */
// @spec AUTH-STATE-001, AUTH-STATE-002, AUTH-STATE-003, AUTH-STATE-005
// @spec AUTH-TAB-001, AUTH-TAB-002, AUTH-TAB-003, AUTH-TAB-004, AUTH-TAB-006
// @spec AUTH-END-001, AUTH-END-002, AUTH-END-003, AUTH-END-004, AUTH-CLAIMS-007
export function createTabSession(options: TabSessionOptions): TabSession {
  const { gateway, storage, currentPath, navigate, clearDrafts } = options;
  const channel = new BroadcastChannel(CHANNEL);

  let user: UserContext | null = null;
  let signOutsSeen = 0;
  let handoff: { readonly nonce: string; readonly settle: (adopted: boolean) => void } | undefined;

  function post(message: SessionMessage): void {
    channel.postMessage(message);
  }

  function clearSession(): void {
    user = null;
    for (const key of Object.keys(sessionEntries(storage))) storage.removeItem(key);
  }

  async function restore(): Promise<void> {
    const signOutsBefore = signOutsSeen;
    const restored = await gateway.restore();
    if (restored === null || signOutsSeen !== signOutsBefore) clearSession();
    else user = restored;
  }

  /** Resolves to whether another tab's session was written to this tab's storage. */
  function requestHandoff(): Promise<boolean> {
    return new Promise((resolve) => {
      const nonce = crypto.randomUUID();
      const settle = (adopted: boolean): void => {
        clearTimeout(timer);
        handoff = undefined;
        resolve(adopted);
      };
      const timer = setTimeout(() => {
        settle(false);
      }, HANDOFF_TIMEOUT_MS);
      handoff = { nonce, settle };
      post({ type: 'session-request', nonce });
    });
  }

  function onMessage(message: SessionMessage): void {
    switch (message.type) {
      case 'session-request':
        if (user === null) return;
        post({
          type: 'session-offer',
          nonce: message.nonce,
          pool: user.pool,
          entries: sessionEntries(storage),
        });
        return;
      case 'session-offer':
        if (handoff?.nonce !== message.nonce) return;
        for (const [key, value] of Object.entries(message.entries)) storage.setItem(key, value);
        handoff.settle(true);
        return;
      case 'signed-out': {
        const wasSignedIn = user !== null;
        signOutsSeen += 1;
        handoff?.settle(false);
        clearSession();
        clearDrafts();
        if (wasSignedIn) navigate({ to: '/' });
      }
    }
  }
  channel.addEventListener('message', (event: MessageEvent<SessionMessage>) => {
    onMessage(event.data);
  });

  function viewer(): Viewer {
    return user ?? visitorAt(currentPath());
  }

  return {
    async start() {
      await restore();
      if (user === null && (await requestHandoff())) await restore();
    },

    signedIn(signedInUser) {
      user = signedInUser;
    },

    async signOut() {
      try {
        await gateway.signOut();
      } catch {
        // Revocation is best effort: an offline user must still be able to sign out here.
      }
      clearSession();
      clearDrafts();
      post({ type: 'signed-out' });
      navigate({ to: '/' });
    },

    viewer,

    credentials: {
      mode() {
        if (user !== null) return 'signedIn';
        return viewer() === null ? 'none' : 'demo';
      },
      accessToken: (tokenOptions) => gateway.accessToken(tokenOptions),
      tenantScope() {
        return user === null || user.role === null ? { kind: 'listed', tenants: [] } : user.tenants;
      },
      sessionRejected() {
        // Every request in flight reports the rejection; only the first one ends the session.
        if (user === null) return;
        const to = user.pool === 'admin' ? '/admin/sign-in' : '/sign-in';
        clearSession();
        navigate({ to, notice: gateway.sessionEndedMessage, returnTo: currentPath() });
      },
      demoRejected() {
        navigate({ to: '/demo', notice: 'That demo is no longer available' });
      },
    },

    close() {
      channel.close();
    },
  };
}
