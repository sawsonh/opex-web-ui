import { useEffect } from 'react';

export type DataFailureState =
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'unavailable' }
  | { readonly kind: 'defect'; readonly description: string };

export interface DataFailureProps {
  readonly failure: DataFailureState;
  readonly onRetry?: () => void;
}

/** Shown in place of data that failed to load, worded the same in every area. */
// @spec SHELL-FAIL-003
export function DataFailure({ failure, onRetry }: DataFailureProps) {
  const defect = failure.kind === 'defect' ? failure.description : undefined;
  useEffect(() => {
    if (defect !== undefined) console.error(`OpEx: a data request failed unexpectedly: ${defect}`);
  }, [defect]);

  switch (failure.kind) {
    case 'forbidden':
      return <p role="alert">Your account isn&apos;t permitted to do this.</p>;
    case 'defect':
      return <p role="alert">Something went wrong.</p>;
    case 'unavailable':
      return (
        <div role="alert">
          <p>Couldn&apos;t load this data.</p>
          {onRetry && (
            <button type="button" onClick={onRetry}>
              Retry
            </button>
          )}
        </div>
      );
  }
}
