import { describe, expect, it } from 'vitest';
import { safeReturnTo } from './returnTo';

const ORIGIN = 'https://opex.example.com';

// @spec AUTH-SIGNIN-012
describe('safeReturnTo', () => {
  it.each([
    '/t/aaaaaaaaaaaaaaaaaaaaaaaa/code-quality',
    '/t/aaaaaaaaaaaaaaaaaaaaaaaa/code-quality?range=last-7-days',
    '/admin/tenants#new',
    '/',
  ])('accepts the same-origin path %s', (path) => {
    expect(safeReturnTo(path, ORIGIN)).toBe(path);
  });

  it.each([
    ['no value', null],
    ['an empty value', ''],
    ['a relative path', 't/aaaaaaaaaaaaaaaaaaaaaaaa'],
    ['a protocol-relative URL', '//evil.example.com/'],
    ['a backslash the browser reads as a slash', '/\\evil.example.com/'],
    ['a backslash anywhere', '/t/a\\b'],
    ['a tab the browser strips', '/\t/evil.example.com/'],
    ['a newline', '/t/a\nb'],
    ['an absolute URL to another origin', 'https://evil.example.com/'],
    ['an absolute URL to this origin', `${ORIGIN}/t/a`],
    ['a javascript: URL', 'javascript:alert(1)'],
  ])('rejects %s', (_label, value) => {
    expect(safeReturnTo(value, ORIGIN)).toBeNull();
  });
});
