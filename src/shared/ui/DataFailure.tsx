import { useEffect } from 'react';
import { FailureDetail, type FailureTrace } from './FailureDetail';

export type DataFailureState =
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'unavailable'; readonly trace?: FailureTrace }
  | { readonly kind: 'defect'; readonly description: string; readonly trace?: FailureTrace };

export interface DataFailureProps {
  readonly failure: DataFailureState;
  readonly onRetry?: () => void;
}

/** Shown in place of data that failed to load, worded the same in every area. */
// @spec SHELL-FAIL-003, SHELL-FAIL-005, SHELL-FAIL-006, SHELL-FAIL-008
export function DataFailure({ failure, onRetry }: DataFailureProps) {
  const defect = failure.kind === 'defect' ? failure.description : undefined;
  const reference = failure.kind === 'forbidden' ? undefined : failure.trace?.reference;
  useEffect(() => {
    if (defect === undefined) return;
    const suffix = reference === undefined ? '' : ` (reference ${reference})`;
    console.error(`OpEx: a data request failed unexpectedly: ${defect}${suffix}`);
  }, [defect, reference]);

  switch (failure.kind) {
    case 'forbidden':
      return <p role="alert">Your account isn&apos;t permitted to do this.</p>;
    case 'defect':
      return (
        <div role="alert">
          <p>Something went wrong.</p>
          <FailureDetail trace={failure.trace} />
        </div>
      );
    case 'unavailable':
      return (
        <div role="alert">
          <p>Couldn&apos;t load this data.</p>
          <FailureDetail trace={failure.trace} />
          {onRetry && (
            <button type="button" onClick={onRetry}>
              Retry
            </button>
          )}
        </div>
      );
  }
}
