/** What the public form sends. */
export interface AccessRequestDraft {
  readonly email: string;
  readonly name: string;
  readonly company: string;
  readonly role: string;
  readonly team: string;
  readonly reason: string;
  /** The honeypot; a person leaves it empty. */
  readonly website: string;
}

/** A submitted request, as the administrator reads it. */
export interface AccessRequest {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly company: string;
  readonly role: string;
  readonly team: string | null;
  readonly reason: string;
  /** An instant, ISO 8601. */
  readonly submittedAt: string;
}

/** The API's limits, in code points (characters for the ASCII-only email). */
export const ACCESS_REQUEST_LIMITS = {
  email: 254,
  name: 100,
  company: 100,
  role: 100,
  team: 100,
  reason: 2000,
} as const;

const ACCESS_REQUEST_EMAIL = /^[\x21-\x3F\x41-\x7E]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;

/** The API's email shape: printable ASCII without `@` or spaces, one `@`, a dotted domain. */
// @spec ACCESS-FORM-002
export function isAccessRequestEmail(email: string): boolean {
  return ACCESS_REQUEST_EMAIL.test(email);
}
