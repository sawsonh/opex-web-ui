# App Shell — EARS Specs

Design: `app-shell-design.md`

## Composition

- [x] **SHELL-COMP-001**: When the application starts, the composition root shall, in order, parse the profile configuration, create the sign-in adapter and wait for session restore and tab handoff to settle, create the API client and query client, register the area descriptors, and render the router.
- [x] **SHELL-COMP-002**: The App Shell shall build navigation and area routes only from the area descriptors listed in `src/app/areas.ts`, and shall import no area module's internals.
- [x] **SHELL-COMP-003**: The App Shell shall load each area's component lazily, on first navigation to that area.
- [x] **SHELL-COMP-004**: The App Shell shall render every area and page inside an area context giving its active tenant or `null`, the active tenant's display name or `null`, its resolved date range or `null`, the signed-in user's email or `null`, and a `may(capability)` check answering `can(user, capability, activeTenant)`.
- [x] **SHELL-COMP-005**: The area context shall give today's date in the user's local time zone, from the App Shell's clock.
- [x] **SHELL-COMP-006**: The App Shell shall provide, around every area and page, a metric catalog holding the `reportingArea` entry of each registered area descriptor that has one, in registry order.

## Routes

- [x] **SHELL-ROUTE-001**: While the session is in the `none` state, `/` shall show the landing page with "View demo", "Sign in", and "Request access".
- [x] **SHELL-ROUTE-002**: While the session is in the `signedIn` state, `/` shall redirect to the user's home.
- [x] **SHELL-ROUTE-003**: The user's home shall be `/t/{activeTenant}` for a user with a role and at least one tenant choice; `/admin/tenants` for the administrator when the API lists no tenants; and the "no access yet" page otherwise.
- [x] **SHELL-ROUTE-004**: When `/t/{tenantId}` or `/demo/{tenantId}` is opened without an area, the App Shell shall redirect to the first area the session may see for that tenant.
- [x] **SHELL-ROUTE-005**: When a route that requires the `signedIn` state is opened in the `none` or `demo` state, the App Shell shall navigate to `/admin/sign-in` for a route under `/admin/` and to `/sign-in` otherwise, with that route as return-to in the `returnTo` query parameter.
- [x] **SHELL-ROUTE-006**: When a route matches no defined route, the App Shell shall show a not-found page with a link home.
- [x] **SHELL-ROUTE-007**: When a route requires a capability the session lacks for the route's tenant, the App Shell shall show a not-permitted page and omit the area from navigation.

## Demo routes

- [x] **SHELL-DEMO-001**: When `/demo` is opened and the demo-tenant list has exactly one tenant, the App Shell shall redirect to `/demo/{tenantId}` for that tenant.
- [x] **SHELL-DEMO-002**: When `/demo` is opened and the demo-tenant list has several tenants, the App Shell shall show a picker listing them by name in the API's order.
- [x] **SHELL-DEMO-003**: When `/demo` is opened and the demo-tenant list is empty, the App Shell shall show "No demo is available right now" with "Sign in" and "Request access".
- [x] **SHELL-DEMO-004**: When `/demo` is opened after a demo read was rejected, the App Shell shall also show "That demo is no longer available".
- [x] **SHELL-DEMO-005**: When a `/demo/{tenantId}` route names a tenant not in the demo-tenant list, the App Shell shall show a not-found page and send no reads for that tenant.
- [x] **SHELL-DEMO-006**: While the session is in the `demo` state, the App Shell shall show only areas whose descriptor has `availableInDemo: true`.
- [x] **SHELL-DEMO-007**: While the session is in the `demo` state, the App Shell shall show a non-dismissible bar reading "You're viewing a demo" with "Request access" and "Sign in", and shall show no user menu.
- [x] **SHELL-DEMO-008**: While the session is in the `demo` state and there are several demo tenants, the tenant switcher shall list only the demo tenants.

## Tenant selection

- [x] **SHELL-TENANT-001**: When a `/t/` or `/demo/` route's `{tenantId}` is not 24 lowercase hexadecimal characters, the App Shell shall show the not-found page and send no request.
- [x] **SHELL-TENANT-002**: When a signed-in editor opens a `/t/{tenantId}` route for a tenant not in their listed tenants, the App Shell shall show a not-permitted page and send no request for that tenant.
- [x] **SHELL-TENANT-003**: When the administrator opens a `/t/{tenantId}` route for a tenant not in the loaded tenant list, the App Shell shall reload the tenant list once, and only if the tenant is still absent show a not-permitted page and send no further request for that tenant.
- [x] **SHELL-TENANT-004**: While the administrator is signed in, the App Shell shall load the API's tenant list once per session as the administrator's tenant choices.
- [x] **SHELL-TENANT-005**: If the administrator's tenant list fails to load, then `/t/` routes shall show the failure with a retry, while `/admin/access-requests` and `/admin/tenants` remain usable.
- [x] **SHELL-TENANT-006**: The App Shell shall show each tenant by its name from the API, and by its tenant id until the name has loaded or if it fails to load.
- [x] **SHELL-TENANT-007**: While the session is `signedIn` and the active tenant's type is known to be `DEMO`, the top bar shall show a "Public demo" badge beside the tenant name, on every area of that tenant, explaining that anyone can view its reporting data and insights without signing in; while the type is unknown, it shall show no badge and block nothing.
- [x] **SHELL-TENANT-008**: While the session is `signedIn`, the App Shell shall show the tenant switcher only when the user has more than one tenant choice, as a searchable list.
- [x] **SHELL-TENANT-009**: When the user switches tenant, in the `signedIn` or `demo` state, the App Shell shall keep the current area, date range, and granularity, and drop every other query parameter.
- [x] **SHELL-TENANT-010**: When a signed-in user arrives at home, the App Shell shall choose as active tenant the tenant last used in this browser if the user may still see it, and otherwise the first of the user's tenant choices.
- [x] **SHELL-TENANT-011**: If reading or writing the last-used tenant in `localStorage` fails, then the App Shell shall fall back to the first tenant choice without error.
- [x] **SHELL-TENANT-012**: The tenant directory adapter shall read the administrator's tenant list from `GET /v1/tenants`, 100 tenants a page, following `nextCursor` until it is `null`, and one tenant's details from `GET /v1/tenants/{tenantId}`, mapping each tenant's `id`, `name`, and `type` to a tenant summary.

