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

const REQUEST = { method: 'GET', path: '/v1/tenants/64656d6f0000000000000001/configuration' };

// @spec SHELL-FAIL-005, SHELL-FAIL-006
describe('dataFailureOf, tracing', () => {
  it('carries the reference and the request with its status and problem detail', () => {
    const error = new ApiError('notFound', {
      reference: 'ref-1',
      request: { ...REQUEST, status: 404 },
      problem: { detail: 'No resource exists at this path.' },
    });
    expect(dataFailureOf(error)).toEqual({
      kind: 'defect',
      description: 'notFound',
      trace: {
        reference: 'ref-1',
        request: { ...REQUEST, outcome: '404 No resource exists at this path.' },
      },
    });
  });

  it('gives the status alone when the problem has no string detail', () => {
    const error = new ApiError('server', {
      status: 500,
      reference: 'ref-2',
      request: { ...REQUEST, status: 500 },
      problem: { detail: 42 },
    });
    expect(dataFailureOf(error)).toEqual({
      kind: 'unavailable',
      trace: { reference: 'ref-2', request: { ...REQUEST, outcome: '500' } },
    });
  });

  it('says a timed-out request timed out', () => {
    const error = new ApiError('network', { timedOut: true, reference: 'ref-3', request: REQUEST });
    expect(dataFailureOf(error)).toEqual({
      kind: 'unavailable',
      trace: { reference: 'ref-3', request: { ...REQUEST, outcome: 'timed out after 30 s' } },
    });
  });

  it('says a request that got no response had none', () => {
    const error = new ApiError('network', {
      timedOut: false,
      reference: 'ref-4',
      request: REQUEST,
    });
    expect(dataFailureOf(error)).toEqual({
      kind: 'unavailable',
      trace: { reference: 'ref-4', request: { ...REQUEST, outcome: 'no response' } },
    });
  });

  it('says a refused request was not sent, with no reference', () => {
    const error = new ApiError('refused', { reason: 'tenant', request: REQUEST });
    expect(dataFailureOf(error)).toEqual({
      kind: 'defect',
      description: 'refused (tenant)',
      trace: { request: { ...REQUEST, outcome: 'not sent (refused: tenant)' } },
    });
  });

  it('carries no trace for an error with neither reference nor request', () => {
    expect(dataFailureOf(new ApiError('server'))).toEqual({ kind: 'unavailable' });
  });

  it('carries no trace for a forbidden failure', () => {
    expect(
      dataFailureOf(new ApiError('forbidden', { reference: 'ref-5', request: REQUEST })),
    ).toEqual({ kind: 'forbidden' });
  });
});
