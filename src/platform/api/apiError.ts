export type ApiErrorKind =
  | 'refused'
  | 'unauthorized'
  | 'forbidden'
  | 'notFound'
  | 'conflict'
  | 'validation'
  | 'rateLimited'
  | 'server'
  | 'network'
  | 'aborted';

/** Why the client refused to send a request (see the API Client's request guards). */
export type RefusalReason = 'no-session' | 'demo' | 'tenant';

export interface ApiErrorDetails {
  readonly reason?: RefusalReason;
  readonly status?: number;
  readonly detail?: string;
  readonly fieldErrors?: Readonly<Record<string, readonly string[]>>;
  readonly retryAfterSeconds?: number;
  readonly timedOut?: boolean;
  /** The error's Problem Details body, as parsed, when it is a JSON object. */
  readonly problem?: Readonly<Record<string, unknown>>;
}

/** The one error type callers of the API handle. Never carries request headers or tokens. */
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly details: ApiErrorDetails;

  constructor(kind: ApiErrorKind, details: ApiErrorDetails = {}) {
    super(details.detail ?? kind);
    this.name = 'ApiError';
    this.kind = kind;
    this.details = details;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}
