---
parent: high-level-design
prefix: ADMIN
---

# Tenant Administration

## Context and Design Philosophy

Tenant Administration is where editors, for their tenants, and the administrator, for any tenant, choose which source-system items `opex-web-api` records in the tenant configuration and `opex-collector-worker` collects: GitHub repositories, SonarQube projects, Jira projects, PagerDuty services, and future source systems. It configures *what* is collected, never *how* the collector authenticates. It is also where the administrator lists every tenant and creates new ones, each with a name and a tenant type.

Principles:

- **Configuration changes what the collector does.** Every save goes through the confirmed-save flow in Forms, removals are confirmed explicitly, and nothing is shown as saved until the API returns it.
- **Type it; collection shows whether it works.** Editors enter an item's identifier directly. The UI and `opex-web-api` check only its form; neither calls the source system. Whether the collector can reach the item shows in the collection status beside it, after the next collection run.
- **Each source system stands alone.** Source systems are configured and saved independently, so an edit to GitHub repositories never conflicts with a concurrent edit to Jira projects.
- **Publishing is deliberate.** A `DEMO` tenant's reporting data and insights are public. Choosing that type is an explicit, confirmed act, and members working in a demo tenant are always told it is public.

## Route and Access

- `/t/{tenantId}/settings`, shown in navigation as "Settings" to users for whom `can(user, 'editTenantConfiguration', tenant)` holds. Not available in the demo.
- Area descriptor: `id: 'tenant-administration'`, group `administration`, capability `editTenantConfiguration`, `availableInDemo: false`, `usesDateRange: false`.
- `/admin/tenants`, shown in navigation as "Tenants" to users for whom `can(user, 'manageTenants')` holds — the administrator only. It is not tenant-scoped. Area descriptor: `id: 'tenants'`, group `administration`, capability `manageTenants`, `availableInDemo: false`, `usesDateRange: false`; lazy-loaded so other users never download it.

## Page Layout

```
Settings · acme
┌─ GitHub repositories ──────────────────────────── 4 of 10 selected ─┐
│ acme/api     Collected · Collected through Nov 22, 2026   [Remove]   │
│ acme/web     Collection failed: Repository not accessible [Remove]   │
│ …                                                                    │
│ [ owner/name                                    ]  [Add]             │
│                                          [Discard]  [Save changes]  │
└──────────────────────────────────────────────────────────────────────┘
┌─ SonarQube projects ──────────────────────────── 2 of 10 selected ─┐
└──────────────────────────────────────────────────────────────────────┘
┌─ Jira projects ─┐  ┌─ PagerDuty services ─┐   …
```

One section per source system, in a fixed order. Each section is its own form (`formKey: tenant-config/{sourceSystem}`) with its own save bar.

The page header shows the tenant's name and type, read from `GET /v1/tenants/{tenantId}`; until it loads, or if it fails, the name is the area context's and the type is "—". For a tenant known to be `DEMO`, a banner above the sections reads "This is a public demo tenant. Anyone can view its reporting data and insights without signing in."

The sections are read with one `GET /v1/tenants/{tenantId}/configuration`, which always returns all four source systems, each as `{ items, version, updated }`; a source system never saved has no items and version 0.

## Source-System Registry

Source systems are declared in the module's domain as data, so adding one adds an entry, its adapter mapping, and its API support — not new page logic.

```ts
type SourceSystem = {
  id: 'github' | 'sonarqube' | 'jira' | 'pagerduty' | string;
  label: string;          // 'GitHub'
  itemNoun: string;       // 'repository' / 'repositories'
  identifierHint: string; // shown under the input, e.g. 'owner/name'
  identifierFormat: RegExp;
};
const MAX_ITEMS_PER_SOURCE_SYSTEM = 10;      // HLD § Business rules
const MAX_IDENTIFIER_LENGTH = 200;            // code points, as the API limits it
```

| Source system | Identifier | Format checked in the UI |
|---|---|---|
| GitHub | Repository, `owner/name` | `^[A-Za-z0-9-]+/[A-Za-z0-9._-]+$` |
| SonarQube | Project key | `^[A-Za-z0-9_.:-]+$` |
| Jira | Project key | `^[A-Z][A-Z0-9_]+$` |
| PagerDuty | Service ID | `^P[A-Z0-9]{6}$` |

