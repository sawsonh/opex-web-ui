import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { memoryStorage } from '../../test/memoryStorage';
import { clearAllDrafts } from './drafts';
import { BLANK, renderForm } from '../../test/renderForm';

const TENANT = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const KEY = `opex:draft:user-1:${TENANT}:team-settings`;

function storedDraft(storage: Storage): unknown {
  const raw = storage.getItem(KEY);
  return raw === null ? null : JSON.parse(raw);
}

// @spec FORM-DRAFT-001, FORM-DRAFT-002
describe('writing a draft', () => {
  it('writes the values 500 ms after a change, under the user, tenant, and form', async () => {
    const { user, storage } = renderForm({ tenantId: TENANT });
    await user.type(screen.getByLabelText('Name'), 'Payments');

    expect(storedDraft(storage)).toBeNull();
    await waitFor(
      () => {
        expect(storedDraft(storage)).toMatchObject({ name: 'Payments' });
      },
      { timeout: 2000 },
    );
  });

  it('uses - for a form outside a tenant', async () => {
    const { user, storage } = renderForm({ tenantId: null });
    await user.type(screen.getByLabelText('Name'), 'Payments');
    await waitFor(
      () => {
        expect(storage.getItem('opex:draft:user-1:-:team-settings')).not.toBeNull();
      },
      { timeout: 2000 },
    );
  });

  it('omits sensitive fields and password inputs', async () => {
    const { user, storage } = renderForm({ tenantId: TENANT });
    await user.type(screen.getByLabelText('Name'), 'Payments');
    await user.type(screen.getByLabelText('Token'), 'ghp_secret');
    await user.type(screen.getByLabelText('Private note'), 'do not keep');

    await waitFor(
      () => {
        expect(storedDraft(storage)).toMatchObject({ name: 'Payments' });
      },
      { timeout: 2000 },
    );
    const draft = storedDraft(storage) as Record<string, unknown>;
    expect(draft).not.toHaveProperty('token');
    expect(draft).not.toHaveProperty('note');
    expect(storage.getItem(KEY)).not.toContain('ghp_secret');
  });
});

// @spec FORM-DRAFT-003
describe('restoring a draft', () => {
  it('restores the draft and offers to discard it', async () => {
    const storage = memoryStorage();
    storage.setItem(KEY, JSON.stringify({ name: 'From draft', repos: ['web'] }));
    const { user } = renderForm({ tenantId: TENANT, storage });

    expect(await screen.findByText('Restored your unsaved changes')).toBeVisible();
    expect(screen.getByLabelText('Name')).toHaveValue('From draft');
    expect(screen.getByRole('checkbox', { name: 'web' })).toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Discard draft' }));

    expect(screen.getByLabelText('Name')).toHaveValue('');
    expect(screen.getByRole('checkbox', { name: 'web' })).not.toBeChecked();
    expect(storage.getItem(KEY)).toBeNull();
    expect(screen.queryByText('Restored your unsaved changes')).toBeNull();
  });

  it('takes only the fields the form has, and keeps sensitive fields initial', async () => {
    const storage = memoryStorage();
    storage.setItem(
      KEY,
      JSON.stringify({ name: 'From draft', note: 'smuggled', unknownField: 'x' }),
    );
    renderForm({ tenantId: TENANT, storage });

    expect(await screen.findByLabelText('Name')).toHaveValue('From draft');
    expect(screen.getByLabelText('Private note')).toHaveValue('');
  });

  it('says nothing when the draft matches the initial values', () => {
    const storage = memoryStorage();
    storage.setItem(KEY, JSON.stringify(BLANK));
    renderForm({ tenantId: TENANT, storage });

    expect(screen.queryByText('Restored your unsaved changes')).toBeNull();
  });

  it('ignores another user’s or another tenant’s draft', () => {
    const storage = memoryStorage();
    storage.setItem(KEY, JSON.stringify({ name: 'Theirs' }));
    renderForm({ tenantId: TENANT, storage, draftOwner: 'user-2' });

    expect(screen.getByLabelText('Name')).toHaveValue('');
  });
});

// @spec FORM-DRAFT-008
describe('a damaged draft', () => {
  it.each(['not json', '[1,2]', 'null', '"text"'])('deletes %s and starts blank', (raw) => {
    const storage = memoryStorage();
    storage.setItem(KEY, raw);
    renderForm({ tenantId: TENANT, storage });

    expect(screen.getByLabelText('Name')).toHaveValue('');
    expect(storage.getItem(KEY)).toBeNull();
    expect(screen.queryByText('Restored your unsaved changes')).toBeNull();
  });
});

