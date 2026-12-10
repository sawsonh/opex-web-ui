import type { TenantId } from '../domain/tenantId';

export const DRAFT_KEY_PREFIX = 'opex:draft:';

export function draftKey(owner: string, tenantId: TenantId | null, formKey: string): string {
  return `${DRAFT_KEY_PREFIX}${owner}:${tenantId ?? '-'}:${formKey}`;
}

let clearings = 0;

/** How many times every draft has been cleared, so a pending write can tell it is stale. */
export function draftClearings(): number {
  return clearings;
}

/** Deletes every form draft in the tab; Auth & Session calls it on sign-out. */
// @spec FORM-DRAFT-005, FORM-DRAFT-007
export function clearAllDrafts(storage: Storage): void {
  clearings += 1;
  try {
    const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
    for (const key of keys) if (key?.startsWith(DRAFT_KEY_PREFIX)) storage.removeItem(key);
  } catch {
    // Storage that cannot be read holds no drafts this tab can reach.
  }
}

/**
 * Drafts for one key, tolerant of storage that fails: after the first failure it stops
 * writing, so a full or blocked `sessionStorage` never breaks the form.
 */
// @spec FORM-DRAFT-007
export function draftStore(storage: Storage, key: string | null) {
  let working = key !== null;
  const attempt = <T>(action: (key: string) => T): T | undefined => {
    if (!working || key === null) return undefined;
    try {
      return action(key);
    } catch {
      working = false;
      return undefined;
    }
  };
  return {
    read: (): string | null => attempt((k) => storage.getItem(k)) ?? null,
    write: (value: string): void => {
      attempt((k) => {
        storage.setItem(k, value);
      });
    },
    remove: (): void => {
      attempt((k) => {
        storage.removeItem(k);
      });
    },
  };
}

export type DraftStore = ReturnType<typeof draftStore>;
