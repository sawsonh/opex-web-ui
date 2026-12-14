import { describe, expect, it } from 'vitest';
import { noticeIn, routerTarget } from './routerNavigation';

// @spec SHELL-ROUTE-005, AUTH-END-003, AUTH-END-004
describe('routerTarget', () => {
  it('goes to the path with no state when there is nothing to say', () => {
    expect(routerTarget({ to: '/' })).toEqual({ to: '/', state: null });
  });

  it('carries a notice in history state, so a reload drops it', () => {
    expect(routerTarget({ to: '/demo', notice: 'That demo is no longer available' })).toEqual({
      to: '/demo',
      state: { notice: 'That demo is no longer available' },
    });
  });

  it('carries return-to in the returnTo query parameter, encoded', () => {
    expect(
      routerTarget({
        to: '/sign-in',
        notice: 'Your session has ended. Sign in again.',
        returnTo: '/t/aaaaaaaaaaaaaaaaaaaaaaaa/code-quality?range=last-7-days&x=1#top',
      }),
    ).toEqual({
      to: '/sign-in?returnTo=%2Ft%2Faaaaaaaaaaaaaaaaaaaaaaaa%2Fcode-quality%3Frange%3Dlast-7-days%26x%3D1%23top',
      state: { notice: 'Your session has ended. Sign in again.' },
    });
  });
});

describe('noticeIn', () => {
  it('reads a notice from history state', () => {
    expect(noticeIn({ notice: 'That demo is no longer available' })).toBe(
      'That demo is no longer available',
    );
  });

  it.each([null, undefined, 'text', { notice: 42 }, {}])('reads nothing from %j', (state) => {
    expect(noticeIn(state)).toBeUndefined();
  });
});
