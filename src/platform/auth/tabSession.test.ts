import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStorage, storedEntries } from '../../test/memoryStorage';
import { AuthError } from './authError';
import type { SessionGateway } from './sessionGateway';
import { createTabSession, type Navigation, type TabSession } from './tabSession';
import type { UserContext } from './userContext';

const TENANT = '6b0480d6e2f81b78584bc4d6';
const TOKEN_KEY = 'opex:session:token';
const SIGNED_IN = { [TOKEN_KEY]: 'secret-token' };
const DRAFT = { 'opex:draft:editor-1:-:form': '{}' };

const EDITOR: UserContext = {
  pool: 'main',
  userId: 'editor-1',
  email: 'ana@example.com',
  role: 'opex-editor',
  tenants: { kind: 'listed', tenants: [TENANT] },
};
const ADMIN: UserContext = {
  pool: 'admin',
  userId: 'admin-1',
  email: 'root@example.com',
  role: 'opex-admin',
  tenants: { kind: 'all' },
};

interface Message {
  readonly type: string;
  readonly nonce?: string;
  readonly [key: string]: unknown;
}

/** Delivers to every other open channel of the same name, asynchronously, like a browser. */
class FakeBroadcastChannel extends EventTarget {
  static open: FakeBroadcastChannel[] = [];
  static posted: { channel: string; message: Message }[] = [];

  constructor(readonly name: string) {
    super();
    FakeBroadcastChannel.open.push(this);
  }

  postMessage(message: Message): void {
    FakeBroadcastChannel.posted.push({ channel: this.name, message });
    const data = structuredClone(message);
    for (const other of FakeBroadcastChannel.open) {
      if (other === this || other.name !== this.name) continue;
      queueMicrotask(() => {
        if (FakeBroadcastChannel.open.includes(other)) {
          other.dispatchEvent(new MessageEvent('message', { data }));
        }
      });
    }
  }

  close(): void {
    FakeBroadcastChannel.open = FakeBroadcastChannel.open.filter((channel) => channel !== this);
  }
}

function posted(type: string): Message[] {
  return FakeBroadcastChannel.posted
    .map(({ message }) => message)
    .filter((message) => message.type === type);
}

interface Tab {
  readonly session: TabSession;
  readonly storage: Storage;
  readonly gateway: { [K in keyof SessionGateway]: SessionGateway[K] };
  readonly navigate: ReturnType<typeof vi.fn<(navigation: Navigation) => void>>;
  readonly clearDrafts: ReturnType<typeof vi.fn<() => void>>;
  path: string;
}

function openTab(
  options: { path?: string; entries?: Record<string, string>; user?: UserContext } = {},
): Tab {
  const storage = memoryStorage(options.entries);
  const navigate = vi.fn<(navigation: Navigation) => void>();
  const clearDrafts = vi.fn<() => void>();
  const gateway = {
    accessToken: vi.fn<SessionGateway['accessToken']>(() => Promise.resolve('secret-token')),
    signOut: vi.fn<SessionGateway['signOut']>(() => Promise.resolve()),
    restore: vi.fn<SessionGateway['restore']>(() =>
      Promise.resolve(storage.getItem(TOKEN_KEY) === null ? null : (options.user ?? EDITOR)),
    ),
    sessionEndedMessage: 'Your session has ended. Sign in again.',
  };
  const tab: Tab = {
    storage,
    navigate,
    clearDrafts,
    gateway,
    path: options.path ?? '/',
    session: createTabSession({
      gateway,
      storage,
      currentPath: () => tab.path,
      navigate,
      clearDrafts,
    }),
  };
  return tab;
}

/** Opens a tab and waits out the handoff. */
async function settledTab(options?: Parameters<typeof openTab>[0]): Promise<Tab> {
  const tab = openTab(options);
  const started = tab.session.start();
  await vi.advanceTimersByTimeAsync(300);
  await started;
  return tab;
}

