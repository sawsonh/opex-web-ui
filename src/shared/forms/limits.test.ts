import { describe, expect, it } from 'vitest';
import { codePointLength, formatWait, limitedText } from './limits';

// @spec FORM-LIMIT-001
describe('codePointLength', () => {
  it('counts code points, not UTF-16 units', () => {
    expect(codePointLength('abc')).toBe(3);
    expect(codePointLength('😀😀')).toBe(2);
    expect(codePointLength('')).toBe(0);
  });
});

// @spec FORM-LIMIT-004
describe('limitedText', () => {
  it('accepts text up to the limit, in code points', () => {
    expect(limitedText(3).safeParse('😀😀😀').success).toBe(true);
  });

  it('says how far over the limit text is', () => {
    const result = limitedText(3).safeParse('abcdef');
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      '3 characters over the limit',
    ]);
    expect(limitedText(3).safeParse('abcd').error?.issues[0]?.message).toBe(
      '1 character over the limit',
    );
  });

  it('requires non-blank text when given a message', () => {
    const schema = limitedText(10, { required: 'Enter a name' });
    expect(schema.safeParse('   ').error?.issues.map((issue) => issue.message)).toEqual([
      'Enter a name',
    ]);
    expect(schema.safeParse('Acme').success).toBe(true);
    expect(limitedText(10).safeParse('').success).toBe(true);
  });
});

// @spec FORM-SAVE-007
describe('formatWait', () => {
  it.each([
    [1, '1 second'],
    [30, '30 seconds'],
    [59, '59 seconds'],
    [60, '1 minute'],
    [61, '2 minutes'],
    [120, '2 minutes'],
    [3600, '60 minutes'],
  ])('formats %i seconds as %s', (seconds, text) => {
    expect(formatWait(seconds)).toBe(text);
  });
});
