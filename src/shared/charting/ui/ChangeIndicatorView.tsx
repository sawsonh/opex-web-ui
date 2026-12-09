import { changeIndicatorOf, type BetterDirection } from '../model/change';

export interface ChangeIndicatorViewProps {
  readonly changePercent: number;
  readonly direction: BetterDirection;
}

const ARROWS = { up: '▲', down: '▼' } as const;

/** A change in words as well as by arrow and color, so it reads without either. */
// @spec CHART-COLOR-002, CHART-COLOR-003, CHART-COLOR-004, CHART-COLOR-005
export function ChangeIndicatorView({ changePercent, direction }: ChangeIndicatorViewProps) {
  const indicator = changeIndicatorOf(changePercent, direction, navigator.language);
  return (
    <span className={`change change--${indicator.tone}`}>
      {indicator.arrow !== null && (
        <>
          <span aria-hidden="true">{ARROWS[indicator.arrow]}</span>{' '}
        </>
      )}
      {indicator.text}
      {indicator.word !== null && ` ${indicator.word}`}
    </span>
  );
}
