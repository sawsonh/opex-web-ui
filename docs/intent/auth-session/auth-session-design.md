---
parent: high-level-design
prefix: AUTH
---

# Auth & Session

## Context and Design Philosophy

Auth & Session decides what kind of session a browser tab has, gets and keeps the tokens for a signed-in session, and turns a token into the user context (role and tenants) the rest of the UI uses to decide what to show. It is the only module that touches Amazon Cognito, Amplify Auth, or Cognito claim names.

Principles:

- **Cognito authenticates; the API authorizes.** This module never verifies a token's signature and never treats its own reading of claims as permission. It reads claims only to decide what to show.
- **One port, swappable adapters.** Everything outside `platform/auth` talks to `AuthGateway` and `UserContext`. Amplify, the two pools, and the LOCAL development identities are adapter details.
- **Tokens are sensitive.** They live only in the tab's `sessionStorage`, travel only to Cognito, `/v1`, and same-origin tabs, and are never logged or put in a URL.

## Session States

A tab is in exactly one state:

| State | Determined by | Ends when |
|---|---|---|
| `signedIn` | Tokens present in the tab's `sessionStorage` (own or handed off) for a known pool | Sign-out (this or another tab), refresh failure, or the API rejecting the session after a refresh |
| `demo` | No tokens, and the current route is under `/demo` | Navigating out of `/demo`, or signing in |
| `none` | No tokens, and the route is not under `/demo` | Entering `/demo`, or signing in |

- `demo` and `none` are derived from the route, so they need no storage. `signedIn` takes precedence: a signed-in tab that navigates to a `/demo` route is redirected to its signed-in home rather than mixing a token-bearing session with demo reads.
- The module implements the API Client's `SessionCredentials` port from this state. A main-pool user with no role gets an empty tenant scope, so the API client refuses every tenant-scoped request for them.

## The Gateway Ports

Every adapter implements `SessionGateway`, which keeps an existing session going. Only the Cognito adapter implements `AuthGateway`, which adds passwords and challenges.

```ts
type Pool = 'main' | 'admin';

interface SessionGateway {
  accessToken(opts?: { forceRefresh?: boolean }): Promise<string>;
  signOut(): Promise<void>;
  restore(): Promise<UserContext | null>;
  readonly sessionEndedMessage: string;   // shown when the API rejects the session
}

interface AuthGateway extends SessionGateway {
  signIn(pool: Pool, email: string, password: string): Promise<SignInStep>;
  completeNewPassword(newPassword: string): Promise<SignInStep>;
  completeTotpSetup(code: string): Promise<SignInStep>;
  completeTotp(code: string): Promise<SignInStep>;
  changePassword(oldPassword: string, newPassword: string): Promise<void>;
  requestPasswordReset(pool: Pool, email: string): Promise<void>;
  confirmPasswordReset(pool: Pool, email: string, code: string, newPassword: string): Promise<void>;
}

type SignInStep =
  | { step: 'done'; user: UserContext }
  | { step: 'newPasswordRequired' }
  | { step: 'totpSetupRequired'; secret: string; otpauthUri: string }
  | { step: 'totpRequired' };
```

Failures reject with an `AuthError`:

| `AuthError.kind` | When | Shown to the user |
|---|---|---|
| `invalidCredentials` | Wrong password, unknown user, disabled user | "Email or password is incorrect" — identical for every cause, so the form reveals nothing about which accounts exist |
| `invalidCode` | Wrong or expired TOTP or reset code | "That code is not valid. Try again." |
| `passwordPolicy` | New password rejected by the pool's policy | The pool's policy message |
| `passwordResetRequired` | The administrator forced a reset | Directed to "Forgot password" |
| `tooManyAttempts` | Cognito throttled the attempt | "Too many attempts." The submit button stays disabled with a 30-second countdown before the next try. |
| `challengeExpired` | A new-password or authenticator step took longer than Cognito allows, or its state was lost | "Sign-in took too long. Start again." with the sign-in form |
| `network` | Cognito unreachable, or failing for a reason not listed here | "Can't reach the sign-in service" with retry |
| `sessionEnded` | Cognito refused to refresh the session (expired, revoked, or a disabled or deleted user) | Session expiry, below |

