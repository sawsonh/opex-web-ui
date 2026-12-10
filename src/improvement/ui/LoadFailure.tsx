import { dataFailureOf } from '../../platform/api/dataFailure';
import { DataFailure } from '../../shared/ui/DataFailure';

/** A read's failure with a retry; nothing for one the session handles (signed out). */
export function LoadFailure({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const failure = dataFailureOf(error);
  return failure === null ? null : <DataFailure failure={failure} onRetry={onRetry} />;
}
