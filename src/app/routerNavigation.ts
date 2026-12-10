import type { Navigation } from '../platform/auth/tabSession';

export interface RouterTarget {
  readonly to: string;
  readonly state: { readonly notice: string } | null;
}

/**
 * Translates navigation requested by Auth & Session for the router: return-to in the
 * `returnTo` query parameter (kept on reload), the notice in history state (dropped on reload).
 */
// @spec SHELL-ROUTE-005
export function routerTarget(navigation: Navigation): RouterTarget {
  const query =
    navigation.returnTo === undefined
      ? ''
      : `?${new URLSearchParams({ returnTo: navigation.returnTo }).toString()}`;
  return {
    to: `${navigation.to}${query}`,
    state: navigation.notice === undefined ? null : { notice: navigation.notice },
  };
}

export function noticeIn(state: unknown): string | undefined {
  if (typeof state !== 'object' || state === null || !('notice' in state)) return undefined;
  return typeof state.notice === 'string' ? state.notice : undefined;
}