These are the API's own format rules, checked in the UI for fast feedback; the API checks them again on save. Identifiers are at most 200 code points and are stored as typed. Whether the item exists is never checked on save: the collection status shows it.

## Editing a Source System

- **Current items** show the item's identifier as stored and its collection status (below).
- **Adding**: a text input with the source system's identifier hint and an "Add" button. An identifier that is longer than 200 code points, fails the format check, or is already in the list (compared ignoring case for GitHub; exactly otherwise) is not added, and the reason is shown under the input. Added items appear in the list marked "New" until saved.
- **The limit**: the section header shows "{n} of 10 selected"; at 10, the add control is disabled with "Remove an item to add another". The API enforces the same limit.
- **Removing** marks the item for removal in the form; nothing changes until save.
- **Saving** sends `PUT /v1/tenants/{tenantId}/configuration/{sourceSystem}` with the whole list and the version the form was loaded from. When the change removes items, a confirmation lists them first — "Collection will stop for: acme/legacy, acme/old-api. Data already collected stays visible." Additions alone save without a confirmation.
- **Items the API rejects**: a validation error the API points at one item (`/items/{index}`) appears against that item; every value is kept, and nothing is saved until the item is corrected or removed.
- **After save**: the section shows the source system as the API returned it, its new version, and "Saved. The next daily collection uses this list."
- **Conflict**: when the API answers `409` because someone saved the same source system since the form loaded, Forms' conflict flow applies, and "Load latest version" reloads the configuration. A restored draft carries the version it was started from, so a draft older than the stored list meets the same conflict on save.
- An empty source system is valid: saving zero items stops collection from that source system for the tenant.

### Collection status

For each item the API gives its latest collection run and the last day collected (`collectedThrough`), or nothing when no run exists. Only GitHub has a collector today, so only GitHub items show a status; items of other source systems show none.

| Latest run's status | Shown |
|---|---|
| none (GitHub) | "Not collected yet" |
| `COLLECTING`, `COLLECTED`, `AGGREGATING` | "Collecting" |
| `AGGREGATED` | "Collected" |
| `COLLECTION_FAILED`, `AGGREGATION_FAILED` | "Failed; will retry" |
| `COLLECTION_REJECTED`, `AGGREGATION_REJECTED` | "Collection failed", with the run's failure reason when the API provides one |
| any other | The status as the API sends it |

When `collectedThrough` is present, the item also shows "Collected through {date}", a calendar date shown as given.

## Tenants (Administrator)

```
Tenants                                                     [New tenant]
┌──────────────────────┬──────────┬──────────────────────────┐
│ Name                 │ Type     │ Tenant ID                │
├──────────────────────┼──────────┼──────────────────────────┤
│ Acme                 │ Customer │ 6b0480d6e2f8…  [Copy]    │
│ Acme demo            │ Demo     │ 6b0480d6e2f9…  [Copy]    │
└──────────────────────┴──────────┴──────────────────────────┘
```

- **List**: every tenant from `GET /v1/tenants`, following `nextCursor` to the end, in the API's order (by name), showing name, type, and tenant id with a copy button. Each name links to that tenant's Settings.
- **Type is read-only.** Wherever a tenant's type is shown, it cannot be edited; a note explains that a tenant's type is changed only by hand in MongoDB Atlas, because switching a tenant to `DEMO` publishes its data.
- **New tenant** opens a form (`formKey: tenants/new`) with:
  - **Name**: required; at most 100 characters, through Forms' counter; sent trimmed, and a name of only spaces is refused as empty. Names need not be unique.
  - **Type**: required radio group with no option preselected — `Customer`, `Sandbox` ("behaves like Customer; for testing"), and `Demo` ("its reporting data and insights are visible to anyone without signing in"). Submitting without a choice shows "Choose a tenant type".
