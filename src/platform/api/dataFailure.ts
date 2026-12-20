import type { DataFailureState } from '../../shared/ui/DataFailure';
import { isApiError } from './apiError';
import { withTrace } from './failureTrace';

/**
 * How a failed read is shown; `null` for an aborted request, which shows nothing. A defect's
 * description names the error's kind or type only, never request details.
 */
// @spec SHELL-FAIL-003, SHELL-FAIL-004, SHELL-FAIL-005, SHELL-FAIL-006
export function dataFailureOf(error: unknown): DataFailureState | null {
  if (!isApiError(error)) {
    return { kind: 'defect', description: error instanceof Error ? error.name : 'unknown' };
  }
  switch (error.kind) {
    case 'aborted':
      return null;
    case 'forbidden':
      return { kind: 'forbidden' };
    case 'network':
    case 'server':
    case 'rateLimited':
    case 'unauthorized':
      return withTrace({ kind: 'unavailable' }, error);
    case 'refused':
      return withTrace(
        { kind: 'defect', description: `refused (${error.details.reason ?? 'unknown'})` },
        error,
      );
    case 'notFound':
    case 'conflict':
    case 'validation':
      return withTrace({ kind: 'defect', description: error.kind }, error);
  }
}