"Forgot password" behaves the same whether or not the email has an account that can be reset.

## Adapters

### Cognito adapter (QA, PROD)

- Built on Amplify Auth (`aws-amplify/auth`) using SRP. Each pool has its own Amplify context, created with `createAmplifyContext` and passed to every Amplify call; `Amplify.configure` is never called.
- Each context's token provider stores tokens through a `sessionStorage`-backed key-value store. The adapter also stores which pool the session belongs to.
- `restore()` reads the stored tokens without contacting Cognito, so reloading while offline keeps the session.
- `MFA_SETUP` on the admin pool: the adapter associates a software token and returns the secret and an `otpauth://` URI (issuer "OpEx", account the email). The UI renders the QR code client-side and shows the secret as text; neither is sent anywhere but Cognito. The first code verifies the token and completes the challenge.
- `accessToken()` returns Amplify's current access token, which Amplify refreshes when it has expired; `forceRefresh` forces a refresh-token exchange. Amplify contexts do not combine concurrent refreshes, so the adapter shares one between all callers.
- Token writes that arrive after the session has been cleared, such as from a refresh that was in flight during sign-out, are discarded.
- `signOut()` revokes the refresh token with Cognito, then clears local tokens even if revocation fails (offline).

### LOCAL adapter

- Present only in bundles whose `ProfileConfig.auth.kind` is `local`. The Vite configuration sets a build-time constant from the parsed `auth.kind`, and the dynamic import of the LOCAL adapter sits behind it, so the build eliminates that import from Cognito bundles. The dev server and tests set the constant on, so either adapter can load there.
- Implements `SessionGateway` plus `signInAs(label)`, called when the user chooses one of the configured development identities on the LOCAL sign-in page; the identity's token becomes the session's access token. There is no password, challenge, refresh, change, or reset; those UI actions are hidden in LOCAL.
- A development token the local API no longer accepts (expired, or signed with keys from an earlier run of the local stack) produces a `401`, which ends the session and returns to the LOCAL sign-in page with "This development token is no longer accepted: it expired, or the local stack restarted with new keys. Sign in again; if that fails, restart the local stack with `local/start.sh up`." The text names `local/start.sh`, which no other module mentions, so it doubles as the marker the delivery pipeline's bundle guard searches for.

## User Context

```ts
type UserContext = {
  pool: Pool;
  userId: string;           // the access token's `sub`; stable across email changes
  email: string;            // display only: from the ID token; the identity's label in LOCAL
  role: 'opex-editor' | 'opex-admin' | null;
  tenants: { kind: 'all' } | { kind: 'listed'; tenants: TenantId[] };
};
```

One claims adapter builds it. It decodes the JWT payloads without verifying them. A token whose payload cannot be decoded, or has no `sub`, yields no user context: signing in with it fails, and a stored session holding it is discarded.

| Session from | `role` | `tenants` |
|---|---|---|
| Main pool | `opex-editor` if the access token's `cognito:groups` contains it; else `null` | `listed`: every `tenant-{tenantId}` group whose id is 24 lowercase hexadecimal characters, in group order, de-duplicated; other `tenant-` groups are ignored |
| Admin pool | `opex-admin` | `all`, whatever tenant groups the token holds |
| LOCAL identity | Same rules, applied to the development token's `cognito:groups` claim, with the pool taken from the identity's configured `pool` | Same rules |

- A main-pool user with `role: null` or no tenant groups is signed in but has nothing to see; the shell shows "Your account has no access yet" with a link to request access, and sends no tenant-scoped requests.
- The administrator's tenant list comes from the API (see App Shell), not from claims.

## Capabilities

Areas decide what to render through one pure function in `platform/auth`, so the HLD's capability table is encoded once:

```ts
type DemoVisitor = { demoTenant: TenantId | null };   // null on /demo itself
type Viewer = UserContext | DemoVisitor | null;        // null: the none state

can(user: Viewer, capability: Capability, tenant?: TenantId): boolean
```

`tenant` is omitted for the capabilities that concern no tenant: `readAccessRequests`, `manageTenants`, and `submitAccessRequest`. Every other capability is denied without one.

