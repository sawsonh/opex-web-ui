---
parent: high-level-design
prefix: API
---

# API Client

## Context and Design Philosophy

Every read and write the UI makes goes to `opex-web-api` under `/v1`. The API Client is the one path those requests take. It owns four things: the generated contract, the transport (base path, credentials, timeouts), the local request guards that mirror the API's rules, and the mapping of HTTP failures into a small set of typed errors that the rest of the UI handles uniformly.

Principles:

- **The OAS is the contract.** Request and response types are generated, never hand-written. Module `infrastructure` adapters call the generated client and translate to domain types; the API Client itself knows no domain.
- **The client never decides who the user is.** It asks a `SessionCredentials` port, implemented by Auth & Session, what kind of session the tab has and for a current access token.
- **Guards fail closed, locally.** A request the current session must not send is refused before it reaches the network. The API remains the authority; the guard exists so a UI bug cannot send it.
- **Errors are values the UI can switch on.** Callers handle an `ApiError` union, not status codes.

## Contract Generation

- A snapshot of the `opex-web-api` OAS is committed at `openapi/opex-web-api.json`. A script (`npm run api:update`) replaces it from the API's published spec; updating the snapshot is a reviewed change like any other.
- `openapi-typescript` generates `src/platform/api/generated/schema.d.ts` from the snapshot. Generation runs before type-check in the Build stage and in local `typecheck`/`dev` scripts; the generated file is git-ignored so it cannot drift from the snapshot.
- `openapi-fetch` provides the typed client over the generated `paths`. Only `platform/api` and module `infrastructure` layers import the generated types (lint-enforced).
- Until the snapshot exists, a module's `infrastructure` declares the `paths` fragment it calls in its own `apiPaths.ts`, transcribed from the `opex-web-api` LLD that owns the endpoints and marked as standing in for the generated types. Each such file is deleted when generation lands, and the type-check then shows any drift.

## Transport

- One `openapi-fetch` client instance, created by the composition root with the `/v1` base path on the page's own origin. No absolute URL exists in any profile.
- Every request carries an `AbortSignal` combining the caller's signal (from TanStack Query) with a 30-second timeout.
- Responses are JSON. A non-JSON error body is treated as having no detail.
- Every send carries an `X-Correlation-Id` header holding a new random UUID, including a replay after a `401`. `opex-web-api` adopts a well-formed value as the request's correlation ID, writes it on every log line for that request, and echoes it in the response's `X-Correlation-Id` header. The value names one attempt and carries nothing about the user or the session.

## Reaching the Client

The composition root creates the one client and provides it to React through `ApiClientProvider` in `platform/api`. Areas' `infrastructure` adapters get it with `useApiClient<Paths>()`, typed by the `paths` they call; it throws outside the provider. Nothing else creates a client.

## Credentials by Request

The `SessionCredentials` port:

```ts
interface SessionCredentials {
  mode(): 'none' | 'demo' | 'signedIn';
  accessToken(opts?: { forceRefresh?: boolean }): Promise<string>; // signedIn only
  tenantScope(): { kind: 'all' } | { kind: 'listed'; tenants: TenantId[] }; // signedIn only
  sessionRejected(): void;   // the API rejected the signed-in session after a refresh
  demoRejected(): void;      // the API answered a demo read with 401
}
```

| Request | Session mode | `Authorization` header |
|---|---|---|
| `POST /v1/access-requests` (public submission) | any | none |
| `GET /v1/demo-tenants` | `none`, `demo` | none |
| Demo read (see guard) | `demo` | none |
| Any other permitted request | `signedIn` | `Bearer {access token}` |

The ID token is never requested from the port and never sent. The token value never appears in logs, error objects, or thrown messages.

## Request Guards

Guards run in a request middleware before the network call. A refused request rejects with `ApiError { kind: 'refused', reason }` and no network traffic.

In every session mode, a request whose `{tenantId}` path parameter is not 24 lowercase hexadecimal characters is refused (`reason: 'tenant'`), as are demo-tenant list entries whose ids are malformed, which are dropped from the list.

