import { describe, expect, it, vi } from 'vitest';
import { createUnsavedChanges } from './unsavedChanges';

// @spec FORM-GUARD-001, FORM-GUARD-003, FORM-GUARD-004
describe('the unsaved-changes registry', () => {
  it('is dirty while any registered form is dirty', () => {
    const registry = createUnsavedChanges();
    let dirty = false;
    const unregister = registry.register({ isDirty: () => dirty, discard: vi.fn() });
    registry.register({ isDirty: () => false, discard: vi.fn() });

    expect(registry.anyDirty()).toBe(false);
    dirty = true;
    expect(registry.anyDirty()).toBe(true);
    unregister();
    expect(registry.anyDirty()).toBe(false);
  });

  it('discards every dirty form, and only those', () => {
    const registry = createUnsavedChanges();
    const dirtyDiscard = vi.fn();
    const cleanDiscard = vi.fn();
    registry.register({ isDirty: () => true, discard: dirtyDiscard });
    registry.register({ isDirty: () => false, discard: cleanDiscard });

    registry.discardAll();

    expect(dirtyDiscard).toHaveBeenCalledOnce();
    expect(cleanDiscard).not.toHaveBeenCalled();
  });

  it('allows exactly one navigation through', () => {
    const registry = createUnsavedChanges();
    expect(registry.consumeAllowance()).toBe(false);
    registry.allowNextNavigation();
    expect(registry.consumeAllowance()).toBe(true);
    expect(registry.consumeAllowance()).toBe(false);
  });
});
