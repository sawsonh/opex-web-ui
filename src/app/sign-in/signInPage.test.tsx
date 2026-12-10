import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthError } from '../../platform/auth/authError';
import type { SignInStep } from '../../platform/auth/cognitoGateway';
import {
  ADMIN,
  TENANT_A,
  TENANT_B,
  editor,
  fakeAuthGateway,
  renderShell,
} from '../../test/renderShell';
import { SIGN_IN_PAGES } from './signInPages';

const OTPAUTH = 'otpauth://totp/OpEx:admin%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=OpEx';

function done(user = editor()): Promise<SignInStep> {
  return Promise.resolve({ step: 'done', user });
}

function signInAt(path: string, gateway = fakeAuthGateway(), user?: ReturnType<typeof editor>) {
  const shell = renderShell({
    path,
    pages: SIGN_IN_PAGES,
    signIn: { kind: 'cognito', gateway },
    ...(user ? { user } : {}),
  });
  return { ...shell, gateway };
}

async function submitCredentials(
  user: ReturnType<typeof userEvent.setup>,
  email = 'ed@example.com',
  password = 'correct horse',
) {
  await user.type(await screen.findByLabelText('Email'), email);
  await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
}

afterEach(() => {
  vi.useRealTimers();
});

// @spec AUTH-SIGNIN-001, AUTH-SIGNIN-018
describe('signing in on /sign-in', () => {
  it('signs in to the main pool with the trimmed email and goes home', async () => {
    const gateway = fakeAuthGateway({ signIn: vi.fn(() => done()) });
    const { user, location } = signInAt('/sign-in', gateway);

    await submitCredentials(user, '  ed@example.com ');

    expect(gateway.signIn).toHaveBeenCalledWith('main', 'ed@example.com', 'correct horse');
    await waitFor(() => {
      expect(location()).toMatch(new RegExp(`^/t/${TENANT_A}`));
    });
    expect(screen.getByRole('button', { name: 'ed@example.com' })).toBeVisible();
  });
});

// @spec AUTH-SIGNIN-002
describe('signing in on /admin/sign-in', () => {
  it('signs in to the admin pool', async () => {
    const gateway = fakeAuthGateway({ signIn: vi.fn(() => done(ADMIN)) });
    const { user } = signInAt('/admin/sign-in', gateway);

    await submitCredentials(user, 'admin@example.com');

    expect(gateway.signIn).toHaveBeenCalledWith('admin', 'admin@example.com', 'correct horse');
    expect(await screen.findByRole('button', { name: 'admin@example.com' })).toBeVisible();
  });
});

