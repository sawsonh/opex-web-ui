import { describe, expect, it } from 'vitest';
import { ApiError, type ApiErrorKind } from './apiError';
import { dataFailureOf } from './dataFailure';

// @spec SHELL-FAIL-003, SHELL-FAIL-004
describe('dataFailureOf', () => {
  it('classifies forbidden as forbidden', () => {
    expect(dataFailureOf(new ApiError('forbidden', { detail: 'Not your tenant' }))).toEqual({
      kind: 'forbidden',
    });
  });

  it.each<ApiErrorKind>(['network', 'server', 'rateLimited', 'unauthorized'])(
    'classifies %s as unavailable, to retry',
    (kind) => {
      expect(dataFailureOf(new ApiError(kind))).toEqual({ kind: 'unavailable' });
    },
  );

  it('classifies a refusal as a defect, described by its reason only', () => {
    expect(dataFailureOf(new ApiError('refused', { reason: 'demo' }))).toEqual({
      kind: 'defect',
      description: 'refused (demo)',
    });
  });

  it.each<ApiErrorKind>(['notFound', 'conflict', 'validation'])(
    'classifies an unexpected %s on a read as a defect',
    (kind) => {
      expect(dataFailureOf(new ApiError(kind, { detail: 'secret detail' }))).toEqual({
        kind: 'defect',
        description: kind,
      });
    },
  );

  it('describes an error that is not an ApiError by its name only', () => {
    expect(
      dataFailureOf(new TypeError('Cannot read properties of undefined (reading "token")')),
    ).toEqual({ kind: 'defect', description: 'TypeError' });
    expect(dataFailureOf('a string')).toEqual({ kind: 'defect', description: 'unknown' });
  });

  it('shows nothing for an aborted request', () => {
    expect(dataFailureOf(new ApiError('aborted'))).toBeNull();
  });
});
