import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthError } from '../../platform/auth/authError';
import { ADMIN, editor, fakeAuthGateway, renderShell } from '../../test/renderShell';
import { SIGN_IN_PAGES } from './signInPages';

function pageAt(path: string, gateway = fakeAuthGateway(), signedInAs?: ReturnType<typeof editor>) {
  const shell = renderShell({
    path,
    pages: SIGN_IN_PAGES,
    signIn: { kind: 'cognito', gateway },
    ...(signedInAs ? { user: signedInAs } : {}),
  });
  return { ...shell, gateway };
}

afterEach(() => {
  vi.useRealTimers();
});

async function requestCode(user: ReturnType<typeof userEvent.setup>, email = 'ed@example.com') {
  await user.type(await screen.findByLabelText('Email'), email);
  await user.click(screen.getByRole('button', { name: 'Send code' }));
}

async function resetWith(user: ReturnType<typeof userEvent.setup>, code: string) {
  await user.type(await screen.findByLabelText('Code'), code);
  await user.type(screen.getByLabelText('New password'), 'a much better one');
  await user.click(screen.getByRole('button', { name: 'Reset password' }));
}

// @spec AUTH-PWD-001, AUTH-PWD-005, AUTH-SIGNIN-018
describe('Forgot password', () => {
  it.each([
    ['/sign-in/forgot', 'main', '/sign-in'],
    ['/admin/sign-in/forgot', 'admin', '/admin/sign-in'],
  ] as const)(
    'on %s resets the %s pool’s password, then links to sign in',
    async (path, pool, signIn) => {
      const gateway = fakeAuthGateway({
        requestPasswordReset: vi.fn(() => Promise.resolve()),
        confirmPasswordReset: vi.fn(() => Promise.resolve()),
      });
      const { user } = pageAt(path, gateway);

      await requestCode(user, ' ed@example.com ');
      expect(gateway.requestPasswordReset).toHaveBeenCalledWith(pool, 'ed@example.com');

      const code = await screen.findByLabelText('Code');
      expect(code).toHaveAttribute('autocomplete', 'one-time-code');
      expect(screen.getByLabelText('New password')).toHaveAttribute('autocomplete', 'new-password');
      await resetWith(user, '246810');

      expect(gateway.confirmPasswordReset).toHaveBeenCalledWith(
        pool,
        'ed@example.com',
        '246810',
        'a much better one',
      );
      expect(await screen.findByText('Your password has been reset.')).toBeVisible();
      expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', signIn);
    },
  );

  // @spec AUTH-SIGNIN-009
  it('keeps the user on the code step when the code is wrong', async () => {
    const gateway = fakeAuthGateway({
      requestPasswordReset: vi.fn(() => Promise.resolve()),
      confirmPasswordReset: vi.fn(() => Promise.reject(new AuthError('invalidCode'))),
    });
    const { user } = pageAt('/sign-in/forgot', gateway);
    await requestCode(user);
    await resetWith(user, '000000');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'That code is not valid. Try again.',
    );
    expect(screen.getByLabelText('Code')).toBeVisible();
  });

  // @spec AUTH-SIGNIN-010
  it('shows the pool’s policy message for a weak new password', async () => {
    const gateway = fakeAuthGateway({
      requestPasswordReset: vi.fn(() => Promise.resolve()),
      confirmPasswordReset: vi.fn(() =>
        Promise.reject(new AuthError('passwordPolicy', 'Password not long enough')),
      ),
    });
    const { user } = pageAt('/sign-in/forgot', gateway);
    await requestCode(user);
    await resetWith(user, '246810');

    expect(await screen.findByRole('alert')).toHaveTextContent('Password not long enough');
  });

  // @spec AUTH-SIGNIN-008
  it('disables the button with a countdown when Cognito throttles', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const gateway = fakeAuthGateway({
      requestPasswordReset: vi.fn(() => Promise.reject(new AuthError('tooManyAttempts'))),
    });
    pageAt('/sign-in/forgot', gateway);
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    await requestCode(user);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many attempts. Try again in 30 seconds.',
    );
    expect(screen.getByRole('button', { name: 'Send code' })).toBeDisabled();
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(screen.getByRole('button', { name: 'Send code' })).toBeEnabled();
  });

  // @spec AUTH-SIGNIN-016
  it('keeps the email when Cognito cannot be reached', async () => {
    const gateway = fakeAuthGateway({
      requestPasswordReset: vi.fn(() => Promise.reject(new AuthError('network'))),
    });
    const { user } = pageAt('/sign-in/forgot', gateway);
    await requestCode(user);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Can't reach the sign-in service. Try again.",
    );
    expect(screen.getByLabelText('Email')).toHaveValue('ed@example.com');
  });
});

async function changePassword(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText('Current password'), 'old one');
  await user.type(screen.getByLabelText('New password'), 'a much better one');
  await user.click(screen.getByRole('button', { name: 'Change password' }));
}

// @spec AUTH-PWD-002, AUTH-PWD-006, AUTH-PWD-003
describe('/account/password', () => {
  it.each([
    ['an editor', editor()],
    ['the administrator', ADMIN],
  ])('lets %s change their password', async (_who, signedIn) => {
    const gateway = fakeAuthGateway({ changePassword: vi.fn(() => Promise.resolve()) });
    const { user } = pageAt('/account/password', gateway, signedIn);

    expect(await screen.findByLabelText('Current password')).toHaveAttribute(
      'autocomplete',
      'current-password',
    );
    expect(screen.getByLabelText('New password')).toHaveAttribute('autocomplete', 'new-password');
    await changePassword(user);

    expect(gateway.changePassword).toHaveBeenCalledWith('old one', 'a much better one');
    expect(await screen.findByText('Your password has been changed.')).toBeVisible();
  });

  it('says when the current password is wrong', async () => {
    const gateway = fakeAuthGateway({
      changePassword: vi.fn(() => Promise.reject(new AuthError('invalidCredentials'))),
    });
    const { user } = pageAt('/account/password', gateway, editor());
    await changePassword(user);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your current password is incorrect',
    );
  });

  // @spec AUTH-SIGNIN-010
  it('shows the pool’s policy message for a weak new password', async () => {
    const gateway = fakeAuthGateway({
      changePassword: vi.fn(() =>
        Promise.reject(new AuthError('passwordPolicy', 'Password must have numeric characters')),
      ),
    });
    const { user } = pageAt('/account/password', gateway, editor());
    await changePassword(user);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Password must have numeric characters',
    );
  });

  it('sends a visitor who is not signed in to sign in first', async () => {
    const { location } = pageAt('/account/password');
    await waitFor(() => {
      expect(location()).toBe('/sign-in?returnTo=%2Faccount%2Fpassword');
    });
  });
});