// @spec AUTH-SIGNIN-003, AUTH-PWD-003
describe('the new-password step', () => {
  it('asks for a new password and completes the challenge with it', async () => {
    const gateway = fakeAuthGateway({
      signIn: vi.fn(() => Promise.resolve<SignInStep>({ step: 'newPasswordRequired' })),
      completeNewPassword: vi.fn(() => done()),
    });
    const { user, location } = signInAt('/sign-in', gateway);
    await submitCredentials(user);

    const newPassword = await screen.findByLabelText('New password');
    expect(newPassword).toHaveAttribute('autocomplete', 'new-password');
    await user.type(newPassword, 'a much better one');
    await user.click(screen.getByRole('button', { name: 'Set password' }));

    expect(gateway.completeNewPassword).toHaveBeenCalledWith('a much better one');
    await waitFor(() => {
      expect(location()).toMatch(/^\/t\//);
    });
  });

  // @spec AUTH-SIGNIN-010
  it('shows the pool’s message when the new password breaks its policy', async () => {
    const gateway = fakeAuthGateway({
      signIn: vi.fn(() => Promise.resolve<SignInStep>({ step: 'newPasswordRequired' })),
      completeNewPassword: vi.fn(() =>
        Promise.reject(new AuthError('passwordPolicy', 'Password must have symbol characters')),
      ),
    });
    const { user } = signInAt('/sign-in', gateway);
    await submitCredentials(user);
    await user.type(await screen.findByLabelText('New password'), 'weak');
    await user.click(screen.getByRole('button', { name: 'Set password' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Password must have symbol characters',
    );
    expect(screen.getByLabelText('New password')).toBeVisible();
  });
});

// @spec AUTH-SIGNIN-004, AUTH-SIGNIN-006
describe('the authenticator setup step', () => {
  it('shows a QR code built in the browser and the secret, then verifies the first code', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const gateway = fakeAuthGateway({
      signIn: vi.fn(() =>
        Promise.resolve<SignInStep>({
          step: 'totpSetupRequired',
          secret: 'JBSWY3DPEHPK3PXP',
          otpauthUri: OTPAUTH,
        }),
      ),
      completeTotpSetup: vi.fn(() => done(ADMIN)),
    });
    const { user } = signInAt('/admin/sign-in', gateway);
    await submitCredentials(user, 'admin@example.com');

    const qr = await screen.findByRole('img', { name: 'QR code for your authenticator app' });
    expect(qr.tagName.toLowerCase()).toBe('svg');
    expect(qr.querySelector('path')).not.toBeNull();
    expect(screen.getByText('JBSWY3DPEHPK3PXP')).toBeVisible();
    expect(document.querySelector('img')).toBeNull();
    expect(document.body.innerHTML).not.toContain('otpauth');

    const code = screen.getByLabelText('Authenticator code');
    expect(code).toHaveAttribute('autocomplete', 'one-time-code');
    expect(code).toHaveAttribute('inputmode', 'numeric');
    await user.type(code, '123456');
    await user.click(screen.getByRole('button', { name: 'Verify' }));

    expect(gateway.completeTotpSetup).toHaveBeenCalledWith('123456');
    expect(await screen.findByRole('button', { name: 'admin@example.com' })).toBeVisible();
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

// @spec AUTH-SIGNIN-005
describe('the authenticator code step', () => {
  it('asks for a code and completes the challenge with it', async () => {
    const gateway = fakeAuthGateway({
      signIn: vi.fn(() => Promise.resolve<SignInStep>({ step: 'totpRequired' })),
      completeTotp: vi.fn(() => done(ADMIN)),
    });
    const { user } = signInAt('/admin/sign-in', gateway);
    await submitCredentials(user, 'admin@example.com');

    await user.type(await screen.findByLabelText('Authenticator code'), '654321');
    await user.click(screen.getByRole('button', { name: 'Verify' }));

    expect(gateway.completeTotp).toHaveBeenCalledWith('654321');
    expect(await screen.findByRole('button', { name: 'admin@example.com' })).toBeVisible();
  });

  // @spec AUTH-SIGNIN-009
  it('keeps the user on the code step when the code is wrong', async () => {
    const gateway = fakeAuthGateway({
      signIn: vi.fn(() => Promise.resolve<SignInStep>({ step: 'totpRequired' })),
      completeTotp: vi.fn(() => Promise.reject(new AuthError('invalidCode'))),
    });
    const { user } = signInAt('/admin/sign-in', gateway);
    await submitCredentials(user, 'admin@example.com');
    await user.type(await screen.findByLabelText('Authenticator code'), '000000');
    await user.click(screen.getByRole('button', { name: 'Verify' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'That code is not valid. Try again.',
    );
    expect(screen.getByLabelText('Authenticator code')).toBeVisible();
  });

  // @spec AUTH-SIGNIN-015
  it('starts again from the sign-in form when the challenge has expired', async () => {
    const gateway = fakeAuthGateway({
      signIn: vi.fn(() => Promise.resolve<SignInStep>({ step: 'totpRequired' })),
      completeTotp: vi.fn(() => Promise.reject(new AuthError('challengeExpired'))),
    });
    const { user } = signInAt('/admin/sign-in', gateway);
    await submitCredentials(user, 'admin@example.com');
    await user.type(await screen.findByLabelText('Authenticator code'), '123456');
    await user.click(screen.getByRole('button', { name: 'Verify' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Sign-in took too long. Start again.',
    );
    expect(screen.getByLabelText('Email')).toBeVisible();
    expect(screen.getByLabelText('Password')).toBeVisible();
    expect(screen.queryByLabelText('Authenticator code')).not.toBeInTheDocument();
  });
});

// @spec AUTH-SIGNIN-007
describe('a rejected sign-in', () => {
  it('shows one message whatever Cognito’s reason', async () => {
    const gateway = fakeAuthGateway({
      signIn: vi.fn(() => Promise.reject(new AuthError('invalidCredentials'))),
    });
    const { user } = signInAt('/sign-in', gateway);
    await submitCredentials(user);

    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect');
  });

  // @spec AUTH-SIGNIN-011
  it.each([
    ['/sign-in', '/sign-in/forgot'],
    ['/admin/sign-in', '/admin/sign-in/forgot'],
  ])('on %s, directs a user whose reset is required to Forgot password', async (path, forgot) => {
    const gateway = fakeAuthGateway({
      signIn: vi.fn(() => Promise.reject(new AuthError('passwordResetRequired'))),
    });
    const { user } = signInAt(path, gateway);
    await submitCredentials(user);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('You need to reset your password.');
    expect(
      Array.from(alert.querySelectorAll('a')).map((link) => link.getAttribute('href')),
    ).toEqual([forgot]);
  });

  // @spec AUTH-SIGNIN-016
  it('keeps the values entered when Cognito cannot be reached, and retries on submit', async () => {
    const signIn = vi
      .fn<() => Promise<SignInStep>>()
      .mockRejectedValueOnce(new AuthError('network'))
      .mockImplementationOnce(() => done());
    const gateway = fakeAuthGateway({ signIn });
    const { user, location } = signInAt('/sign-in', gateway);
    await submitCredentials(user);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Can't reach the sign-in service. Try again.",
    );
    expect(screen.getByLabelText('Email')).toHaveValue('ed@example.com');
    expect(screen.getByLabelText('Password')).toHaveValue('correct horse');

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => {
      expect(location()).toMatch(/^\/t\//);
    });
    expect(signIn).toHaveBeenCalledTimes(2);
  });

  // @spec AUTH-SIGNIN-008
  it('disables the button with a 30-second countdown when Cognito throttles', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const gateway = fakeAuthGateway({
      signIn: vi.fn(() => Promise.reject(new AuthError('tooManyAttempts'))),
    });
    signInAt('/sign-in', gateway);
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    await submitCredentials(user);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many attempts. Try again in 30 seconds.',
    );
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeDisabled();

    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Try again in 20 seconds.');
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeDisabled();

    act(() => {
      vi.advanceTimersByTime(20_000);
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });
});

// @spec AUTH-SIGNIN-017
describe('a sign-in in flight', () => {
  it('disables the submit button so a double click sends one attempt', async () => {
    let finish: (step: SignInStep) => void = () => undefined;
    const gateway = fakeAuthGateway({
      signIn: vi.fn(
        () =>
          new Promise<SignInStep>((resolve) => {
            finish = resolve;
          }),
      ),
    });
    const { user, location } = signInAt('/sign-in', gateway);
    await user.type(await screen.findByLabelText('Email'), 'ed@example.com');
    await user.type(screen.getByLabelText('Password'), 'correct horse');
    await user.dblClick(screen.getByRole('button', { name: 'Sign in' }));

    expect(screen.getByRole('button', { name: 'Sign in' })).toBeDisabled();
    expect(gateway.signIn).toHaveBeenCalledOnce();
    act(() => {
      finish({ step: 'done', user: editor() });
    });
    await waitFor(() => {
      expect(location()).toMatch(/^\/t\//);
    });
  });
});

// @spec AUTH-SIGNIN-012
describe('where sign-in leads', () => {
  it('replaces the sign-in page with a safe return-to path', async () => {
    const returnTo = `/t/${TENANT_B}/insights`;
    const gateway = fakeAuthGateway({ signIn: vi.fn(() => done()) });
    const { user, location, router } = signInAt(
      `/sign-in?${new URLSearchParams({ returnTo }).toString()}`,
      gateway,
    );
    await submitCredentials(user);

    await waitFor(() => {
      expect(location()).toBe(returnTo);
    });
    expect(router.state.historyAction).toBe('REPLACE');
  });

  it('goes home when the return-to path is not safe', async () => {
    const gateway = fakeAuthGateway({ signIn: vi.fn(() => done()) });
    const { user, location } = signInAt('/sign-in?returnTo=%2F%5Cevil.example.com', gateway);
    await submitCredentials(user);

    await waitFor(() => {
      expect(location()).toMatch(new RegExp(`^/t/${TENANT_A}`));
    });
  });
});

// @spec AUTH-SIGNIN-013
describe('a sign-in page opened while signed in', () => {
  it.each(['/sign-in', '/admin/sign-in'])(
    'on %s offers to go to OpEx or sign out',
    async (path) => {
      const { user, location, signOutFromCognito } = signInAt(path, fakeAuthGateway(), editor());

      expect(await screen.findByText("You're signed in as ed@example.com")).toBeVisible();
      expect(screen.queryByLabelText('Email')).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Go to OpEx' })).toHaveAttribute('href', '/');

      await user.click(screen.getByRole('button', { name: 'Sign out' }));
      expect(signOutFromCognito).toHaveBeenCalledOnce();
      await waitFor(() => {
        expect(location()).toBe('/');
      });
    },
  );
});

// @spec AUTH-SIGNIN-014, AUTH-PWD-003
describe('the sign-in form', () => {
  it('links to the access-request form and Forgot password, and offers no sign-up', async () => {
    signInAt('/sign-in');

    expect(await screen.findByRole('link', { name: 'Request access' })).toHaveAttribute(
      'href',
      '/request-access',
    );
    expect(screen.getByRole('link', { name: 'Forgot password' })).toHaveAttribute(
      'href',
      '/sign-in/forgot',
    );
    expect(document.body).not.toHaveTextContent(/sign up|create an account/i);
  });

  it('lets password managers fill and paste into its fields', async () => {
    const { user } = signInAt('/sign-in');
    const email = await screen.findByLabelText('Email');
    const password = screen.getByLabelText('Password');

    expect(email).toHaveAttribute('autocomplete', 'username');
    expect(password).toHaveAttribute('autocomplete', 'current-password');
    await user.click(password);
    await user.paste('pasted secret');
    expect(password).toHaveValue('pasted secret');
  });

  it('links the admin form to the admin pool’s Forgot password', async () => {
    signInAt('/admin/sign-in');
    expect(await screen.findByRole('link', { name: 'Forgot password' })).toHaveAttribute(
      'href',
      '/admin/sign-in/forgot',
    );
  });
});
