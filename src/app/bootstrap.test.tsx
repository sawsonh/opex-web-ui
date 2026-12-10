import { screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeJwt } from '../test/jwt';
import { bootstrap, type Started } from './bootstrap';

const editorToken = fakeJwt({
  sub: 'dev-editor',
  email: 'ed@example.com',
  'cognito:groups': ['opex-editor', 'tenant-aaaaaaaaaaaaaaaaaaaaaaaa'],
});

const LOCAL_ENV = {
  VITE_PROFILE: 'LOCAL',
  VITE_LOCAL_IDENTITIES: JSON.stringify([{ label: 'Editor', pool: 'main', token: editorToken }]),
};

const QA_ENV = {
  VITE_PROFILE: 'QA',
  VITE_COGNITO_REGION: 'eu-west-1',
  VITE_MAIN_USER_POOL_ID: 'eu-west-1_MainPool1',
  VITE_MAIN_USER_POOL_CLIENT_ID: 'mainclient1',
  VITE_ADMIN_USER_POOL_ID: 'eu-west-1_AdminPool2',
  VITE_ADMIN_USER_POOL_CLIENT_ID: 'adminclient2',
};

let container: HTMLElement;
let started: Started | undefined;
const fetchSpy = vi.fn(() => Promise.resolve(Response.json({ items: [] })));

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  window.sessionStorage.clear();
  container = document.createElement('div');
  document.body.append(container);
  vi.stubGlobal('fetch', fetchSpy);
});

afterEach(() => {
  started?.stop();
  started = undefined;
  container.remove();
  fetchSpy.mockClear();
  vi.unstubAllGlobals();
});

// @spec CFG-011
describe('startup with an invalid configuration', () => {
  it('shows the misconfiguration page and starts nothing else', async () => {
    const channels = vi.fn();
    vi.stubGlobal('BroadcastChannel', channels);
    started = await bootstrap({ VITE_PROFILE: 'STAGING' }, container);

    expect(screen.getByRole('heading', { name: 'This deployment is misconfigured' })).toBeVisible();
    expect(container).not.toHaveTextContent('VITE_PROFILE');
    expect(channels).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

// @spec SHELL-COMP-001, CFG-010, AUTH-TAB-005
describe('startup with a valid configuration', () => {
  it('shows a neutral loading state until the session has settled, then the landing page', async () => {
    started = await bootstrap(LOCAL_ENV, container);

    expect(screen.getByRole('status')).toHaveTextContent('Loading OpEx');
    expect(screen.queryByRole('link', { name: 'View demo' })).not.toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'View demo' })).toBeVisible();
    expect(screen.queryByRole('status', { name: /Loading/ })).not.toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('passes the parsed configuration to the shell', async () => {
    started = await bootstrap(QA_ENV, container);
    const banner = await screen.findByRole('banner');
    expect(banner).toHaveTextContent('QA');
  });

  it('restores a session this tab already holds and sends the user home', async () => {
    window.sessionStorage.setItem('opex:session:label', 'Editor');
    window.sessionStorage.setItem('opex:session:pool', 'main');
    window.sessionStorage.setItem('opex:session:token', editorToken);
    started = await bootstrap(LOCAL_ENV, container);

    await waitFor(() => {
      expect(window.location.pathname).toMatch(/^\/t\/aaaaaaaaaaaaaaaaaaaaaaaa/);
    });
  });
});
