import { describe, expect, it } from 'vitest';
import { ApiError } from './apiError';
import { saveFailureOf } from './saveFailure';

// @spec FORM-SAVE-012
describe('saveFailureOf', () => {
  it('keeps the field errors and detail of a validation failure', () => {
    const fieldErrors = { displayName: ['Already used'] };
    expect(
      saveFailureOf(new ApiError('validation', { fieldErrors, detail: 'Invalid settings' })),
    ).toEqual({ kind: 'validation', fieldErrors, detail: 'Invalid settings' });
  });

  it('gives a validation failure without field errors an empty map', () => {
    expect(saveFailureOf(new ApiError('validation'))).toEqual({
      kind: 'validation',
      fieldErrors: {},
    });
  });

  it.each(['conflict', 'network', 'server', 'forbidden'] as const)('passes %s through', (kind) => {
    expect(saveFailureOf(new ApiError(kind))).toEqual({ kind });
  });

  it('keeps the wait of a rate-limited failure, when known', () => {
    expect(saveFailureOf(new ApiError('rateLimited', { retryAfterSeconds: 30 }))).toEqual({
      kind: 'rateLimited',
      retryAfterSeconds: 30,
    });
    expect(saveFailureOf(new ApiError('rateLimited'))).toEqual({ kind: 'rateLimited' });
  });

  it.each(['aborted', 'unauthorized'] as const)('shows nothing for %s', (kind) => {
    expect(saveFailureOf(new ApiError(kind))).toBeNull();
  });

  it('treats any other failure as a defect, described by kind or error name only', () => {
    expect(saveFailureOf(new ApiError('notFound', { detail: 'secret detail' }))).toEqual({
      kind: 'defect',
      description: 'notFound',
    });
    expect(saveFailureOf(new ApiError('refused', { reason: 'tenant' }))).toEqual({
      kind: 'defect',
      description: 'refused (tenant)',
    });
    expect(saveFailureOf(new TypeError('values with secrets'))).toEqual({
      kind: 'defect',
      description: 'TypeError',
    });
    expect(saveFailureOf('a string')).toEqual({ kind: 'defect', description: 'unknown' });
  });
});
