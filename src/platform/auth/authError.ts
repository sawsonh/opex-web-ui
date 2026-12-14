export type AuthErrorKind =
  | 'invalidCredentials'
  | 'invalidCode'
  | 'passwordPolicy'
  | 'passwordResetRequired'
  | 'tooManyAttempts'
  | 'challengeExpired'
  | 'network'
  | 'sessionEnded';

/** `message` is fit to show only for `passwordPolicy`, where it is the pool's own explanation. */
export class AuthError extends Error {
  readonly kind: AuthErrorKind;

  constructor(kind: AuthErrorKind, message: string = kind) {
    super(message);
    this.name = 'AuthError';
    this.kind = kind;
  }
}
