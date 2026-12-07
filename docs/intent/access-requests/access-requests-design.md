---
parent: high-level-design
prefix: ACCESS
---

# Access Requests

## Context and Design Philosophy

There is no self sign-up. A person who wants an editor account asks for one through a public form; `opex-web-api` stores the request and emails the administrator, who reads requests in the UI and creates accounts in Cognito. Access Requests owns the public form and the administrator's read-only list.

Principles:

- **Reveal nothing.** The form's response is the same whenever the API accepts a request, whether the email already has an account, a request is already pending, or the honeypot was filled. The form is not a way to probe who uses OpEx.
- **Reachable from everywhere, guarded by the API.** Anyone can submit, in any session state, with no `Authorization` header. Throttling, spam handling, and validation are the API's.
- **Submitted text is data, never markup.** What a requester types is shown to the administrator as plain text.

## Public Form

Route: `/request-access`, linked from the landing page, the demo indicator, the sign-in pages, and the "no access yet" page. It is a page in the registry (`requires: 'any'`), loaded lazily.

The fields and limits follow `opex-web-api`'s access-requests contract. Limits count Unicode code points, through Forms' counters; the API trims every field but `website` before checking it.

| Field (`body`) | Input | Client validation |
|---|---|---|
| Email (`email`) | `type="email"`, `autocomplete="email"` | Required; at most 254 characters; the API's shape: printable ASCII without spaces or `@` before one `@`, then a dotted domain of letters, digits, and hyphens |
| Name (`name`) | text, `autocomplete="name"` | Required; at most 100 |
| Company (`company`) | text, `autocomplete="organization"` | Required; at most 100 |
| Role at the company (`role`) | text, `autocomplete="organization-title"` | Required; at most 100 |
| Team you want access to (`team`) | text | Optional; at most 100 |
| Reason (`reason`) | textarea | Required; at most 2,000 |
| Honeypot (`website`) | Hidden text input, off-screen, `tabindex="-1"`, `aria-hidden="true"`, `autocomplete="off"` | None; submitted as is |

- "Required" means not blank once trimmed. Leading and trailing whitespace is sent as typed; the API trims it.
- When a signed-in user opens the form, Email is pre-filled from their session and remains editable.
- Submission is `POST /v1/access-requests` with no `Authorization` header in every session state (API Client rule). The form uses Forms' confirmed-save flow with `keepsDrafts: false`, so it writes no draft in any state, and is disabled while submitting.
- **Accepted** (`201`): the form is replaced by "Thanks — your request has been sent. If it's approved, you'll receive an email with a temporary password." The confirmation does not echo the submitted values. Below it, "Back" returns to the previous page when the form was reached from inside the app, and otherwise "Go to OpEx" links to `/`.
- **Validation errors** (`400`): each error's pointer (`/email`, `/name`, …) places it on the field of the same name; any other error appears in the summary. Input kept.
- **Rate limited** (`429`, the API's daily cap): Forms' rate-limited message; input kept.
- **Network or server failure**: input kept, retry offered.

## Administrator's List

Route: `/admin/access-requests`, shown only when `can(user, 'readAccessRequests')`. It is not tenant-scoped. Area descriptor: `id: 'access-requests'`, group `administration`, label "Access requests", scope `global`, capability `readAccessRequests`, `availableInDemo: false`, `usesDateRange: false`; lazy-loaded so non-administrators never download it.

```
Access requests                              [ ] Show suspected spam
┌──────────────────┬─────────────┬──────────────┬──────────┬───────────────────────┐
│ Submitted        │ Name        │ Email        │ Company  │ Team · Role · Reason  │
├──────────────────┼─────────────┼──────────────┼──────────┼───────────────────────┤
│ 23 Nov, 09:14    │ Dana Smith  │ dana@… [Copy]│ Acme     │ EM · We'd like to… ▸  │
└──────────────────┴─────────────┴──────────────┴──────────┴───────────────────────┘
                                                    ‹ Newer   Older ›
```

- `GET /v1/access-requests` serves `{ items, nextCursor }`, newest first, 25 to a page. "Older" requests the page at `nextCursor` and is shown only when `nextCursor` is not `null`. "Newer" returns to the page before, from the cursors already visited in this view, and is shown only past the first page. The UI never loads every request to page or filter locally.
- The API has no search, so the list shows no search box.
- "Show suspected spam" lists the requests the API marked as suspected spam (`suspectedSpam=true`) instead of the others, so a real request whose browser filled the hidden field can still be found. Changing it returns to the first page.
- An empty page reads "No access requests yet", or "No suspected spam" while showing suspected spam.
- Submitted time is shown in the administrator's time zone. A missing team shows "—".
- The reason is truncated to one line and expands in place with "Show more"; "Show less" collapses it.
- "Copy" copies the email for creating the user in Cognito and says "Copied", or "Couldn't copy" if the browser refuses.
- Every requester-supplied value is rendered as plain text: no HTML, no Markdown, no auto-linking of URLs.
- The list is read-only. Approving means creating the user in Cognito, outside the UI.
- A failed page load shows the shell's data-failure presentation with retry.

## Layers

| Layer | Contents |
|---|---|
| `domain/` | `AccessRequestDraft` (form values), `AccessRequest` (as listed), the field limits, the email shape |
| `application/` | `AccessRequestRepository` port: `submit(draft)`, `list({ cursor, suspectedSpam })` → `{ requests, nextCursor }` |
| `infrastructure/` | `apiPaths.ts` (standing in for generated types), the adapter over the API client, mapping `{ id, email, name, company, role, team, reason, submittedAt }` to `AccessRequest`; `team: null` becomes no team |
| `ui/` | Public form page, confirmation, administrator's list |

The module's `index.ts` exports two lazy loaders, one for the public form page and one for the administrator's list, and imports nothing else statically, so each loads as its own chunk and the public form never downloads the list. The registry in `src/app/areas.ts` holds the descriptors that use them.

## Decisions & Alternatives

| Decision | Chosen | Alternatives Considered | Rationale |
|---|---|---|---|
| Spam control in the UI | Honeypot field only; everything else at the API | CAPTCHA; client-side throttling | A CAPTCHA needs a third-party script, which the Content Security Policy excludes; client-side throttling is trivially bypassed. The API is where throttling can actually hold. |
| Response to accepted requests | One identical confirmation | Tell the user if they already have an account or a pending request | Distinct responses would let anyone test whether an email is known to OpEx. |
| Rendering requester text | Plain text only | Markdown; auto-linked URLs | The administrator is the most privileged user; rendering untrusted text as anything but text invites injection and phishing links. |
| Suspected spam | A switch between the two lists the API serves | Showing only non-spam; mixing both | Hiding the marked list would lose a real request whose browser autofilled the honeypot; mixing them puts bot traffic back in front of the administrator. |
| Paging back | Cursors visited in this view, kept in memory | Cursors in the URL; offset paging | The API pages forward only, by opaque cursor; a cursor in the URL would make a stale bookmark into an error page. |
| Pre-filling email when signed in | Pre-filled, editable | Not pre-filled; locked | Saves typing for an editor requesting another tenant, without assuming they want the same address. |

## Open Questions & Future Decisions

### Deferred
1. Whether requests carry statuses the administrator can set (HLD open question). The list is read-only until that is decided.

## References

- `docs/high-level-design.md` — Access requests; Non-Goals (managing users)
- `docs/intent/forms/forms-design.md` — confirmed save; no drafts for this form
- `docs/intent/api-client/api-client-design.md` — unauthenticated `POST /v1/access-requests`
