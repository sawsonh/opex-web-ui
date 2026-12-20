import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BLANK, apiError, renderForm, type TeamSettings } from '../../test/renderForm';
import { FailureDetailProvider } from '../ui/FailureDetail';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  let reject: (error: unknown) => void = () => undefined;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const save = () => screen.getByRole('button', { name: 'Save' });

// @spec FORM-VAL-001, FORM-VAL-002
describe('client validation', () => {
  it('shows the errors, sends nothing, and focuses the summary', async () => {
    const { user, submit } = renderForm();

    await user.click(save());

    expect(submit).not.toHaveBeenCalled();
    const summary = await screen.findByRole('region', { name: 'Check the following' });
    expect(summary).toHaveFocus();
    const link = within(summary).getByRole('link', { name: 'Enter a name' });
    expect(link).toHaveAttribute('href', '#team-settings-name');
    expect(screen.getByLabelText('Name')).toHaveAttribute('id', 'team-settings-name');
  });

  it('sends the values once they are valid', async () => {
    const { user, submit } = renderForm();
    await user.type(screen.getByLabelText('Name'), 'Payments');
    await user.click(save());

    await waitFor(() => {
      expect(submit).toHaveBeenCalledWith({ ...BLANK, name: 'Payments' });
    });
  });
});

// @spec FORM-VAL-003
describe('field accessibility', () => {
  it('labels each input and links its description and error', async () => {
    const { user } = renderForm();
    const name = screen.getByLabelText('Name');
    const describedBy = () => (name.getAttribute('aria-describedby') ?? '').split(' ');

    expect(name).toHaveAccessibleDescription('Shown to your team');
    expect(name).not.toHaveAttribute('aria-invalid', 'true');

    await user.click(save());
    await waitFor(() => {
      expect(name).toHaveAttribute('aria-invalid', 'true');
    });
    expect(describedBy()).toHaveLength(2);
    expect(name).toHaveAccessibleDescription('Shown to your team Enter a name');

    await user.type(name, 'Payments');
    await waitFor(() => {
      expect(name).not.toHaveAttribute('aria-invalid', 'true');
    });
  });
});

// @spec FORM-SAVE-001, FORM-SAVE-003
describe('a save in flight', () => {
  it('disables submit, shows Saving…, and sends one submission', async () => {
    const pending = deferred<TeamSettings>();
    const { user, submit } = renderForm({ options: { submit: () => pending.promise } });
    await user.type(screen.getByLabelText('Name'), 'Payments');

    await user.dblClick(save());

    expect(await screen.findByRole('status')).toHaveTextContent('Saving…');
    expect(save()).toBeDisabled();
    expect(submit).toHaveBeenCalledOnce();
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();

    act(() => {
      pending.resolve({ ...BLANK, name: 'Payments' });
    });
    expect(await screen.findByText('Saved')).toBeVisible();
  });
});

// @spec FORM-SAVE-002
describe('a confirmed save', () => {
  it('shows the API’s record and announces Saved politely', async () => {
    const { user } = renderForm({
      options: {
        submit: (values) => Promise.resolve({ ...values, name: values.name.trim().toUpperCase() }),
      },
    });
    await user.type(screen.getByLabelText('Name'), '  payments ');
    await user.click(save());

    const status = await screen.findByRole('status');
    await waitFor(() => {
      expect(status).toHaveTextContent('Saved');
    });
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByLabelText('Name')).toHaveValue('PAYMENTS');
  });
});

async function fillAndSave(user: ReturnType<typeof userEvent.setup>, name = 'Payments') {
  await user.type(screen.getByLabelText('Name'), name);
  await user.type(screen.getByLabelText('Description'), 'Team A');
  await user.click(save());
}

