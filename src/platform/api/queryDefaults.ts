/** Whether TanStack Query should retry a failed query (`failureCount` failures so far). */
export function shouldRetryQuery(_failureCount: number, _error: unknown): boolean {
  throw new Error('Not implemented');
}

/** Delay in milliseconds before retry number `attempt` (0-based) of a failed query. */
export function queryRetryDelay(_attempt: number, _error: unknown): number {
  throw new Error('Not implemented');
}

export const mutationDefaults = { retry: false } as const;
