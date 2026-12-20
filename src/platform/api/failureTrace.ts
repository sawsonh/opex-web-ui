import type { FailureTrace } from '../../shared/ui/FailureDetail';
import type { ApiError } from './apiError';

const TIMEOUT_SECONDS = 30;

/** Why the request has no status, or its status and the problem's detail. */
function outcomeOf(error: ApiError): string {
  const { request, timedOut, reason, problem } = error.details;
  if (error.kind === 'refused') return `not sent (refused: ${reason ?? 'unknown'})`;
  if (request?.status === undefined) {
    return timedOut === true ? `timed out after ${String(TIMEOUT_SECONDS)} s` : 'no response';
  }
  const detail = problem?.detail;
  return typeof detail === 'string'
    ? `${String(request.status)} ${detail}`
    : String(request.status);
}

/** What the user can trace a failed request by, or `undefined` when it has nothing. */
// @spec SHELL-FAIL-005, SHELL-FAIL-006, FORM-SAVE-013
export function failureTraceOf(error: ApiError): FailureTrace | undefined {
  const { reference, request } = error.details;
  if (reference === undefined && request === undefined) return undefined;
  return {
    ...(reference === undefined ? {} : { reference }),
    ...(request === undefined
      ? {}
      : { request: { method: request.method, path: request.path, outcome: outcomeOf(error) } }),
  };
}

/** `value` with `trace` added when there is one. */
export function withTrace<const T extends object>(
  value: T,
  error: ApiError,
): T & { readonly trace?: FailureTrace } {
  const trace = failureTraceOf(error);
  return trace === undefined ? value : { ...value, trace };
}
