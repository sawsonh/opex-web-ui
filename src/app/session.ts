import type { Viewer } from '../platform/auth/capabilities';
import type { UserContext } from '../platform/auth/userContext';
import { useShell } from './shellContext';

/** The signed-in user, or `null` in the `none` and `demo` states. */
export function signedInUser(viewer: Viewer): UserContext | null {
  return viewer !== null && 'role' in viewer ? viewer : null;
}

export function useViewer(): Viewer {
  return useShell().session.viewer();
}

/** The sign-in page for a route, with the route as return-to. */
// @spec SHELL-ROUTE-005
export function signInFor(pathAndSearch: string): string {
  const page = pathAndSearch.startsWith('/admin/') ? '/admin/sign-in' : '/sign-in';
  return `${page}?${new URLSearchParams({ returnTo: pathAndSearch }).toString()}`;
}
