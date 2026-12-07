import type { PageDescriptor } from '../areaDescriptor';

/** Auth & Session's pages, each loaded when first opened. */
export const SIGN_IN_PAGES: readonly PageDescriptor[] = [
  { path: '/sign-in', title: 'Sign in', requires: 'any', load: () => import('./SignInPage') },
  {
    path: '/admin/sign-in',
    title: 'Administrator sign in',
    requires: 'any',
    load: () => import('./SignInPage'),
  },
  {
    path: '/sign-in/forgot',
    title: 'Reset your password',
    requires: 'any',
    load: () => import('./ForgotPasswordPage'),
  },
  {
    path: '/admin/sign-in/forgot',
    title: 'Reset your password',
    requires: 'any',
    load: () => import('./ForgotPasswordPage'),
  },
  {
    path: '/account/password',
    title: 'Change password',
    requires: 'signedIn',
    load: () => import('./ChangePasswordPage'),
  },
];