const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);
});
afterEach(() => {
  FakeBroadcastChannel.open = [];
  FakeBroadcastChannel.posted = [];
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

// @spec AUTH-STATE-001
describe('a tab holding tokens', () => {
  it.each(['/', `/t/${TENANT}`, `/demo/${TENANT}`])('is signed in at %s', async (path) => {
    const { session } = await settledTab({ path, entries: SIGNED_IN });
    expect(session.credentials.mode()).toBe('signedIn');
    expect(session.viewer()).toEqual(EDITOR);
  });
});

// @spec AUTH-STATE-002
describe('a tab without tokens under /demo', () => {
  it.each([
    ['/demo', null],
    ['/demo?from=landing', null],
    ['/demo/not-a-tenant', null],
    [`/demo/${TENANT}`, TENANT],
    [`/demo/${TENANT}/code-quality?from=2026-01-01`, TENANT],
    [`/demo/${TENANT}?from=2026-01-01`, TENANT],
  ])('is in the demo at %s', async (path, demoTenant) => {
    const { session } = await settledTab({ path });
    expect(session.credentials.mode()).toBe('demo');
    expect(session.viewer()).toEqual({ demoTenant });
  });
});

// @spec AUTH-STATE-003
describe('a tab without tokens elsewhere', () => {
  it.each(['/', '/request-access', '/demographics', '/sign-in?returnTo=/demo'])(
    'has no session at %s',
    async (path) => {
      const { session } = await settledTab({ path });
      expect(session.credentials.mode()).toBe('none');
      expect(session.viewer()).toBeNull();
    },
  );

  it('follows the route as it changes', async () => {
    const tab = await settledTab({ path: '/' });
    tab.path = '/demo';
    expect(tab.session.credentials.mode()).toBe('demo');
    tab.path = '/';
    expect(tab.session.credentials.mode()).toBe('none');
  });
});

// @spec AUTH-STATE-005
describe('credentials for the API client', () => {
  it('pass token requests to the gateway', async () => {
    const tab = await settledTab({ entries: SIGNED_IN });
    await expect(tab.session.credentials.accessToken({ forceRefresh: true })).resolves.toBe(
      'secret-token',
    );
    expect(tab.gateway.accessToken).toHaveBeenCalledWith({ forceRefresh: true });
  });

  it.each([
    ['an editor’s listed tenants', EDITOR, { kind: 'listed', tenants: [TENANT] }],
    ['every tenant for the administrator', ADMIN, { kind: 'all' }],
    [
      'no tenants for a user without a role',
      { ...EDITOR, role: null },
      { kind: 'listed', tenants: [] },
    ],
  ])('scope requests to %s', async (_name, user, scope) => {
    const { session } = await settledTab({ entries: SIGNED_IN, user });
    expect(session.credentials.tenantScope()).toEqual(scope);
  });
});

// @spec AUTH-CLAIMS-007
describe('a stored session the gateway cannot restore', () => {
  it('is discarded', async () => {
    const tab = openTab({ entries: { 'opex:session:broken': 'x', ...DRAFT } });
    const started = tab.session.start();
    await vi.advanceTimersByTimeAsync(300);
    await started;
    expect(storedEntries(tab.storage)).toEqual(DRAFT);
    expect(tab.session.credentials.mode()).toBe('none');
  });
});

// @spec AUTH-TAB-001
describe('a tab starting without tokens', () => {
  it('asks the other tabs for a session with a fresh nonce', async () => {
    await settledTab();
    await settledTab();
    const requests = posted('session-request');
    expect(requests).toHaveLength(2);
    expect(requests[0]?.nonce).toEqual(expect.any(String));
    expect(requests[0]?.nonce).not.toBe(requests[1]?.nonce);
    expect(new Set(FakeBroadcastChannel.posted.map(({ channel }) => channel))).toEqual(
      new Set(['opex-session']),
    );
  });

  it('does not ask when it already holds tokens', async () => {
    await settledTab({ entries: SIGNED_IN });
    expect(posted('session-request')).toEqual([]);
  });
});

// @spec AUTH-TAB-002
describe('answering a session request', () => {
  it('offers the pool and only the session entries', async () => {
    await settledTab({ entries: { ...SIGNED_IN, ...DRAFT, theme: 'dark' }, user: ADMIN });
    await settledTab();
    expect(posted('session-offer')).toEqual([
      {
        type: 'session-offer',
        nonce: posted('session-request')[0]?.nonce,
        pool: 'admin',
        entries: SIGNED_IN,
      },
    ]);
  });

  it('is left to signed-in tabs', async () => {
    await settledTab();
    await settledTab({ path: '/demo' });
    expect(posted('session-offer')).toEqual([]);
  });
});

// @spec AUTH-TAB-003
describe('adopting an offered session', () => {
  it('signs the new tab in without waiting out the timeout', async () => {
    await settledTab({ entries: SIGNED_IN });
    const tab = openTab();
    const started = tab.session.start();
    await flush();
    await started;
    expect(tab.session.viewer()).toEqual(EDITOR);
    expect(storedEntries(tab.storage)).toEqual(SIGNED_IN);
  });

  it('takes the first offer and ignores later ones', async () => {
    await settledTab({ entries: { [TOKEN_KEY]: 'first' } });
    await settledTab({ entries: { [TOKEN_KEY]: 'second' } });
    const tab = await settledTab();
    expect(posted('session-offer')).toHaveLength(2);
    expect(storedEntries(tab.storage)).toEqual({ [TOKEN_KEY]: 'first' });
  });

  it('ignores an offer carrying another nonce', async () => {
    const stranger = new FakeBroadcastChannel('opex-session');
    const tab = openTab();
    const started = tab.session.start();
    await flush();
    stranger.postMessage({
      type: 'session-offer',
      nonce: 'someone-else',
      pool: 'main',
      entries: SIGNED_IN,
    });
    await vi.advanceTimersByTimeAsync(300);
    await started;
    expect(tab.session.credentials.mode()).toBe('none');
    expect(storedEntries(tab.storage)).toEqual({});
  });
});

// @spec AUTH-TAB-004
describe('a session request nobody answers', () => {
  it('settles after 300 ms', async () => {
    const tab = openTab({ path: '/demo' });
    const settled = vi.fn<() => void>();
    const started = tab.session.start().then(settled);
    await vi.advanceTimersByTimeAsync(299);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await started;
    expect(tab.session.credentials.mode()).toBe('demo');
  });

  it('ignores an offer that arrives too late', async () => {
    const stranger = new FakeBroadcastChannel('opex-session');
    const tab = await settledTab();
    const nonce = posted('session-request')[0]?.nonce ?? '';
    stranger.postMessage({ type: 'session-offer', nonce, pool: 'main', entries: SIGNED_IN });
    await flush();
    expect(tab.session.credentials.mode()).toBe('none');
    expect(storedEntries(tab.storage)).toEqual({});
  });
});

// @spec AUTH-TAB-006
describe('signing in', () => {
  it('changes this tab and no other', async () => {
    const other = await settledTab();
    const tab = await settledTab();
    tab.storage.setItem(TOKEN_KEY, 'secret-token');
    tab.session.signedIn(EDITOR);
    await flush();
    expect(tab.session.credentials.mode()).toBe('signedIn');
    expect(other.session.credentials.mode()).toBe('none');
    expect(other.navigate).not.toHaveBeenCalled();
  });
});

// @spec AUTH-END-001
describe('signing out', () => {
  it('revokes, clears tokens and drafts, tells other tabs, and goes to the landing page', async () => {
    const tab = await settledTab({ entries: { ...SIGNED_IN, theme: 'dark' } });
    await tab.session.signOut();
    expect(tab.gateway.signOut).toHaveBeenCalledOnce();
    expect(storedEntries(tab.storage)).toEqual({ theme: 'dark' });
    expect(tab.clearDrafts).toHaveBeenCalledOnce();
    expect(posted('signed-out')).toEqual([{ type: 'signed-out' }]);
    expect(tab.navigate.mock.calls).toEqual([[{ to: '/' }]]);
    expect(tab.session.credentials.mode()).toBe('none');
  });

  it('still signs out when revocation fails', async () => {
    const tab = await settledTab({ entries: SIGNED_IN });
    vi.mocked(tab.gateway.signOut).mockRejectedValue(new Error('offline'));
    await tab.session.signOut();
    expect(storedEntries(tab.storage)).toEqual({});
    expect(posted('signed-out')).toHaveLength(1);
    expect(tab.navigate).toHaveBeenCalledWith({ to: '/' });
  });
});

// @spec AUTH-END-002
describe('another tab signing out', () => {
  it('signs this tab out without revoking again or repeating the message', async () => {
    const other = await settledTab({ entries: SIGNED_IN });
    const tab = await settledTab({ entries: SIGNED_IN, path: `/t/${TENANT}` });
    await other.session.signOut();
    await flush();
    expect(tab.session.credentials.mode()).toBe('none');
    expect(storedEntries(tab.storage)).toEqual({});
    expect(tab.clearDrafts).toHaveBeenCalledOnce();
    expect(tab.navigate.mock.calls).toEqual([[{ to: '/' }]]);
    expect(tab.gateway.signOut).not.toHaveBeenCalled();
    expect(posted('signed-out')).toHaveLength(1);
  });

  it.each(['/demo', '/request-access'])(
    'clears drafts but leaves a signed-out tab at %s where it is',
    async (path) => {
      const tab = await settledTab({ path });
      const other = await settledTab({ entries: SIGNED_IN });
      await other.session.signOut();
      await flush();
      expect(tab.clearDrafts).toHaveBeenCalledOnce();
      expect(tab.navigate).not.toHaveBeenCalled();
    },
  );

  it('wins over a handoff that is still restoring', async () => {
    const other = await settledTab({ entries: SIGNED_IN });
    const tab = openTab();
    let finishRestore: (user: UserContext) => void = () => undefined;
    vi.mocked(tab.gateway.restore)
      .mockResolvedValueOnce(null)
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finishRestore = resolve;
        }),
      );
    const started = tab.session.start();
    await flush();
    expect(storedEntries(tab.storage)).toEqual(SIGNED_IN);
    await other.session.signOut();
    await flush();
    finishRestore(EDITOR);
    await vi.advanceTimersByTimeAsync(300);
    await started;
    expect(tab.session.credentials.mode()).toBe('none');
    expect(storedEntries(tab.storage)).toEqual({});
  });
});