// @spec FORM-SAVE-004
describe('a save the API rejects as invalid', () => {
  it('keeps the values, places field errors, and summarizes the rest', async () => {
    const { user } = renderForm({
      options: {
        submit: () =>
          Promise.reject(
            apiError('validation', {
              fieldErrors: { displayName: ['Already used'], quota: ['Too many teams'] },
            }),
          ),
        fieldPathForApiError: (field) => (field === 'displayName' ? 'name' : undefined),
      },
    });
    await fillAndSave(user);

    const summary = await screen.findByRole('region', { name: 'Check the following' });
    expect(within(summary).getByRole('link', { name: 'Already used' })).toHaveAttribute(
      'href',
      '#team-settings-name',
    );
    expect(within(summary).getByText('Too many teams')).toBeVisible();
    expect(within(summary).queryByRole('link', { name: 'Too many teams' })).toBeNull();
    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription(
      'Shown to your team Already used',
    );
    expect(screen.getByLabelText('Name')).toHaveValue('Payments');
    expect(screen.getByLabelText('Description')).toHaveValue('Team A');
    expect(summary).toHaveFocus();
  });
});

// @spec FORM-SAVE-005, FORM-SAVE-009
describe('a save that conflicts', () => {
  const latest: TeamSettings = { ...BLANK, name: 'Renamed elsewhere', description: 'Theirs' };

  it('keeps the values and replaces them only when the user confirms', async () => {
    const loadLatest = vi.fn(() => Promise.resolve(latest));
    const { user } = renderForm({
      options: { submit: () => Promise.reject(apiError('conflict')), loadLatest },
    });
    await fillAndSave(user);

    expect(await screen.findByRole('alert')).toHaveTextContent('This changed since you opened it.');
    expect(screen.getByLabelText('Name')).toHaveValue('Payments');

    await user.click(screen.getByRole('button', { name: 'Load latest version' }));
    const dialog = screen.getByRole('alertdialog', {
      name: 'Replace your changes with the latest version?',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(loadLatest).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Name')).toHaveValue('Payments');

    await user.click(screen.getByRole('button', { name: 'Load latest version' }));
    await user.click(screen.getByRole('button', { name: 'Replace' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Name')).toHaveValue('Renamed elsewhere');
    });
    expect(screen.getByLabelText('Description')).toHaveValue('Theirs');
  });

  it('offers no Load latest version without a way to load it', async () => {
    const { user } = renderForm({
      options: { submit: () => Promise.reject(apiError('conflict')) },
    });
    await fillAndSave(user);

    expect(await screen.findByRole('alert')).toHaveTextContent('This changed since you opened it.');
    expect(screen.queryByRole('button', { name: 'Load latest version' })).toBeNull();
  });

  // @spec FORM-SAVE-010
  it('keeps the values and shows the failure when the latest version fails to load', async () => {
    const { user } = renderForm({
      options: {
        submit: () => Promise.reject(apiError('conflict')),
        loadLatest: () => Promise.reject(apiError('network')),
      },
    });
    await fillAndSave(user);
    await user.click(await screen.findByRole('button', { name: 'Load latest version' }));
    await user.click(screen.getByRole('button', { name: 'Replace' }));

    expect(await screen.findByText("Couldn't reach OpEx")).toBeVisible();
    expect(screen.getByLabelText('Name')).toHaveValue('Payments');
  });
});

// @spec FORM-SAVE-006
describe('a save that fails', () => {
  it.each([
    ['network', "Couldn't reach OpEx"],
    ['server', "OpEx couldn't save this"],
  ] as const)('on %s keeps the values and retries with the current ones', async (kind, text) => {
    const submit = vi
      .fn<(values: TeamSettings) => Promise<TeamSettings>>()
      .mockRejectedValueOnce(apiError(kind))
      .mockImplementation((values) => Promise.resolve(values));
    const { user } = renderForm({ options: { submit } });
    await fillAndSave(user);

    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(screen.getByLabelText('Name')).toHaveValue('Payments');

    await user.type(screen.getByLabelText('Name'), ' team');
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => {
      expect(submit).toHaveBeenLastCalledWith({
        ...BLANK,
        name: 'Payments team',
        description: 'Team A',
      });
    });
    expect(await screen.findByText('Saved')).toBeVisible();
  });
});

// @spec FORM-SAVE-007
describe('a save that is rate limited', () => {
  it('names the wait and disables Retry until it has passed', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { submit } = renderForm({
      options: { submit: () => Promise.reject(apiError('rateLimited', { retryAfterSeconds: 30 })) },
    });
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    await fillAndSave(user);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many requests — try again in 30 seconds',
    );
    expect(screen.getByRole('button', { name: 'Retry' })).toBeDisabled();
    expect(screen.getByLabelText('Name')).toHaveValue('Payments');

    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled();
    });
    expect(submit).toHaveBeenCalledOnce();
  });

  it('rounds a longer wait up to whole minutes', async () => {
    const { user } = renderForm({
      options: { submit: () => Promise.reject(apiError('rateLimited', { retryAfterSeconds: 90 })) },
    });
    await fillAndSave(user);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many requests — try again in 2 minutes',
    );
  });

  it('says to try later when the wait is unknown', async () => {
    const { user } = renderForm({
      options: { submit: () => Promise.reject(apiError('rateLimited')) },
    });
    await fillAndSave(user);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many requests — try again later',
    );
    expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled();
  });
});