// @spec FORM-DRAFT-004
describe('deleting a draft', () => {
  it('deletes it when the form saves', async () => {
    const storage = memoryStorage();
    storage.setItem(KEY, JSON.stringify({ name: 'From draft' }));
    const { user } = renderForm({ tenantId: TENANT, storage });

    await user.click(await screen.findByRole('button', { name: 'Save' }));
    await screen.findByText('Saved');
    expect(storage.getItem(KEY)).toBeNull();
  });

  it('deletes it when the values return to the confirmed ones', async () => {
    const { user, storage } = renderForm({ tenantId: TENANT });
    await user.type(screen.getByLabelText('Name'), 'P');
    await waitFor(
      () => {
        expect(storage.getItem(KEY)).not.toBeNull();
      },
      { timeout: 2000 },
    );

    await user.clear(screen.getByLabelText('Name'));
    await waitFor(
      () => {
        expect(storage.getItem(KEY)).toBeNull();
      },
      { timeout: 2000 },
    );
  });

  it('deletes it when the shell discards unsaved changes', async () => {
    const { user, storage, unsavedChanges } = renderForm({ tenantId: TENANT });
    await user.type(screen.getByLabelText('Name'), 'Payments');
    await waitFor(
      () => {
        expect(storage.getItem(KEY)).not.toBeNull();
      },
      { timeout: 2000 },
    );

    unsavedChanges.discardAll();

    expect(storage.getItem(KEY)).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(storage.getItem(KEY)).toBeNull();
  });
});

// @spec FORM-DRAFT-009
describe('a form that unmounts with a draft pending', () => {
  it('writes the draft at once', async () => {
    const { user, storage, unmount } = renderForm({ tenantId: TENANT });
    await user.type(screen.getByLabelText('Name'), 'Payments');
    expect(storedDraft(storage)).toBeNull();

    unmount();

    expect(storedDraft(storage)).toMatchObject({ name: 'Payments' });
  });

  it('writes nothing after the shell discards unsaved changes', async () => {
    const { user, storage, unsavedChanges, unmount } = renderForm({ tenantId: TENANT });
    await user.type(screen.getByLabelText('Name'), 'Payments');

    unsavedChanges.discardAll();
    unmount();

    expect(storage.getItem(KEY)).toBeNull();
  });

  it('writes nothing after signing out clears every draft', async () => {
    const { user, storage, unmount } = renderForm({ tenantId: TENANT });
    await user.type(screen.getByLabelText('Name'), 'Payments');

    clearAllDrafts(storage);
    unmount();

    expect(storage.getItem(KEY)).toBeNull();
  });

  it('writes nothing for a clean form', () => {
    const { storage, unmount } = renderForm({ tenantId: TENANT });
    unmount();
    expect(storage.getItem(KEY)).toBeNull();
  });
});

// @spec FORM-DRAFT-006
describe('forms that write no draft', () => {
  it('writes none when no one is signed in', async () => {
    const { user, storage } = renderForm({ tenantId: TENANT, draftOwner: null });
    await user.type(screen.getByLabelText('Name'), 'Payments');
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(storage.length).toBe(0);
  });

  it('writes none for a form that keeps no drafts, even signed in', async () => {
    const storage = memoryStorage();
    storage.setItem(KEY, JSON.stringify({ name: 'Old draft' }));
    const { user } = renderForm({ tenantId: TENANT, storage, options: { keepsDrafts: false } });

    expect(screen.getByLabelText('Name')).toHaveValue('');
    await user.type(screen.getByLabelText('Name'), 'Payments');
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(storage.getItem(KEY)).toBe(JSON.stringify({ name: 'Old draft' }));
  });
});

// @spec FORM-DRAFT-007
describe('storage that fails', () => {
  it('keeps the form working without drafts', async () => {
    const failing = memoryStorage();
    vi.spyOn(failing, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    vi.spyOn(failing, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    const { user, submit } = renderForm({ tenantId: TENANT, storage: failing });

    await user.type(screen.getByLabelText('Name'), 'Payments');
    await new Promise((resolve) => setTimeout(resolve, 700));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Saved')).toBeVisible();
    expect(submit).toHaveBeenCalledOnce();
  });
});