| Capability | demo | editor | admin |
|---|---|---|---|
| `viewReporting`, `viewInsights` | the tenant in the current `/demo/{tenantId}` route (already checked against the demo-tenant list by the shell) | listed tenants | any |
| `viewImprovement` | — | listed tenants | any |
| `editTenantConfiguration`, `requestInsightsRun`, `giveAnomalyFeedback`, `writeImprovementTickets` | — | listed tenants | any |
| `readAccessRequests`, `manageTenants` (list and create tenants) | — | — | ✓ |
| `submitAccessRequest` | ✓ | ✓ | ✓ |

`requestInsightsRun` covers both requesting a new insights run and rerunning an existing report.

A `can` that returns `false` hides or disables the control; it never replaces the API's authorization.

## Tab Handoff and Sign-out Across Tabs

All tabs share one same-origin `BroadcastChannel` named `opex-session`.

```
new tab, no tokens ── {type:'session-request', nonce} ──▶ channel
signed-in tab      ◀────────────────────────────────────
signed-in tab      ── {type:'session-offer', nonce, pool, entries} ──▶ new tab
new tab: first offer for its nonce within 300 ms wins → write entries to sessionStorage → restore()
no offer within 300 ms → state follows the route (none or demo)

any tab signs out ── {type:'signed-out'} ──▶ every tab clears tokens and drafts; signed-in tabs → landing page
```

- Only tabs in `signedIn` answer requests. A tab that receives an offer it did not request (wrong nonce) ignores it.
- A tab in `none` or `demo` stays on its page when another tab signs out, so a half-completed access request or an open demo is not interrupted.
- `entries` are the session's `sessionStorage` key-value pairs (tokens and pool marker), all stored under keys beginning `opex:session:`. The channel is same-origin by definition; nothing leaves the browser.
- The shell waits for handoff to settle before routing, showing a neutral loading state, so a new tab does not flash the landing page.
- Signing in, in one tab, does not sign in tabs that are already open in `none` or `demo`.

## Session Expiry and API Rejection

- `sessionRejected()` (the API returned 401 after a forced refresh) and a refresh that Cognito refuses (`sessionEnded`) both end the session: tokens are cleared in this tab, and the user is sent to the sign-in route of the session's pool with "Your session has ended. Sign in again." and a return-to path.
- `demoRejected()` (the API answered a demo read with 401, meaning the tenant is no longer anonymously readable; the API Client has already cleared its cached demo-tenant list) sends the visitor to `/demo` with "That demo is no longer available". The visitor stays in the demo state; `/demo` offers "Sign in" for members.
- A refresh that fails for any other reason, such as being offline, keeps the session; the request that needed the token fails as a network error and can be retried.
- The return-to path is accepted only if it is a same-origin relative path beginning with `/` and not `//`; otherwise the user lands on their home.
- Ending a session this way keeps form drafts so the user can resume after signing in again (see Forms). Signing out, in any tab, discards them along with the tokens.
- A `403` never ends the session. The calling view shows that the action is not permitted for this account (see App Shell).

## Sign-in Pages

| Route | Contents |
|---|---|
| `/sign-in` | Email, password, "Forgot password", link to request access. Followed by a new-password step when required. |
| `/admin/sign-in` | Email, password, "Forgot password". Followed by a new-password step, and then a TOTP setup step (QR + secret + first code) or a TOTP code step. |
| `/sign-in/forgot`, `/admin/sign-in/forgot` | Email → emailed code + new password |
| `/account/password` | Signed-in only, Cognito pools only: current and new password |

