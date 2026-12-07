import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ADMIN, TENANT_A, editor, fakeLocalGateway, renderShell } from '../../test/renderShell';
import { SIGN_IN_PAGES } from './signInPages';

function localAt(path: string, signedInAs?: ReturnType<typeof editor>) {
  const local = fakeLocalGateway({ Editor: editor(), Administrator: ADMIN });
  const shell = renderShell({
    path,
    pages: SIGN_IN_PAGES,
    signIn: local.loaded,
    profile: 'LOCAL',
    ...(signedInAs ? { user: signedInAs } : {}),
  });
  return { ...shell, signInAs: local.signInAs };
}

// @spec AUTH-LOCAL-001
describe('the LOCAL sign-in page', () => {
  it.each(['/sign-in', '/admin/sign-in'])(
    'on %s lists every development identity in place of the form',
    async (path) => {
      localAt(path);

      expect(await screen.findByRole('button', { name: 'Sign in as Editor' })).toBeVisible();
      expect(screen.getByRole('button', { name: 'Sign in as Administrator' })).toBeVisible();
      expect(screen.queryByLabelText('Email')).not.toBeInTheDocument();
      expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
    },
  );

  it('starts a session as the chosen identity and goes home', async () => {
    const { user, signInAs, location } = localAt('/sign-in');

    await user.click(await screen.findByRole('button', { name: 'Sign in as Editor' }));

    expect(signInAs).toHaveBeenCalledWith('Editor');
    await waitFor(() => {
      expect(location()).toMatch(new RegExp(`^/t/${TENANT_A}`));
    });
  });

  it('follows a safe return-to path', async () => {
    const { user, location } = localAt('/admin/sign-in?returnTo=%2Fadmin%2Ftenants');

    await user.click(await screen.findByRole('button', { name: 'Sign in as Administrator' }));

    await waitFor(() => {
      expect(location()).toBe('/admin/tenants');
    });
  });
});

// @spec AUTH-LOCAL-002
describe('password self-service in LOCAL', () => {
  it('has no Forgot password link', async () => {
    localAt('/sign-in');
    await screen.findByRole('button', { name: 'Sign in as Editor' });
    expect(screen.queryByRole('link', { name: 'Forgot password' })).not.toBeInTheDocument();
  });

  it.each(['/sign-in/forgot', '/admin/sign-in/forgot'])('shows not found at %s', async (path) => {
    localAt(path);
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeVisible();
  });

  it('shows not found at /account/password, even signed in', async () => {
    localAt('/account/password', editor());
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeVisible();
  });
});
