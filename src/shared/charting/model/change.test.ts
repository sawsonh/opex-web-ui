import { describe, expect, it } from 'vitest';
import { changeIndicatorOf } from './change';

// @spec CHART-COLOR-002
describe('a change in a metric with a better direction', () => {
  it.each([
    [-9.83, 'LOWER', 'down', 'better', '−9.8%'],
    [9.83, 'LOWER', 'up', 'worse', '+9.8%'],
    [4.2, 'HIGHER', 'up', 'better', '+4.2%'],
    [-4.2, 'HIGHER', 'down', 'worse', '−4.2%'],
  ] as const)('%d with %s better reads %s, %s', (change, direction, arrow, word, text) => {
    expect(changeIndicatorOf(change, direction, 'en-US')).toEqual({
      arrow,
      word,
      tone: word,
      text,
    });
  });
});

// @spec CHART-COLOR-003
describe('a change in a metric with no better direction', () => {
  it('reads up or down, without judgment', () => {
    expect(changeIndicatorOf(12.5, null, 'en-US')).toEqual({
      arrow: 'up',
      word: 'up',
      tone: 'neutral',
      text: '+12.5%',
    });
    expect(changeIndicatorOf(-1, null, 'en-US')).toEqual({
      arrow: 'down',
      word: 'down',
      tone: 'neutral',
      text: '−1.0%',
    });
  });
});

// @spec CHART-COLOR-005
describe('no change', () => {
  it.each(['HIGHER', 'LOWER', null] as const)('reads "No change" with %s better', (direction) => {
    expect(changeIndicatorOf(0, direction, 'en-US')).toEqual({
      arrow: null,
      word: null,
      tone: 'neutral',
      text: 'No change',
    });
  });
});
