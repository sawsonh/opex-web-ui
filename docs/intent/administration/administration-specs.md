# Tenant Administration — EARS Specs

Design: `administration-design.md`

## Settings: access and layout

- [x] **ADMIN-SET-001**: The Settings area descriptor shall have id `tenant-administration`, group `administration`, capability `editTenantConfiguration`, `availableInDemo: false`, and `usesDateRange: false`, at `/t/{tenantId}/settings`.
- [x] **ADMIN-SET-002**: The Settings page shall show one section per source system in the registry, in registry order, each a separate form with key `tenant-config/{sourceSystem}` and its own save controls.
- [x] **ADMIN-SET-003**: The Settings page header shall show the tenant's name and type from `GET /v1/tenants/{tenantId}`, showing the area context's tenant name and "—" for the type until it loads or if it fails, without blocking the page.
- [x] **ADMIN-SET-004**: When the tenant's type is known to be `DEMO`, the Settings page shall show above its sections "This is a public demo tenant. Anyone can view its reporting data and insights without signing in."
- [x] **ADMIN-SET-005**: The source-system registry shall declare GitHub (repository, `owner/name`, `^[A-Za-z0-9-]+/[A-Za-z0-9._-]+$`), SonarQube (project key, `^[A-Za-z0-9_.:-]+$`), Jira (project key, `^[A-Z][A-Z0-9_]+$`), and PagerDuty (service ID, `^P[A-Z0-9]{6}$`), each with its label, item noun, identifier hint, and identifier format.
- [x] **ADMIN-SET-006**: The Settings page shall load every section from one `GET /v1/tenants/{tenantId}/configuration`, each section starting from its source system's items and version as served.

## Settings: editing a source system

- [x] **ADMIN-EDIT-001**: Each Settings section shall list the source system's configured items by identifier as the API stores them, each with its collection status.
- [x] **ADMIN-EDIT-002**: When the user enters an identifier and chooses "Add" in a Settings section, the section shall add it to the list marked "New" if it matches the source system's identifier format and is not already listed.
- [x] **ADMIN-EDIT-003**: If an identifier entered in a Settings section is longer than 200 code points, fails the source system's identifier format, or is already listed (compared ignoring case for GitHub and exactly otherwise), then the section shall not add it and shall show the reason under the input.
- [x] **ADMIN-EDIT-004**: Each Settings section shall show "{n} of 10 selected" for its source system, and while 10 items are listed, shall disable adding with "Remove an item to add another".
- [x] **ADMIN-EDIT-005**: When the user removes an item in a Settings section, the section shall mark it for removal without sending a request until the user saves.
- [x] **ADMIN-EDIT-006**: When the user saves a Settings section whose changes remove items, the section shall first ask for confirmation listing them — "Collection will stop for: {items}. Data already collected stays visible." — and send the request only if the user confirms.
- [x] **ADMIN-EDIT-007**: When the user saves a Settings section whose changes only add items, the section shall send the request without a confirmation.
- [x] **ADMIN-EDIT-014**: When a Settings section saves, it shall send `PUT /v1/tenants/{tenantId}/configuration/{sourceSystem}` with the whole list, in order, and the version the section was loaded from.
- [x] **ADMIN-EDIT-008**: When the API rejects a Settings save with a validation error pointing at `/items/{index}`, the section shall show the error against that item and keep every value.
- [x] **ADMIN-EDIT-009**: When the API confirms a Settings save, the section shall show the source system as the API returned it, take its new version, and state "Saved. The next daily collection uses this list."
- [x] **ADMIN-EDIT-010**: A Settings section shall allow saving with zero items.
- [x] **ADMIN-EDIT-011**: For a GitHub item, a Settings section shall show its latest collection run's status as "Not collected yet" when there is no run, "Collecting" for `COLLECTING`, `COLLECTED`, or `AGGREGATING`, "Collected" for `AGGREGATED`, "Failed; will retry" for `COLLECTION_FAILED` or `AGGREGATION_FAILED`, "Collection failed" with the run's failure reason when provided for `COLLECTION_REJECTED` or `AGGREGATION_REJECTED`, and any other status as sent.
- [x] **ADMIN-EDIT-012**: When an item's collection status has a `collectedThrough` date, the Settings section shall show "Collected through {date}" with the calendar date as given; for items of source systems other than GitHub, it shall show no collection status.
- [x] **ADMIN-EDIT-013**: When the API answers a Settings save with `409`, the section shall present Forms' conflict flow, whose "Load latest version" reloads the tenant's configuration and replaces the section's values and version.

## Tenants (administrator)

- [x] **ADMIN-TEN-001**: The Tenants area descriptor shall have id `tenants`, group `administration`, capability `manageTenants`, `availableInDemo: false`, and `usesDateRange: false`, at `/admin/tenants`, loaded lazily.
- [x] **ADMIN-TEN-002**: The Tenants page shall list every tenant from `GET /v1/tenants`, following `nextCursor` until it is null, in the API's order, showing name, type, and tenant id with a copy button, each name linking to that tenant's Settings.
- [x] **ADMIN-TEN-003**: Wherever Tenant Administration shows a tenant's type, it shall be read-only, with a note that the type is changed only by hand in MongoDB Atlas.
- [x] **ADMIN-TEN-004**: The New tenant form shall require a name of at most 100 characters, sent trimmed and treated as empty when only spaces, and a type chosen from `Customer`, `Sandbox`, and `Demo` with no option preselected; submitting without a type shall show "Choose a tenant type".
- [x] **ADMIN-TEN-005**: When the administrator submits the New tenant form with type `Demo`, the form shall first ask "Create a public demo tenant? Anyone will be able to view {name}'s reporting data and insights without signing in." and send the request only if confirmed.
- [x] **ADMIN-TEN-006**: When the API confirms a new tenant, Tenant Administration shall invalidate its own tenant list and the shell's administrator tenant list, and the Tenants page shall show its name, type, and tenant id, the instruction to create the Cognito group `tenant-{tenantId}` in the main user pool and add the tenant's editors to it, a copy button for the group name, a link to the tenant's Settings, and, for a `DEMO` tenant, "It can take up to 10 minutes to appear in the public demo."
- [x] **ADMIN-TEN-007**: When the New tenant form saves, it shall send `POST /v1/tenants` with `{ name, type }`, and show the API's validation errors at `/name` and `/type` against those fields.

## Layers

- [x] **ADMIN-LAYER-001**: The Tenant Administration domain layer (source-system registry, items, configuration, tenants, tenant types, the 10-item limit) shall have no dependency on React or HTTP.