- **Creating a `DEMO` tenant** asks for confirmation before the request is sent: "Create a public demo tenant? Anyone will be able to view {name}'s reporting data and insights without signing in."
- **Creating** sends `POST /v1/tenants` with `{ name, type }`; the API's validation errors at `/name` and `/type` appear against those fields.
- **After creation** (`201` from the API), the page's list and the shell's administrator tenant list are refreshed, so the switcher and tenant checks include the new tenant. The page shows the new tenant's name, type, and id, and the remaining manual step: "Create the Cognito group `tenant-{tenantId}` in the main user pool and add the tenant's editors to it", with a copy button for the group name, and a link to the new tenant's Settings. For a `DEMO` tenant it adds "It can take up to 10 minutes to appear in the public demo."
- The shell's administrator tenant-list query key (`TENANT_LIST_KEY`) lives in `shared/domain/tenant.ts`, beside `TenantSummary`, so the shell and this area name the same cache entry.

## Layers

| Layer | Contents |
|---|---|
| `domain/` | `SourceSystem` registry, `SourceItem`, `TenantSourceConfiguration`, `MAX_ITEMS_PER_SOURCE_SYSTEM`, the rule computing which items a change removes; `Tenant` (id, name, type) and `TenantType` (`DEMO`, `CUSTOMER`, `SANDBOX`) |
| `application/` | `TenantConfigurationRepository` port: `load(tenant)`, `save(tenant, sourceSystem, items, version)`; `TenantRepository` port: `tenant(tenantId)`, `list()`, `create(name, type)` |
| `infrastructure/` | Adapters over the API client, with request and response shapes transcribed from `opex-web-api`'s `tenant-configuration` design until the OAS snapshot exists; maps each item's collection status |
| `ui/` | Settings page, one `useConfirmedForm` per source system, removal confirmation, demo banner; Tenants page and New tenant form |

## Decisions & Alternatives

| Decision | Chosen | Alternatives Considered | Rationale |
|---|---|---|---|
| How items are entered | Typed identifier, format-checked in the UI and by the API | Picking from a list of candidates fetched from each source system; checking existence on save | The API holds no source-system credentials and never calls a source system. The collection status shows an unreachable item after the next run. |
| Save unit | One source system at a time | The whole tenant configuration in one save | Smaller saves conflict less, and a failure in one source system does not block the others. |
| Removal confirmation | Required when a save removes items | None; confirm every save | Removal stops collection, which is the consequential change; confirming additions too would train people to click through. |
| Per-item status | The latest run's status in words, and the last day collected | Not shown; the raw status | Editors need to see that a configured item is actually being collected. Worker status names describe the pipeline, not what the editor should conclude. |
| Unknown run status | Shown as sent | Hidden; treated as a failure | The workers own the statuses and may add some; showing it as-is is honest and needs no UI release. |
| Per-run history | Not shown | A runs list per item from `GET …/collection-runs` | The latest run and last day collected answer "is it working?"; history is for diagnosing, which the run's id in the workers' logs serves. |
| Tenant type on creation | Required choice, no default; confirmation for `DEMO` | Default to `CUSTOMER` | A default makes the choice easy to skip; `DEMO` publishes data, so it must be chosen and confirmed deliberately. |
| Changing a tenant's type | Not offered in the UI | An edit control | The API does not allow it; the change is a manual act in MongoDB Atlas so that publishing a tenant's data is never one click away. |

## Open Questions & Future Decisions

### Deferred
1. A per-item collection-run history, from `GET /v1/tenants/{tenantId}/collection-runs`.
2. Collection status for SonarQube, Jira, and PagerDuty items, which arrives with their collectors.

## References

- `docs/high-level-design.md` — Business rules; Writes; Roles and tenants
- `docs/intent/forms/forms-design.md` — confirmed save, count limits, conflicts
- `docs/intent/app-shell/app-shell-design.md` — area descriptor, navigation, `TenantDirectory`
- `opex-web-api`: `docs/intent/tenant-configuration/tenant-configuration-design.md` (tenants, configuration, collection status); `docs/intent/api-conventions/api-conventions-design.md` (validation problems, `409`)
- `opex-collector-worker`: `docs/intent/job-executions/job-executions-design.md` (run statuses)