// @spec AUTH-END-003
describe('the API rejecting the session', () => {
  it.each([
    ['main', EDITOR, '/sign-in'],
    ['admin', ADMIN, '/admin/sign-in'],
  ])('sends a %s-pool user to their sign-in page, keeping drafts', async (_pool, user, to) => {
    const path = `/t/${TENANT}/code-quality?from=2026-01-01`;
    const tab = await settledTab({ entries: { ...SIGNED_IN, ...DRAFT }, path, user });
    tab.session.credentials.sessionRejected();
    expect(tab.navigate.mock.calls).toEqual([
      [{ to, notice: 'Your session has ended. Sign in again.', returnTo: path }],
    ]);
    expect(storedEntries(tab.storage)).toEqual(DRAFT);
    expect(tab.clearDrafts).not.toHaveBeenCalled();
    expect(tab.session.credentials.mode()).toBe('none');
  });

  it('acts once when several requests are rejected', async () => {
    const tab = await settledTab({ entries: SIGNED_IN, path: `/t/${TENANT}` });
    tab.session.credentials.sessionRejected();
    tab.path = '/sign-in';
    tab.session.credentials.sessionRejected();
    expect(tab.navigate).toHaveBeenCalledOnce();
  });

  it('leaves other tabs alone', async () => {
    const other = await settledTab({ entries: SIGNED_IN });
    const tab = await settledTab({ entries: SIGNED_IN });
    tab.session.credentials.sessionRejected();
    await flush();
    expect(other.session.credentials.mode()).toBe('signedIn');
  });
});

