import { isApiError, type ApiErrorKind } from './apiError';

const MAX_RETRIES = 2;
const RETRYABLE: ReadonlySet<ApiErrorKind> = new Set(['network', 'server', 'rateLimited']);
const BASE_DELAY_MS = 1_000;
const MAX_BACKOFF_MS = 30_000;

/** Whether TanStack Query should retry a failed query (`failureCount` failures so far). */
// @spec API-QUERY-001
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  return isApiError(error) && RETRYABLE.has(error.kind) && failureCount < MAX_RETRIES;
}

/** Delay in milliseconds before retry number `attempt` (0-based) of a failed query. */
// @spec API-QUERY-001, API-QUERY-002
export function queryRetryDelay(attempt: number, error: unknown): number {
  const backoff = Math.min(BASE_DELAY_MS * 2 ** attempt, MAX_BACKOFF_MS);
  const retryAfterSeconds = isApiError(error) ? error.details.retryAfterSeconds : undefined;
  return retryAfterSeconds === undefined ? backoff : Math.max(backoff, retryAfterSeconds * 1_000);
}

// @spec API-QUERY-003
export const mutationDefaults = { retry: false } as const;
