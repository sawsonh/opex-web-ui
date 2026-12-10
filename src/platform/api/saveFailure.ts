import type { SaveFailure } from '../../shared/forms/saveFailure';
import { isApiError } from './apiError';

/**
 * How a failed save is presented; `null` for one that shows nothing. A defect's description
 * names the error's kind or type only, never request details or values.
 */
// @spec FORM-SAVE-012
export function saveFailureOf(error: unknown): SaveFailure | null {
  if (!isApiError(error)) {
    return { kind: 'defect', description: error instanceof Error ? error.name : 'unknown' };
  }
  switch (error.kind) {
    case 'validation': {
      const { fieldErrors = {}, detail } = error.details;
      return detail === undefined
        ? { kind: 'validation', fieldErrors }
        : { kind: 'validation', fieldErrors, detail };
    }
    case 'rateLimited': {
      const { retryAfterSeconds } = error.details;
      return retryAfterSeconds === undefined
        ? { kind: 'rateLimited' }
        : { kind: 'rateLimited', retryAfterSeconds };
    }
    case 'conflict':
    case 'network':
    case 'server':
    case 'forbidden':
      return { kind: error.kind };
    case 'aborted':
    case 'unauthorized':
      return null;
    case 'refused':
      return { kind: 'defect', description: `refused (${error.details.reason ?? 'unknown'})` };
    case 'notFound':
      return { kind: 'defect', description: error.kind };
  }
}
