import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../../test/memoryStorage';
import { clearAllDrafts, draftKey } from './drafts';

// @spec FORM-DRAFT-001
describe('draftKey', () => {
  it('names the user, the tenant or -, and the form', () => {
    expect(draftKey('user-1', 'aaaaaaaaaaaaaaaaaaaaaaaa', 'tenant-config/github')).toBe(
      'opex:draft:user-1:aaaaaaaaaaaaaaaaaaaaaaaa:tenant-config/github',
    );
    expect(draftKey('user-1', null, 'improvement/rca')).toBe('opex:draft:user-1:-:improvement/rca');
  });
});

// @spec FORM-DRAFT-005
describe('clearAllDrafts', () => {
  it('deletes every draft in the tab and nothing else', () => {
    const storage = memoryStorage();
    storage.setItem('opex:draft:user-1:-:a', '{}');
    storage.setItem('opex:draft:user-2:x:b', '{}');
    storage.setItem('opex:session:pool', 'main');
    storage.setItem('other', '1');

    clearAllDrafts(storage);

    expect(storage.length).toBe(2);
    expect(storage.getItem('opex:session:pool')).toBe('main');
    expect(storage.getItem('other')).toBe('1');
  });

  // @spec FORM-DRAFT-007
  it('does nothing when storage fails', () => {
    const broken = {
      get length(): number {
        throw new Error('SecurityError');
      },
    } as unknown as Storage;
    expect(() => {
      clearAllDrafts(broken);
    }).not.toThrow();
  });
});
