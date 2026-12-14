import { formatChange } from './format';

export type BetterDirection = 'HIGHER' | 'LOWER' | null;

export interface ChangeIndicator {
  readonly arrow: 'up' | 'down' | null;
  /** `null` for no change. */
  readonly word: 'better' | 'worse' | 'up' | 'down' | null;
  readonly tone: 'better' | 'worse' | 'neutral';
  /** "+9.8%", "−9.8%", or "No change". */
  readonly text: string;
}

// @spec CHART-COLOR-002, CHART-COLOR-003, CHART-COLOR-005
export function changeIndicatorOf(
  changePercent: number,
  direction: BetterDirection,
  locale: string,
): ChangeIndicator {
  if (changePercent === 0) {
    return { arrow: null, word: null, tone: 'neutral', text: 'No change' };
  }
  const arrow = changePercent > 0 ? 'up' : 'down';
  const text = formatChange(changePercent, locale);
  if (direction === null) return { arrow, word: arrow, tone: 'neutral', text };
  const better = (direction === 'HIGHER') === changePercent > 0;
  const judgment = better ? 'better' : 'worse';
  return { arrow, word: judgment, tone: judgment, text };
}
