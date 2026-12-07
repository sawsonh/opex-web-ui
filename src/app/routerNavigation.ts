import type { Navigation } from '../platform/auth/tabSession';

export interface RouterTarget {
  readonly to: string;
  readonly state: { readonly notice: string } | null;
}

export function routerTarget(_navigation: Navigation): RouterTarget {
  throw new Error('Not implemented');
}

export function noticeIn(_state: unknown): string | undefined {
  throw new Error('Not implemented');
}
