import { describe, expect, it } from 'vitest';
import { DEFAULT_RANGE, readRange, withRange } from './dateRangeQuery';

const TODAY = '2026-08-22';

function read(query: string) {
  return readRange(new URLSearchParams(query), TODAY);
}

// @spec SHELL-RANGE-003, SHELL-RANGE-004, SHELL-RANGE-006
describe('readRange', () => {
  it('uses the last 30 days when the query string has no range', () => {
    expect(read('')).toEqual({
      selected: { kind: 'preset', preset: 'last-30-days' },
      resolved: { from: '2026-07-24', to: '2026-08-22' },
      invalid: false,
    });
    expect(DEFAULT_RANGE).toEqual({ kind: 'preset', preset: 'last-30-days' });
  });

  it('reads a preset and resolves it against today, not the day the link was made', () => {
    expect(read('range=last-7-days')).toEqual({
      selected: { kind: 'preset', preset: 'last-7-days' },
      resolved: { from: '2026-08-16', to: '2026-08-22' },
      invalid: false,
    });
    expect(readRange(new URLSearchParams('range=last-7-days'), '2026-09-30').resolved).toEqual({
      from: '2026-09-24',
      to: '2026-09-30',
    });
  });

  it('reads a custom range', () => {
    expect(read('from=2026-08-01&to=2026-08-22')).toEqual({
      selected: { kind: 'custom', from: '2026-08-01', to: '2026-08-22' },
      resolved: { from: '2026-08-01', to: '2026-08-22' },
      invalid: false,
    });
  });

  it('accepts a one-day custom range ending today', () => {
    expect(read('from=2026-08-22&to=2026-08-22').invalid).toBe(false);
  });

  it('ignores query parameters that are not about the range', () => {
    expect(read('tab=bugs&range=last-90-days').selected).toEqual({
      kind: 'preset',
      preset: 'last-90-days',
    });
  });
});

// @spec SHELL-RANGE-007
describe('readRange with a range that is not valid', () => {
  it.each([
    ['an unknown preset', 'range=last-31-days'],
    ['an empty preset', 'range='],
    ['a malformed date', 'from=2026-8-1&to=2026-08-22'],
    ['an impossible date', 'from=2026-02-30&to=2026-03-02'],
    ['from after to', 'from=2026-08-10&to=2026-08-09'],
    ['to after today', 'from=2026-08-01&to=2026-08-23'],
    ['more than 366 days', 'from=2025-08-21&to=2026-08-22'],
    ['only from', 'from=2026-08-01'],
    ['only to', 'to=2026-08-01'],
    ['a preset and custom dates together', 'range=last-7-days&from=2026-08-01&to=2026-08-02'],
    ['a repeated preset', 'range=last-7-days&range=last-90-days'],
    ['a repeated date', 'from=2026-08-01&from=2026-08-02&to=2026-08-03'],
  ])('replaces %s with the default and says so', (_, query) => {
    expect(read(query)).toEqual({
      selected: DEFAULT_RANGE,
      resolved: { from: '2026-07-24', to: '2026-08-22' },
      invalid: true,
    });
  });
});

// @spec SHELL-RANGE-003
describe('withRange', () => {
  it('writes a preset as range=', () => {
    const search = withRange(new URLSearchParams('tab=bugs'), {
      kind: 'preset',
      preset: 'year-to-date',
    });
    expect(search.toString()).toBe('tab=bugs&range=year-to-date');
  });

  it('writes a custom range as from= and to=, replacing a preset', () => {
    const search = withRange(new URLSearchParams('range=last-7-days&tab=bugs'), {
      kind: 'custom',
      from: '2026-08-01',
      to: '2026-08-10',
    });
    expect(search.toString()).toBe('tab=bugs&from=2026-08-01&to=2026-08-10');
  });

  it('writes a preset in place of a custom range', () => {
    const search = withRange(new URLSearchParams('from=2026-08-01&to=2026-08-10'), {
      kind: 'preset',
      preset: 'last-90-days',
    });
    expect(search.toString()).toBe('range=last-90-days');
  });

  it('leaves the given parameters untouched', () => {
    const original = new URLSearchParams('range=last-7-days');
    withRange(original, { kind: 'preset', preset: 'last-90-days' });
    expect(original.toString()).toBe('range=last-7-days');
  });

  it('round-trips through readRange', () => {
    const selected = { kind: 'custom', from: '2026-08-01', to: '2026-08-10' } as const;
    expect(readRange(withRange(new URLSearchParams(), selected), TODAY).selected).toEqual(selected);
  });
});
