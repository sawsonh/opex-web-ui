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

const REQUEST = { method: 'PUT', path: '/v1/tenants/64656d6f0000000000000001/settings/github' };

// @spec FORM-SAVE-013
describe('saveFailureOf, tracing', () => {
  it.each(['network', 'server'] as const)('carries the reference and request of %s', (kind) => {
    const error = new ApiError(kind, {
      reference: 'ref-1',
      request: { ...REQUEST, ...(kind === 'server' ? { status: 503 } : {}) },
      ...(kind === 'network' ? { timedOut: false } : {}),
    });
    expect(saveFailureOf(error)).toEqual({
      kind,
      trace: {
        reference: 'ref-1',
        request: { ...REQUEST, outcome: kind === 'server' ? '503' : 'no response' },
      },
    });
  });

  it('carries the reference and request of a defect', () => {
    const error = new ApiError('notFound', {
      reference: 'ref-2',
      request: { ...REQUEST, status: 404 },
      problem: { detail: 'No resource exists at this path.' },
    });
    expect(saveFailureOf(error)).toEqual({
      kind: 'defect',
      description: 'notFound',
      trace: {
        reference: 'ref-2',
        request: { ...REQUEST, outcome: '404 No resource exists at this path.' },
      },
    });
  });

  it.each(['conflict', 'forbidden'] as const)('carries no trace for %s', (kind) => {
    expect(saveFailureOf(new ApiError(kind, { reference: 'ref-3', request: REQUEST }))).toEqual({
      kind,
    });
  });
});
