export interface UnsavedChangesEntry {
  isDirty(): boolean;
  /** Forgets the form's unsaved changes: deletes its draft and stops it counting as dirty. */
  discard(): void;
}

/** The forms on screen, so the shell can ask before leaving them. */
export interface UnsavedChanges {
  /** Returns a function that unregisters the entry. */
  register(entry: UnsavedChangesEntry): () => void;
  anyDirty(): boolean;
  discardAll(): void;
  /** Lets the next navigation through without asking. */
  allowNextNavigation(): void;
  /** True once after `allowNextNavigation`. */
  consumeAllowance(): boolean;
}

// @spec FORM-GUARD-001, FORM-GUARD-003, FORM-GUARD-004
export function createUnsavedChanges(): UnsavedChanges {
  const entries = new Set<UnsavedChangesEntry>();
  let allowance = false;
  return {
    register(entry) {
      entries.add(entry);
      return () => {
        entries.delete(entry);
      };
    },
    anyDirty: () => [...entries].some((entry) => entry.isDirty()),
    discardAll() {
      for (const entry of entries) if (entry.isDirty()) entry.discard();
    },
    allowNextNavigation() {
      allowance = true;
    },
    consumeAllowance() {
      const allowed = allowance;
      allowance = false;
      return allowed;
    },
  };
}