| Session mode | Allowed | Everything else |
|---|---|---|
| `none` | `POST /v1/access-requests`; `GET /v1/demo-tenants` | refused (`reason: 'no-session'`) |
| `demo` | `POST /v1/access-requests`; `GET /v1/demo-tenants`; `GET` whose path is under `/v1/tenants/{tenantId}/` for a tenant in the demo-tenant list and matches an entry in `DEMO_READ_ROUTES` | refused (`reason: 'demo'`) |
| `signedIn`, scope `listed` | Requests whose path names no tenant, or names a tenant in the listed tenants | refused (`reason: 'tenant'`) |
| `signedIn`, scope `all` | All requests | — |

**The demo-tenant list.** The API Client owns `demoTenants()`, which fetches `GET /v1/demo-tenants` once per page load and caches it. The response is `{ items: [{ tenantId, name }] }`, sorted by name; an empty `items` means no demo is available. `invalidateDemoTenants()` clears the cache so the next call refetches. The API serves the list with `Cache-Control: public, max-age=300`, so a refetch may return the browser's cached copy for up to five minutes; a tenant that has stopped being a demo is still caught by the API's 401 on its reads. The demo guard checks a request's tenant against that cached list, loading it first if needed, so the guard depends on nothing outside `platform/api`. The App Shell uses the same `demoTenants()` for demo routing.

`DEMO_READ_ROUTES` is an explicit allowlist of OAS path templates for reporting-dimension and insights reads, kept in `platform/api` beside the guard. A new dimension's demo-readable routes are added to it in the same change that adds the dimension. Path matching is done on the template the generated client was called with, not on a string search of the final URL, so encoded or crafted segments cannot widen it.

## 401 Handling

```
signedIn request ──▶ 401 ──▶ accessToken({forceRefresh:true}) ──▶ retry once
                                     │ fails                          │ 401 again
                                     ▼                                ▼
                          session over: unauthorized        sessionRejected()
                          otherwise:    network             reject: unauthorized

demo request ──▶ 401 ──▶ invalidateDemoTenants(); demoRejected(); reject: unauthorized
```

- The retry replays a clone of the original request, taken before the first send, so request bodies survive.
- Auth & Session ends the session itself when a refresh is refused, so a failed `accessToken()` needs no `sessionRejected()`. If the session mode is still `signedIn` afterwards, the failure was temporary (for example, the user is offline) and the request rejects as `network`. The same applies when the token for a first send cannot be obtained.
- Concurrent requests that receive 401 share one forced refresh rather than each refreshing.
- What `sessionRejected` and `demoRejected` do (end the session and route to sign-in; return the visitor to the demo picker) is Auth & Session's.

## Error Mapping

| Condition | `ApiError.kind` | Carries |
|---|---|---|
| Local guard refusal | `refused` | `reason` |
| 401 after the retry, or any demo 401 | `unauthorized` | — |
| 403 | `forbidden` | API detail message if present |
| 404 | `notFound` | — |
| 409 | `conflict` | API detail |
| 400, 422 | `validation` | API detail and per-field messages when the body provides them (below) |
| 429 | `rateLimited` | `retryAfterSeconds` when the header is present |
| 5xx | `server` | status |
| Fetch rejected, timeout | `network` | `timedOut: boolean` |
| Caller aborted | `aborted` | — |

Error bodies are RFC 9457 Problem Details. A validation problem lists its failures in `errors`, each with a `pointer` (a JSON Pointer into the request body, such as `/name`) or a `parameter` (a route or query parameter name), a `code`, and a `detail` sentence. The client turns them into `fieldErrors`, keyed by the pointer, or by the parameter name when there is no pointer, each key holding the `detail` sentences in order. An entry without a string `detail`, or with neither a pointer nor a parameter, is left out of `fieldErrors`. Forms' `fieldPathForApiError` receives these keys.

Every `ApiError` for a request that was sent also carries a `reference` and a `request`:

- `reference` is the correlation ID of the attempt that failed: the response's `X-Correlation-Id` when the response has one, otherwise the value the client sent. A request that gets no response (a timeout or a network failure) still has a reference, the one it was sent with.
- `request` is the request's method, its path without the query string, such as `GET /v1/tenants/64656d6f0000000000000001/configuration`, and the response's status when one arrived. It never holds a header, a query parameter or a body.

A `refused` error was never sent, so it has a `request` and no `reference`; an `aborted` error has neither. The reference is what the UI shows the user beside a failure, so that the message on screen can be found in the API's log (see App Shell, Failure Containment).

Every error whose body is a JSON object also carries that body, as parsed, in `details.problem`, so an area can read its own problem types and extension members (for example, insights' `urn:opex:problem:insights-paused` with `resumesOn`). Area-specific meanings of an error are mapped by that area's `infrastructure` adapter from the `ApiError`; the API Client stays domain-free and never interprets `type` itself.

## Query Defaults

The API Client exports the TanStack Query defaults derived from its error classification, applied by the composition root:

- Queries retry up to 2 times, with backoff, only on `network`, `server`, and `rateLimited` (honoring `retryAfterSeconds`); never on other kinds.
- Mutations never retry automatically. Retry is a user action (see Forms).

## Decisions & Alternatives

| Decision | Chosen | Alternatives Considered | Rationale |
|---|---|---|---|
| OAS source in the build | Committed snapshot, types generated and git-ignored | Fetch the OAS at build time; commit generated types | A snapshot makes contract changes reviewable diffs and keeps Build free of network and cross-repo credentials; generating rather than committing types removes a second artifact that can drift. |
| How the client learns the session | `SessionCredentials` port implemented by Auth & Session, wired by the composition root | `platform/api` importing `platform/auth` directly | Keeps the two platform modules independent and lets tests drive every session mode with a fake. |
| Demo guard shape | Explicit allowlist of path templates plus `GET` and demo-tenant-list checks | Any `GET` under a demo tenant | An allowlist cannot silently admit a future sensitive read (e.g. improvement tickets) just because it is a `GET`. |
| Tenant containment | Local guard on the tenant path segment for `listed` scope | Rely on the API's 403 | The HLD's tenant-containment metric requires the UI never to send such a request; the API's 403 remains the real enforcement. |
| 401 recovery | One forced refresh, one replay, shared across concurrent requests | No retry; retry per request | Covers clock skew and early revocation without a refresh storm; a second 401 means the session is genuinely gone. |
| How areas get the client | A React provider in `platform/api`, filled by the composition root | Areas creating their own clients; a module-level singleton | One client keeps one set of guards and one shared 401 refresh; a provider lets tests give each render its own client. |
| Contract before the snapshot exists | Per-module `apiPaths.ts` transcribed from the API's LLDs | Waiting for the OAS; hand-written types in the domain | The API's designs fix the shapes now; keeping them in `infrastructure` and deleting them on generation confines the risk to the adapters. |
| Correlating a failure with the API's log | A client-generated `X-Correlation-Id` on every send, carried on the `ApiError` as `reference` | Reading only the response's `X-Correlation-Id` header or the problem body's `correlationId` | A client-generated id exists even when no response arrives, so a timeout or network failure has a reference too; the API adopts and echoes a well-formed value, so both sides record the same id. |
| Timeout | 30 seconds per request | Browser default (none) | A hung request otherwise leaves a panel loading forever; 30 s comfortably exceeds normal API latency. |

## Open Questions & Future Decisions

### Deferred
1. Where the API publishes its OAS for `api:update` (URL or artifact), to be fixed with `opex-web-api`.
2. The final set of demo-readable reporting and insights routes, for `DEMO_READ_ROUTES`, from `opex-web-api`'s OAS.

## References

- `docs/high-level-design.md` — The OAS is the contract; Sessions; Key Design Decisions 7, 10
- `docs/intent/auth-session/auth-session-design.md` — implements `SessionCredentials`
- `opex-web-api` — OpenAPI Specification
