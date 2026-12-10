import { describe, expect, it, vi } from 'vitest';
import { memoryStorage } from '../test/memoryStorage';
import { LAST_TENANT_KEY, defaultTenant, lastUsedTenant } from './activeTenant';

const A = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const B = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const C = 'cccccccccccccccccccccccc';

// @spec SHELL-TENANT-010
describe('defaultTenant', () => {
  it('chooses the tenant last used in this browser when the user may still see it', () => {
    expect(defaultTenant([A, B, C], B)).toBe(B);
  });

  it('chooses the first tenant choice when the last-used tenant is no longer a choice', () => {
    expect(defaultTenant([A, B], C)).toBe(A);
  });

  it('chooses the first tenant choice when no tenant has been used', () => {
    expect(defaultTenant([B, A], null)).toBe(B);
  });

  it('chooses nothing when there are no tenant choices', () => {
    expect(defaultTenant([], A)).toBeNull();
  });
});

// @spec SHELL-TENANT-010, SHELL-TENANT-011
describe('lastUsedTenant', () => {
  it('remembers the tenant in localStorage, outside the session’s keys', () => {
    const storage = memoryStorage();
    const store = lastUsedTenant(() => storage);
    expect(store.read()).toBeNull();
    store.write(B);
    expect(store.read()).toBe(B);
    expect(storage.getItem(LAST_TENANT_KEY)).toBe(B);
    expect(LAST_TENANT_KEY.startsWith('opex:session:')).toBe(false);
  });

  it('reads a stored value that is not a tenant id as nothing', () => {
    const store = lastUsedTenant(() => memoryStorage({ [LAST_TENANT_KEY]: 'not-a-tenant' }));
    expect(store.read()).toBeNull();
  });

  it('reads and writes nothing, without throwing, when localStorage is unavailable', () => {
    const store = lastUsedTenant(() => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    });
    expect(store.read()).toBeNull();
    expect(() => {
      store.write(A);
    }).not.toThrow();
  });

  it('reads nothing, without throwing, when reading fails', () => {
    const storage = memoryStorage();
    vi.spyOn(storage, 'getItem').mockImplementation(() => {
      throw new Error('storage failed');
    });
    expect(lastUsedTenant(() => storage).read()).toBeNull();
  });

  it('does not throw when writing fails, for example over quota', () => {
    const storage = memoryStorage();
    vi.spyOn(storage, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });
    expect(() => {
      lastUsedTenant(() => storage).write(A);
    }).not.toThrow();
  });
});