// @spec FORM-SAVE-008
describe('a save that is forbidden', () => {
  it('keeps the values and offers no retry', async () => {
    const { user } = renderForm({
      options: { submit: () => Promise.reject(apiError('forbidden')) },
    });
    await fillAndSave(user);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Your account isn't permitted to do this",
    );
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
    expect(screen.getByLabelText('Name')).toHaveValue('Payments');
  });
});

// @spec FORM-SAVE-011
describe('a save that fails unexpectedly', () => {
  it('says something went wrong, offers no retry, and logs the kind once', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { user } = renderForm({
      options: { submit: () => Promise.reject(apiError('notFound', { detail: 'secret' })) },
    });
    await fillAndSave(user);

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong.');
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
    expect(log).toHaveBeenCalledOnce();
    expect(String(log.mock.calls[0]?.[0])).toContain('notFound');
    expect(JSON.stringify(log.mock.calls)).not.toContain('Payments');
  });

  it.each(['aborted', 'unauthorized'] as const)('shows nothing for %s', async (kind) => {
    const { user } = renderForm({ options: { submit: () => Promise.reject(apiError(kind)) } });
    await fillAndSave(user);

    await waitFor(() => {
      expect(save()).toBeEnabled();
    });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByLabelText('Name')).toHaveValue('Payments');
  });
});

// @spec FORM-SAVE-013
describe('a failed save, traced', () => {
  const REQUEST = { method: 'PUT', path: '/v1/tenants/64656d6f0000000000000001/team' };

  it.each([
    ['server', { status: 500 }, "OpEx couldn't save this"],
    ['network', { timedOut: false }, "Couldn't reach OpEx"],
    ['notFound', {}, 'Something went wrong.'],
  ] as const)('shows the reference of a %s failure', async (kind, extra, message) => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { user } = renderForm({
      options: {
        submit: () =>
          Promise.reject(apiError(kind, { ...extra, reference: 'ref-1', request: REQUEST })),
      },
    });
    await fillAndSave(user);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(message);
    expect(within(alert).getByText('Reference: ref-1')).toBeVisible();
    expect(within(alert).queryByText(/PUT \/v1/)).toBeNull();
  });

  it('shows the request line while the failure detail is enabled', async () => {
    const { user } = renderForm({
      options: {
        submit: () =>
          Promise.reject(
            apiError('server', {
              status: 500,
              reference: 'ref-2',
              request: { ...REQUEST, status: 500 },
            }),
          ),
      },
      wrap: (form) => <FailureDetailProvider value={true}>{form}</FailureDetailProvider>,
    });
    await fillAndSave(user);

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('Reference: ref-2')).toBeVisible();
    expect(
      within(alert).getByText('PUT /v1/tenants/64656d6f0000000000000001/team → 500'),
    ).toBeVisible();
  });

  it('logs a defect with its kind and reference only', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { user } = renderForm({
      options: {
        submit: () =>
          Promise.reject(
            apiError('notFound', { reference: 'ref-3', request: { ...REQUEST, status: 404 } }),
          ),
      },
    });
    await fillAndSave(user);

    await screen.findByRole('alert');
    expect(log).toHaveBeenCalledOnce();
    expect(String(log.mock.calls[0]?.[0])).toContain('ref-3');
    expect(JSON.stringify(log.mock.calls)).not.toContain('/v1/');
  });
});