// @spec AUTH-END-003
describe('Cognito refusing to refresh the session', () => {
  it('ends it once, however many requests needed the token', async () => {
    const path = `/t/${TENANT}`;
    const tab = await settledTab({ entries: { ...SIGNED_IN, ...DRAFT }, path });
    vi.mocked(tab.gateway.accessToken).mockRejectedValue(new AuthError('sessionEnded'));
    const { credentials } = tab.session;
    await Promise.all([
      expect(credentials.accessToken()).rejects.toMatchObject({ kind: 'sessionEnded' }),
      expect(credentials.accessToken()).rejects.toMatchObject({ kind: 'sessionEnded' }),
    ]);
    expect(credentials.mode()).toBe('none');
    expect(storedEntries(tab.storage)).toEqual(DRAFT);
    expect(tab.navigate.mock.calls).toEqual([
      [{ to: '/sign-in', notice: 'Your session has ended. Sign in again.', returnTo: path }],
    ]);
  });
});

// @spec AUTH-TOKEN-007
describe('a refresh that fails while offline', () => {
  it('keeps the session', async () => {
    const tab = await settledTab({ entries: SIGNED_IN });
    vi.mocked(tab.gateway.accessToken).mockRejectedValue(new AuthError('network'));
    await expect(tab.session.credentials.accessToken()).rejects.toMatchObject({ kind: 'network' });
    expect(tab.session.credentials.mode()).toBe('signedIn');
    expect(storedEntries(tab.storage)).toEqual(SIGNED_IN);
    expect(tab.navigate).not.toHaveBeenCalled();
  });
});

// @spec AUTH-END-004
describe('the API rejecting a demo read', () => {
  it('returns the visitor to the demo picker', async () => {
    const tab = await settledTab({ path: `/demo/${TENANT}` });
    tab.session.credentials.demoRejected();
    expect(tab.navigate.mock.calls).toEqual([
      [{ to: '/demo', notice: 'That demo is no longer available' }],
    ]);
    expect(tab.session.credentials.mode()).toBe('demo');
  });
});
