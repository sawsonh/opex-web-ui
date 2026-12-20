import { describe, expect, it } from 'vitest';
import { fakeJwt } from '../../test/jwt';
import { memoryStorage, storedEntries } from '../../test/memoryStorage';
import { createLocalGateway } from './localGateway';
import { SESSION_KEY_PREFIX } from './sessionGateway';

const TENANT = '6b0480d6e2f81b78584bc4d6';
const EDITOR_TOKEN = fakeJwt({
  sub: 'dev-editor',
  'cognito:groups': ['opex-editor', `tenant-${TENANT}`],
});
const identities = [
  { label: 'Editor', pool: 'main', token: EDITOR_TOKEN },
  { label: 'Administrator', pool: 'admin', token: fakeJwt({ sub: 'dev-admin' }) },
  { label: 'Broken', pool: 'main', token: 'aaa.bbb.ccc' },
] as const;

// @spec AUTH-LOCAL-001
describe('choosing a development identity', () => {
  it('starts a session with the identity’s token and pool', async () => {
    const gateway = createLocalGateway({ identities, storage: memoryStorage() });
    await expect(gateway.signInAs('Editor')).resolves.toEqual({
      pool: 'main',
      userId: 'dev-editor',
      email: 'Editor',
      role: 'opex-editor',
      tenants: { kind: 'listed', tenants: [TENANT] },
    });
    await expect(gateway.accessToken()).resolves.toBe(EDITOR_TOKEN);
    await expect(gateway.accessToken({ forceRefresh: true })).resolves.toBe(EDITOR_TOKEN);
  });

  it('uses the admin pool for an administrator identity', async () => {
    const gateway = createLocalGateway({ identities, storage: memoryStorage() });
    await expect(gateway.signInAs('Administrator')).resolves.toMatchObject({
      pool: 'admin',
      role: 'opex-admin',
    });
  });

  it('survives a reload of the tab', async () => {
    const storage = memoryStorage();
    const user = await createLocalGateway({ identities, storage }).signInAs('Editor');
    const reloaded = createLocalGateway({ identities, storage });
    await expect(reloaded.restore()).resolves.toEqual(user);
    await expect(reloaded.accessToken()).resolves.toBe(EDITOR_TOKEN);
  });

  it('keeps every entry under the session prefix, so tab handoff can carry it', async () => {
    const storage = memoryStorage();
    await createLocalGateway({ identities, storage }).signInAs('Editor');
    const keys = Object.keys(storedEntries(storage));
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.filter((key) => !key.startsWith(SESSION_KEY_PREFIX))).toEqual([]);
  });

  it('restores nothing, and has no token, in a tab with no session', async () => {
    const gateway = createLocalGateway({ identities, storage: memoryStorage() });
    await expect(gateway.restore()).resolves.toBeNull();
    await expect(gateway.accessToken()).rejects.toThrow();
  });
});

// @spec AUTH-CLAIMS-007
describe('a development identity whose token is unreadable', () => {
  it('fails to sign in and stores nothing', async () => {
    const storage = memoryStorage();
    await expect(createLocalGateway({ identities, storage }).signInAs('Broken')).rejects.toThrow();
    expect(storedEntries(storage)).toEqual({});
  });
});

// @spec AUTH-LOCAL-003
describe('rejected development tokens', () => {
  it('tell the developer to sign in again or restart the local stack', () => {
    const gateway = createLocalGateway({ identities, storage: memoryStorage() });
    expect(gateway.sessionEndedMessage).toBe(
      'This development token is no longer accepted: it expired, or the local stack restarted with new keys. Sign in again; if that fails, restart the local stack with `local/start.sh up`.',
    );
  });
});