// @spec FORM-LIMIT-002, FORM-LIMIT-003, FORM-LIMIT-004
describe('a length-limited field', () => {
  it('shows a counter from 80% of the limit', async () => {
    const { user } = renderForm();
    const description = screen.getByLabelText('Description');

    await user.type(description, '1234567');
    expect(screen.queryByText('7 / 10')).toBeNull();
    await user.type(description, '8');
    expect(screen.getByText('8 / 10')).toBeVisible();
  });

  it('counts emoji as one character each', async () => {
    const { user } = renderForm();
    await user.click(screen.getByLabelText('Description'));
    await user.paste('😀😀😀😀😀😀😀😀');
    expect(screen.getByText('8 / 10')).toBeVisible();
  });

  it('keeps pasted text over the limit, says by how much, and blocks submission', async () => {
    const { user, submit } = renderForm();
    const description = screen.getByLabelText('Description');
    expect(description).not.toHaveAttribute('maxlength');

    await user.type(screen.getByLabelText('Name'), 'Payments');
    await user.click(description);
    await user.paste('123456789012345');

    expect(description).toHaveValue('123456789012345');
    expect(await screen.findByText('5 characters over the limit')).toBeVisible();
    await user.click(save());
    expect(submit).not.toHaveBeenCalled();
  });
});

// @spec FORM-LIMIT-005, FORM-LIMIT-006
describe('a count-limited multi-select', () => {
  it('counts the selection and disables the rest at the limit', async () => {
    const { user } = renderForm();
    const group = screen.getByRole('group', { name: 'Repositories' });

    expect(within(group).getByText('0 of 2 selected')).toBeVisible();
    await user.click(within(group).getByRole('checkbox', { name: 'api' }));
    await user.click(within(group).getByRole('checkbox', { name: 'web' }));

    expect(within(group).getByText('2 of 2 selected')).toBeVisible();
    const worker = within(group).getByRole('checkbox', { name: 'worker' });
    expect(worker).toBeDisabled();
    expect(worker).toHaveAccessibleDescription('You can select up to 2 repositories');

    await user.click(within(group).getByRole('checkbox', { name: 'api' }));
    expect(within(group).getByRole('checkbox', { name: 'api' })).not.toBeChecked();
    expect(worker).toBeEnabled();
    expect(within(group).getByText('1 of 2 selected')).toBeVisible();
  });
});

// @spec FORM-GUARD-002
describe('leaving the page', () => {
  function unload(): Event {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event;
  }

  it('asks the browser to confirm only while the form is dirty', async () => {
    const { user } = renderForm();
    expect(unload().defaultPrevented).toBe(false);

    await user.type(screen.getByLabelText('Name'), 'Payments');
    expect(unload().defaultPrevented).toBe(true);

    await user.click(save());
    await screen.findByText('Saved');
    expect(unload().defaultPrevented).toBe(false);
  });
});

// @spec FORM-GUARD-001
describe('registration for the shell’s guard', () => {
  it('reports dirtiness and can be discarded', async () => {
    const { user, unsavedChanges } = renderForm();
    expect(unsavedChanges.anyDirty()).toBe(false);

    await user.type(screen.getByLabelText('Name'), 'Payments');
    expect(unsavedChanges.anyDirty()).toBe(true);

    act(() => {
      unsavedChanges.discardAll();
    });
    expect(unsavedChanges.anyDirty()).toBe(false);
  });
});