## Date range

- [x] **SHELL-RANGE-001**: The date range domain logic shall resolve presets against today's calendar date in the browser's time zone: `last-7-days` to today − 6 through today, `last-30-days` to today − 29 through today, `last-90-days` to today − 89 through today, `last-quarter` to the first through last day of the previous calendar quarter, and `year-to-date` to 1 January of the current year through today, all inclusive.
- [x] **SHELL-RANGE-002**: The date range domain logic shall have no dependency on React or browser APIs other than receiving today's date as input.
- [x] **SHELL-RANGE-003**: While an area whose descriptor has `usesDateRange: true` is shown, the top bar shall show the date range control, and the range shall be read from and written to the query string as `range={preset}` or `from={date}&to={date}`.
- [x] **SHELL-RANGE-004**: When the query string has no range, the App Shell shall use `last-30-days`.
- [x] **SHELL-RANGE-005**: The App Shell shall display the resolved start and end dates beside a preset's name.
- [x] **SHELL-RANGE-006**: When a link with a preset range is opened, the App Shell shall resolve the preset against the current date rather than the date the link was made.
- [x] **SHELL-RANGE-007**: If the query string's range is unparsable, or a custom range has `from` after `to`, `to` after today, or more than 366 days, then the App Shell shall replace it with the default range and tell the user the link's range was not valid.
- [x] **SHELL-RANGE-008**: When the user changes the date range, the App Shell shall push a browser history entry.
- [x] **SHELL-RANGE-009**: The App Shell shall display instants received from the API in the browser's time zone, and calendar dates received from the API as given.
- [x] **SHELL-RANGE-010**: The custom range control shall not accept a range of more than 366 days, and shall say why.
- [x] **SHELL-RANGE-011**: The App Shell's navigation links to tenant areas shall keep the current date range and granularity and drop every other query parameter.

## Layout

- [x] **SHELL-LAYOUT-001**: Where the profile is `LOCAL` or `QA`, the top bar shall show the profile name beside the logo; where the profile is `PROD`, it shall not.
- [x] **SHELL-LAYOUT-002**: While the session is `signedIn`, the user menu shall show the user's email and "Sign out", and also "Change password" for Cognito sessions.
- [x] **SHELL-LAYOUT-003**: When the route changes, the App Shell shall set the document title to "{area} · {tenant} · OpEx" and move focus to the page's main heading.

## Failure containment

- [x] **SHELL-FAIL-001**: If an area throws while rendering, then the App Shell shall show "This section failed to load" with a retry in place of that area, keeping the top bar and navigation working.
- [x] **SHELL-FAIL-002**: If an area's code chunk fails to load, then the App Shell shall show "A new version of OpEx is available" with a reload button.
- [x] **SHELL-FAIL-003**: The App Shell shall provide shared presentational components for an `ApiError` of kind `forbidden` ("Your account isn't permitted to do this"), `refused` ("Something went wrong", logged without request details), and `network` or `server` ("Couldn't load this data" with retry), for areas to render in place of the failed data.
- [x] **SHELL-FAIL-004**: The App Shell shall render nothing in place of data whose request was aborted.
- [x] **SHELL-FAIL-005**: When the `DataFailure` component shows a `defect` or `unavailable` failure whose `ApiError` has a `reference`, it shall show "Reference: {reference}" below the message as selectable text, in every profile.
- [x] **SHELL-FAIL-006**: While the failure detail is enabled, when the `DataFailure` component shows a `defect` or `unavailable` failure whose `ApiError` has a `request`, it shall show one line below the reference reading `{method} {path} → {outcome}`, where the outcome is the response status followed by the problem body's `detail` when it is a string, `timed out after 30 s` for a timeout, `no response` for any other network failure, and `not sent (refused: {reason})` for a refusal.
- [x] **SHELL-FAIL-007**: The composition root shall enable the failure detail when `ProfileConfig.profile` is `LOCAL`, and only then.
- [x] **SHELL-FAIL-008**: When the `DataFailure` component logs a defect to the console, it shall include the failure's kind and its reference when it has one, and no method, path, status or problem detail.
