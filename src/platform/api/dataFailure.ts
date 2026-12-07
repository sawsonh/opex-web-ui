import type { DataFailureState } from '../../shared/ui/DataFailure';
import { isApiError } from './apiError';

/**
 * How a failed read is shown; `null` for an aborted request, which shows nothing. A defect's
 * description names the error's kind or type only, never request details.
 */
// @spec SHELL-FAIL-003, SHELL-FAIL-004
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
      return { kind: 'unavailable' };
    case 'refused':
      return { kind: 'defect', description: `refused (${error.details.reason ?? 'unknown'})` };
    case 'notFound':
    case 'conflict':
    case 'validation':
      return { kind: 'defect', description: error.kind };
  }
}