- The pages are React components in `src/app/sign-in/`, registered in the page registry like any other page. They reach the gateway through the shell's dependencies — the loaded gateway and its kind — so `platform/auth` stays free of React.
- Opening a sign-in route while signed in shows "You're signed in as {email}" with "Go to OpEx" and "Sign out" instead of the form, including when the route is for the other pool.
- Email is trimmed before it is sent. While a request to Cognito is in flight, the page's submit button is disabled, so a double click sends one attempt.
- Each `AuthError` is shown as in the table above. `network` reads "Can't reach the sign-in service. Try again."; submitting the form again is the retry, and the values entered are kept. `passwordResetRequired` reads "You need to reset your password." with a link to the pool's "Forgot password" page.
- `tooManyAttempts` shows "Too many attempts. Try again in {n} seconds.", counting down from 30 with the submit button disabled; at zero the message clears and the button is enabled.
- The TOTP setup step renders the `otpauth://` URI as an SVG QR code built in the browser with the `qrcode` library, labelled for assistive technology, with the secret as text beneath it.
- Password inputs allow paste and password managers (`autocomplete` attributes set for current/new password and one-time code). Code inputs also use `inputmode="numeric"`.
- After `done`, the session is marked signed in and the user goes to the return-to path, or else their home, replacing the sign-in page in history so Back does not return to the form.
- The return-to path is the `returnTo` query parameter. It is used only if it contains no backslash or control character, begins with `/` but not `//`, and resolves against the page's origin to that same origin. Backslashes and tabs are rejected outright because browsers treat `/\host` and `/<tab>/host` as `//host`.
- "Forgot password" first asks for an email, then for the emailed code and a new password. Once the reset is confirmed, the page says "Your password has been reset." with a link to the pool's sign-in page.
- `/account/password` asks for the current and a new password. A wrong current password (`invalidCredentials`) reads "Your current password is incorrect"; success reads "Your password has been changed."
- In LOCAL, the sign-in pages list every configured development identity as a "Sign in as {label}" button, with no email or password form; the forgot-password links and "Change password" are absent, and `/sign-in/forgot`, `/admin/sign-in/forgot`, and `/account/password` show the not-found page.

## Decisions & Alternatives

| Decision | Chosen | Alternatives Considered | Rationale |
|---|---|---|---|
| Multi-pool with Amplify | One Amplify context per pool | Reconfiguring the Amplify singleton per pool; `amazon-cognito-identity-js` | Every `Amplify.configure` call resets token storage to `localStorage`, which would break the tokens-in-`sessionStorage` rule; the other library is in maintenance mode. |
| Refresh failure while offline | Keep the session | End the session on any failed refresh | A brief connection drop must not sign the user out or interrupt unsaved work. |
| Demo/none state storage | Derived from the route | A stored mode flag | Nothing to clear or keep consistent; a shared demo link works in any fresh tab. |
| Signed-in tab on a demo route | Redirect to signed-in home | Show demo alongside the session | One state per tab keeps the request guard and the demo containment metric simple to reason about. |
| Handoff timeout | 300 ms, first offer wins | Longer wait; leader election | Same-machine channel replies are near-instant; a short wait keeps cold starts fast. |
| Uniform sign-in error | One message for unknown user, wrong password, disabled user | Distinct messages | Prevents account enumeration from the sign-in form. |
| Sign-in page location | `src/app/sign-in/`, reaching the gateway through shell dependencies | React components in `platform/auth` | `platform` holds ports and adapters with no UI; the shell already composes the gateway, session, and router these pages need. |
| TOTP QR code | `qrcode` library, rendered to SVG elements in the browser | A QR web service; drawing a canvas | The secret must not leave the browser; SVG elements need no canvas and no injected markup. |
| LOCAL adapter exclusion | Build-time constant from the parsed `auth.kind` guarding the dynamic import | Branching on `import.meta.env.VITE_PROFILE` | Only a constant the bundler can evaluate removes the import, and the auth kind, not the profile, is what selects the adapter. |
| Capability policy location | Pure `can()` in `platform/auth` | Per-area role checks; in the app shell | Areas cannot import the shell, and one encoding of the capability table keeps the areas consistent with each other and with the HLD. |

## Open Questions & Future Decisions

### Deferred
1. Token lifetimes for each pool's app client, and whether Cognito refresh-token rotation is enabled — rotation affects tabs that share a refresh token through handoff.
2. Whether an idle timeout (signing out after inactivity) is wanted beyond token lifetimes.
3. The claim shape `opex-web-api`'s local issuers accept for development tokens; this design assumes they carry `cognito:groups`.

## References

- `docs/high-level-design.md` — Sessions; Sign-in; Roles and tenants; Key Design Decisions 2–5
- `docs/intent/api-client/api-client-design.md` — `SessionCredentials` port
- `docs/intent/profile-config/profile-config-design.md` — pool configuration and LOCAL identities
- `docs/intent/app-shell/app-shell-design.md` — routing, home, not-permitted presentation
