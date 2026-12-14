import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TeamSettingsForm } from '../test/renderForm';
import { TENANT_A, editor, renderShell, testAreas } from '../test/renderShell';

const SETTINGS = `/t/${TENANT_A}/settings`;
const DRAFT_KEY = `opex:draft:user-editor:${TENANT_A}:team-settings`;

function settingsWithForm() {
  const shell = renderShell({
    path: SETTINGS,
    user: editor(),
    areas: testAreas({ 'tenant-administration': () => <TeamSettingsForm /> }),
  });
  return shell;
}

async function makeDirty(user: ReturnType<typeof settingsWithForm>['user']) {
  await user.type(await screen.findByLabelText('Name'), 'Payments');
}

function areaLink(name: string) {
  return within(screen.getByRole('navigation', { name: 'Areas' })).getByRole('link', { name });
}

// @spec FORM-DRAFT-001
describe('forms inside the shell', () => {
  it('keep drafts under the signed-in user and the active tenant', async () => {
    const { user, draftStorage } = settingsWithForm();
    await makeDirty(user);

    await waitFor(
      () => {
        expect(draftStorage.getItem(DRAFT_KEY)).toContain('Payments');
      },
      { timeout: 2000 },
    );
  });
});

// @spec FORM-GUARD-001
describe('leaving a dirty form inside the app', () => {
  it('asks first; Stay keeps the form and Discard leaves and deletes the draft', async () => {
    const { user, location, draftStorage } = settingsWithForm();
    await makeDirty(user);
    await waitFor(
      () => {
        expect(draftStorage.getItem(DRAFT_KEY)).not.toBeNull();
      },
      { timeout: 2000 },
    );

    await user.click(areaLink('Code Quality'));
    const dialog = await screen.findByRole('alertdialog', { name: 'Discard unsaved changes?' });
    await user.click(within(dialog).getByRole('button', { name: 'Stay' }));

    expect(location()).toBe(SETTINGS);
    expect(screen.getByLabelText('Name')).toHaveValue('Payments');

    await user.click(areaLink('Code Quality'));
    await user.click(await screen.findByRole('button', { name: 'Discard' }));

    await waitFor(() => {
      expect(location()).toMatch(/\/code-quality/);
    });
    expect(draftStorage.getItem(DRAFT_KEY)).toBeNull();
  });

  it('does not ask when the form is clean', async () => {
    const { user, location } = settingsWithForm();
    await screen.findByLabelText('Name');

    await user.click(areaLink('Code Quality'));

    await waitFor(() => {
      expect(location()).toMatch(/\/code-quality/);
    });
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

// @spec FORM-GUARD-003
describe('navigation the guard lets through', () => {
  it('after a confirmed save', async () => {
    const { user, location } = settingsWithForm();
    await makeDirty(user);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved');

    await user.click(areaLink('Code Quality'));

    await waitFor(() => {
      expect(location()).toMatch(/\/code-quality/);
    });
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('a change of only the query string', async () => {
    const { user, router, location } = settingsWithForm();
    await makeDirty(user);

    await act(() => router.navigate(`${SETTINGS}?tab=github`));

    expect(location()).toBe(`${SETTINGS}?tab=github`);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByLabelText('Name')).toHaveValue('Payments');
  });

  it('the session ending', async () => {
    const { user, session, location } = settingsWithForm();
    await makeDirty(user);

    act(() => {
      session.credentials.sessionRejected();
    });

    await waitFor(() => {
      expect(location()).toMatch(/^\/sign-in\?returnTo=/);
    });
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('another tab signing out', async () => {
    const { user, location } = settingsWithForm();
    await makeDirty(user);

    const otherTab = new BroadcastChannel('opex-session');
    otherTab.postMessage({ type: 'signed-out' });
    otherTab.close();

    await waitFor(() => {
      expect(location()).toBe('/');
    });
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

// @spec FORM-GUARD-004, AUTH-END-001
describe('signing out with a dirty form', () => {
  async function chooseSignOut(user: ReturnType<typeof settingsWithForm>['user']) {
    await user.click(screen.getByRole('button', { name: 'ed@example.com' }));
    await user.click(screen.getByRole('button', { name: 'Sign out' }));
  }

  it('asks first, and Stay cancels the sign-out', async () => {
    const { user, signOutFromCognito, location } = settingsWithForm();
    await makeDirty(user);

    await chooseSignOut(user);
    const dialog = await screen.findByRole('alertdialog', { name: 'Discard unsaved changes?' });
    await user.click(within(dialog).getByRole('button', { name: 'Stay' }));

    expect(signOutFromCognito).not.toHaveBeenCalled();
    expect(location()).toBe(SETTINGS);
    expect(screen.getByLabelText('Name')).toHaveValue('Payments');
  });

  it('Discard signs out without asking again', async () => {
    const { user, signOutFromCognito, clearDrafts, location } = settingsWithForm();
    await makeDirty(user);

    await chooseSignOut(user);
    await user.click(await screen.findByRole('button', { name: 'Discard' }));

    await waitFor(() => {
      expect(location()).toBe('/');
    });
    expect(signOutFromCognito).toHaveBeenCalledOnce();
    expect(clearDrafts).toHaveBeenCalledOnce();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('signs out at once when nothing is dirty', async () => {
    const { user, signOutFromCognito } = settingsWithForm();
    await screen.findByLabelText('Name');

    await chooseSignOut(user);

    await waitFor(() => {
      expect(signOutFromCognito).toHaveBeenCalledOnce();
    });
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});
