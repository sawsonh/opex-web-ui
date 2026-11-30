import { describe, expect, it } from 'vitest';
import { ApiError } from './apiError';
import { mutationDefaults, queryRetryDelay, shouldRetryQuery } from './queryDefaults';

// @spec API-QUERY-001
describe('shouldRetryQuery', () => {
  it.each(['network', 'server', 'rateLimited'] as const)('retries %s up to 2 times', (kind) => {
    const error = new ApiError(kind);
    expect(shouldRetryQuery(0, error)).toBe(true);
    expect(shouldRetryQuery(1, error)).toBe(true);
    expect(shouldRetryQuery(2, error)).toBe(false);
  });

  it.each([
    'refused',
    'unauthorized',
    'forbidden',
    'notFound',
    'conflict',
    'validation',
    'aborted',
  ] as const)('never retries %s', (kind) => {
    expect(shouldRetryQuery(0, new ApiError(kind))).toBe(false);
  });

  it('never retries errors that are not ApiErrors', () => {
    expect(shouldRetryQuery(0, new Error('boom'))).toBe(false);
  });

  it('backs off between retries', () => {
    const error = new ApiError('server');
    expect(queryRetryDelay(1, error)).toBeGreaterThan(queryRetryDelay(0, error));
  });
});

// @spec API-QUERY-002
describe('queryRetryDelay with Retry-After', () => {
  it('waits at least retryAfterSeconds', () => {
    expect(
      queryRetryDelay(0, new ApiError('rateLimited', { retryAfterSeconds: 90 })),
    ).toBeGreaterThanOrEqual(90_000);
  });
});

// @spec API-QUERY-003
describe('mutationDefaults', () => {
  it('does not retry mutations', () => {
    expect(mutationDefaults.retry).toBe(false);
  });
});
