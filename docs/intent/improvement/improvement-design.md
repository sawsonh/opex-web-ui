---
parent: high-level-design
prefix: DMAIC
---

# Improvement

## Context and Design Philosophy

Improvement is where a tenant's team carries a bad metric to a verified fix, structured as DMAIC (Define, Measure, Analyze, Improve, Control). An **RCA ticket** is one improvement effort: its title, the problem, the metric it targets and which direction counts as better, a baseline period, the root-cause write-up, and a control period. An **action ticket** is one corrective action belonging to an RCA ticket, open or done.

`opex-web-api` owns the tickets (its `improvement` design): it stores them, enforces the phase gates, refuses changes to closed tickets and stale writes, and computes verification. RCA tickets are opened from the Improvement area, from a reporting dimension's chart, or by anomaly feedback in Insights for each legitimate issue.

Editors, for their tenants, and the administrator, for any tenant, read, create, and advance tickets. There is no demo access.

Principles:

- **The stored ticket is the truth.** The page shows the ticket the API last returned. Phase, state, and verification change only through the API, and the page shows what it answered.
- **Show what a move needs before it is refused.** The page knows the phase gates, so a forward move names the fields it still needs instead of failing on click. The API's refusal is still handled, because the stored ticket can change underneath.
- **Verification is read, never entered.** The page shows the API's outcome with the baseline value, control value, and change behind it. Nothing in the UI sets or implies a verified state.
- **Metrics are named the way the dimensions name them.** A ticket's metric is a reporting dimension's route segment and metric id, and its label, unit, and better direction come from that dimension's own definitions, not a copy.

## Route and Access

- `/t/{tenantId}/improvement`, shown in navigation as "Improvement" to users for whom `can(user, 'viewImprovement', tenant)` holds.
- Area descriptor: `id: 'improvement'`, group `improvement`, label "Improvement", scope `tenant`, path `improvement`, capability `viewImprovement`, `availableInDemo: false`, `usesDateRange: false`, lazy-loaded.
- Search parameters:

| Parameter | Shows |
|---|---|
| none | The ticket list, filtered to open tickets |
| `state=CLOSED` or `state=ALL` | The list filtered to closed tickets, or every ticket; any other value is ignored, as if absent |
| `ticket={rcaTicketId}` | That RCA ticket beside the list. A value that isn't 24 lowercase hexadecimal characters is ignored, as if absent. One the API answers `404` for shows "This ticket doesn't exist." with a link to the list. |
| `new` | The new-ticket form beside the list, prefilled from `area`, `metric`, and `project` when present (see *Opening a Ticket from a Chart*). It takes precedence over `ticket`. For users who can't write tickets it is ignored, as if absent. |

- Creating and editing controls appear only when `may('writeImprovementTickets')`. Others with `viewImprovement` see the same pages read-only. Today both capabilities are held by the same users; the split keeps a future read-only role possible.
- No improvement route is a demo read route.

## Page Layout

```
Improvement · acme
┌ RCA tickets ─────────────────────────┐ ┌ PR cycle time doubled in payments-api ───────────┐
│ [Open] [Closed] [All]   [New ticket] │ │ Define › Measure › Analyze › [Improve] › Control │
│ PR cycle time doubled…  Improve   ●  │ │ Open · Opened Nov 3, 2026 · Updated Dec 1, 2026  │
│   PR Cycle Time (mean) · acme/pay…   │ │ [Move to Control]  Move back to [Analyze ▾][Move]│
│ Review waits grew       Define       │ │ [Close ticket]                                   │
│   No metric yet · From insights      │ │                                                  │
│ [Show older tickets]                 │ │ From anomaly feedback: observation  [Open report]│
└──────────────────────────────────────┘ │ Title, Problem, Dimension/Metric/Scope, Goal,    │
                                         │ Baseline, Root cause, Control   [Save changes]   │
                                         │                                                  │
                                         │ Verification (Control only)                      │
                                         │ Action tickets                                   │
                                         │   Split the review rota   Done   [Edit][Reopen]  │
                                         │   [Add an action]                                │
                                         └──────────────────────────────────────────────────┘
```

### Ticket list

`GET …/improvement/rca-tickets?limit=25[&state=OPEN|CLOSED]`, newest first. With `state=ALL` the filter is not sent. "Show older tickets" fetches the next page by `nextCursor` and appends it. Each entry links to `?ticket={id}` (keeping `state`) and shows:

- the title;
- the phase in words, and "Closed" when closed;
- the metric's label and scope, or "No metric yet";
- "From insights" when the ticket was opened by anomaly feedback;
- "Opened {local date}".

The shown ticket's entry is marked `aria-current`. With no tickets: "No open tickets.", "No closed tickets.", or "No tickets yet.", by filter. If the list can't be read, it shows the failure and a retry, and the ticket beside it still shows.

### RCA ticket

`GET …/improvement/rca-tickets/{rcaTicketId}`. The ticket is a region named by its title, and shows, in order:

1. **Phase track:** the five phases in order, the current one marked (`aria-current="step"`), and the state, "Open" or "Closed". Below it, "Opened {local date}" and "Updated {local date}".
2. **Phase and state controls** (writers only; see *Phases and State*).
3. **Origin**, for a ticket opened by anomaly feedback: "Opened from anomaly feedback", the anomaly's observation, its scope and direction ("Up"/"Down"), and "Open the report", which links to the Insights report (`insights?report={reportId}`).
4. **Ticket form** (see *Editing an RCA Ticket*). Read-only users and closed tickets see the same fields as text.
5. **Verification**, while the ticket is in Control (see *Verification*).
6. **Action tickets** (see *Action Tickets*).

| Phase | Shown as |
|---|---|
| `DEFINE` | Define |
| `MEASURE` | Measure |
| `ANALYZE` | Analyze |
| `IMPROVE` | Improve |
| `CONTROL` | Control |
| any other | the value as sent, with no controls to move from it |

## Metric Catalog

A ticket's `metric` is `{ area, metric, project }`: the reporting dimension's route segment, the metric's id (its route segment), and a source item of that dimension, or `null` for the whole tenant. Improvement shows and chooses metrics from a catalog that the reporting dimensions contribute:

```ts
type ReportingAreaCatalog = {
  area: string;                         // 'development-velocity'
  title: string;                        // 'Development Velocity'
  sourceItems: {
    path: string;                       // 'repositories': GET …/{area}/{path}
    label: string;                      // 'Repository'
    all: string;                        // 'All repositories': the label of project null
  };
  metrics: readonly DimensionMetric[];  // id, label, unit, betterDirection, …
};
```

- Each reporting dimension exports its catalog entry, built from the same metric definitions its page uses, and its area descriptor carries it as `reportingArea`. The shell collects the entries of the registered areas, in registry order, and provides them through `MetricCatalogProvider`. Improvement reads them with `useMetricCatalog()`. Both live in `shared/charting`, beside `DimensionMetric`.
- A ticket whose `area` or `metric` isn't in the catalog shows it as "{area} / {metric}". Its values are shown as plain numbers. Saving the ticket keeps that metric unless the user chooses another.
- The scope choices are "{all}" (`project: null`) and the dimension's source items from `GET …/{area}/{path}`, with `from` 365 days before today and `to` today. The API lists configured source items together with those that have data in that range. A stored `project` missing from that list stays a choice, so opening a ticket never changes its scope.
- If the source items can't be read, the scope choices are "{all}" and the stored `project`, if any, with the failure and a retry beside the select.
- Adding a reporting dimension adds its catalog entry with it, and no Improvement change is needed for it to be chosen on a ticket.

## Creating an RCA Ticket

"New ticket" (writers only) opens `?new`. The form (`formKey: improvement/new`) has:

| Field | Control | Rule |
|---|---|---|
| Title | Text field | Required; 1–200 code points after trimming |
| Problem | Text area | Optional; at most 4,000 code points |
| Dimension, Metric, Scope | Three selects | Optional as a group. Choosing a dimension offers its metrics; choosing a metric offers its scopes, "{all}" first. Changing the dimension clears the metric and scope. A metric chosen without a scope is for the whole tenant. |
| Goal | Radios "Decrease" / "Increase" | Optional. When a metric is chosen while the goal is unset, the goal is set to the metric's better direction (`LOWER` → Decrease, `HIGHER` → Increase), as the API would. A metric with no better direction leaves the goal unset, for the user to choose. The user can change it. |

`POST …/improvement/rca-tickets` with `{ title, problem, metric, goal }`. Text is sent trimmed, and an empty problem is sent as `null`. On `201` the page invalidates the list and opens `?ticket={id}`.

## Editing an RCA Ticket

One form per ticket (`formKey: improvement/rca/{rcaTicketId}`), with the creation fields plus:

| Field | Control | Rule |
|---|---|---|
| Baseline | Start and end date | Both or neither ("Choose both dates or neither."). Start on or before end ("The start must be on or before the end."). At most 366 days, counting both ends ("Choose at most 366 days."). |
| Root cause | Text area | Optional; at most 4,000 code points |
| Control | Start and end date | As the baseline, and the start must be after the baseline's end ("The control period must start after the baseline ends.") |

- **Fields a phase depends on.** A field a phase gate needs can't be emptied while the ticket is in or past that phase: metric and goal from Measure on, baseline from Analyze on, root cause from Improve on. The form marks such a field "Needed from the {Phase} phase on." and blocks saving while it is empty.
- **Saving.** `PUT …/rca-tickets/{rcaTicketId}` with every field and the `version` of the ticket the form was loaded from. The version travels in the form's values, so a restored draft keeps the version it was written against. Free text is sent trimmed, and empty text as `null`. Periods are sent as `{ from, to }`, or `null` when both dates are empty.
- **When the stored ticket changes** (after a phase move, a reload, or a refetch) and the form has no unsaved changes, the form shows the stored ticket. A form with unsaved changes keeps them and its version.
- **Choosing another ticket** with unsaved changes isn't blocked, because only the query string changes. The form's draft keeps the changes, and returning to the ticket restores them with "Restored your unsaved changes".
- **A restored draft** counts as unsaved changes: the phase and state controls stay locked until it is saved or discarded, and a draft written against an older version gets the conflict on save. A closed ticket's draft is kept and is restored once the ticket is reopened.
- **A metric the catalog doesn't know** is shown as "Metric: {area} / {metric}" with "Choose another metric", which reveals the Dimension, Metric, and Scope selects. Until then the ticket keeps it, and it counts as a metric for the Measure gate.
- **The goal default** applies only while the goal is unset, on the new and the edit form alike; choosing another metric never changes a goal already set.
- **API validation errors** are placed by pointer: `/title`, `/problem`, `/rca`, `/goal`, and `/metric/metric` or `/metric/project` on Metric or Scope. `/baseline/from` and `/baseline/to` go on the baseline's dates, and `/control/…` likewise.
- **A `409` on save** is the Forms conflict: "This ticket changed since you opened it.", the input kept, and "Load latest version". This covers a ticket closed underneath.

A closed ticket's form is read-only, with "This ticket is closed. Reopen it to make changes."

## Phases and State

Shown to writers on an open ticket in a known phase.

- **Forward:** "Move to {next phase}", except in Control. When the stored ticket lacks what the move needs, the button is disabled with "Needs {fields} first." The fields are named "a metric" and "a goal" (Measure), "a baseline" (Analyze), and "a root cause" (Improve). Control needs nothing more: a ticket can enter it before its control period is set, and verification then reads "Not started".
- **Back:** "Move back to" a choice of every earlier phase, then "Move". There is no confirmation, because a move back changes no field and can be undone.
- **Close:** "Close ticket". Closing is reversible and has no confirmation.
- On a closed ticket, the only control is "Reopen ticket".
- **Unsaved changes:** while the ticket form has them, every phase and state control is disabled with "Save or discard your changes first.", because the move is checked against the stored ticket.
- **In flight:** while a phase, state, or action-status request is in flight, every phase, state, and action-status control on the ticket is disabled, so a double click sends one request.

Requests: `POST …/rca-tickets/{rcaTicketId}/phase` with `{ phase, version }`, and `…/close` or `…/reopen` with `{ version }`, using the shown ticket's version. On `200`, the page shows the returned ticket and refetches the list. A `409` reloads the ticket and shows a notice by problem type:

| Problem type | Notice |
|---|---|
| `urn:opex:problem:phase-gate` | "To move to {phase}, first set {fields from `missing`}." |
| `urn:opex:problem:ticket-closed` | "This ticket is closed. Reopen it to make changes." |
| anything else | "This ticket changed since you opened it, so nothing was changed." |

## Verification

Shown while the ticket is in Control, open or closed, as a region "Verification":

| `verification.status` | Shown as |
|---|---|
| `NOT_STARTED` | "Not started — set a control period to verify the improvement." |
| `PENDING` | "Waiting for data — the control period isn't fully collected yet." |
| `NO_DATA` | "No data — the baseline or control period has no value." |
| `VERIFIED` | "Verified" |
| `NOT_VERIFIED` | "Not verified" |
| any other | the value as sent |

When the API gives them, the region shows "Baseline {value}" over the baseline period and "Control {value}" over the control period, formatted in the metric's unit, and "Change {changePercent}". Outcomes are text, never color alone. The UI never computes a value, change, or outcome.

## Action Tickets

`GET …/rca-tickets/{rcaTicketId}/actions?limit=25`, oldest first. "Show more actions" fetches the next page. Each action shows its title, its description, and "Open" or "Done". With none: "No actions yet."

Writers on an open ticket also get:

- **"Add an action":** a form (`formKey: improvement/rca/{rcaTicketId}/new-action`) with Title (required, 1–200 code points after trimming) and Description (optional, at most 4,000). It sends `POST …/actions` with `{ title, description }`. On `201`, the form clears and the actions list refetches.
- **"Mark done" / "Mark open":** `PUT …/actions/{actionTicketId}` with the action's stored title and description, the other status, and its version.
- **"Edit":** an inline form (`formKey: improvement/action/{actionTicketId}`) with Title and Description, saved by `PUT` with the stored status and the form's version. It has the same conflict handling as the ticket form.

A `409` on a status change or a new action reloads the RCA ticket and its actions, with the notice from *Phases and State*; the new-action form keeps its input.

## Opening a Ticket from a Chart

A link to `improvement?new&area={area}&metric={metricId}[&project={project}]` opens the new-ticket form with that metric chosen and its goal set to the metric's better direction. Parameters that don't name a catalog metric are ignored without a message. When a new-ticket draft exists, Forms restores it over the link's metric, and "Discard draft" returns to the link's metric. A `project` is kept as the scope even before the source items load, because the chart that linked here showed it. The link carries no date range: a ticket is created without periods, and its baseline is chosen in Measure. `shared/ui/areaLinks.ts` builds these links (`newRcaTicketLink`) and the links to an Insights report (`insightsReportLink`), so each target's parameters are written once. Charting's `OpenRcaTicket` (CHART-KIT-010) uses `newRcaTicketLink`.

## Layers

```
improvement/
  domain/          ticket model, phase order and gates, wording (phase, state, goal,
                   verification), field rules and limits, period rules
  application/     ImprovementRepository port: list page, ticket, create, update,
                   move phase, close, reopen, actions page, create action,
                   update action, source items; TicketRefused error (type, missing)
  infrastructure/  apiPaths (DTOs transcribed from opex-web-api's improvement design),
                   adapter mapping DTOs to the domain and 409 problem types to TicketRefused
  ui/              ImprovementPage, TicketList, TicketView, TicketForm, NewTicketForm,
                   PhaseControls, VerificationPanel, ActionList, ActionForm
```

The domain has no React, HTTP, or outer-layer import. Constants: `MAX_TICKET_TITLE_LENGTH = 200`, `MAX_TICKET_TEXT_LENGTH = 4000` (problem, root cause, description), `MAX_PERIOD_DAYS = 366`, `TICKET_PAGE_SIZE = 25`, `SOURCE_ITEM_LOOKBACK_DAYS = 365`.

Queries are keyed by tenant. A ticket write sets the ticket's query to the returned ticket and invalidates the list. An action write invalidates that ticket's actions.

## Decisions & Alternatives

| Decision | Chosen | Alternatives Considered | Rationale |
|---|---|---|---|
| Choosing a ticket | `?ticket=` beside the list | A route per ticket | Same as Insights' `?report=`: no new shell route, and it survives a reload or a shared link. |
| Metric labels and units | A catalog the dimensions contribute through their descriptors | A copy of the metrics in Improvement; Improvement importing dimension modules | Ticket metrics use the dimensions' own ids, so a copy would only drift. Modules never import each other, and the shell already composes per-area data. |
| Scope list | The dimension's source-item endpoint over the last 365 days | Free text checked by the API; the configured items only | A list prevents typos in canonical keys. The endpoint's shape is the same for every dimension. A year covers items removed from the configuration that still hold data. |
| Stale writes | The version of the ticket the form loaded, kept through drafts; conflicts go through Forms | The version of the latest fetched ticket | Sending the latest version would silently overwrite a colleague's change with the user's older view. |
| Phase moves with unsaved edits | Disabled until saved or discarded | Save then move; move ignoring the form | The gate is checked on the stored ticket, so a move during an edit would be judged on values the user doesn't see. Saving implicitly would hide a write behind a phase button. |
| Gates in the UI | Mirrored, to name missing fields up front; the API's refusal still handled | Only react to `409 phase-gate` | Knowing what a move needs before trying it is the HLD's intent. The refusal covers a ticket changed underneath. |
| Back moves and closing | No confirmation | Confirm each | Both are undone by one click and change no field. |
| Anomaly origin | Observation, scope, direction, and a link to the report | Metric title from Insights' section registry | Improvement can't import Insights. The observation names the metric in words, and the report shows the rest. |
| List default | Open tickets | All tickets | Open tickets are the work in hand. Closed ones are one filter away. |

## Open Questions & Future Decisions

### Deferred

1. **Ticket DTO details.** `opex-web-api` has no OAS yet, so the DTOs are transcribed from its improvement design. In particular, the shape of `created` and `updated` (assumed `{ subject, pool, at }`) and the problem body for `phase-gate` (`missing` as field names) must be checked against the OAS when it exists.
2. **Authors.** Tickets record who created and changed them by Cognito subject, which the UI can't turn into a name. They are not shown until the API serves a display name.
3. **Links from Insights.** A legitimate anomaly's feedback could link to the RCA ticket it opened. That waits for the served report or the ticket list to connect them (a `reportId` filter).

## References

- `docs/high-level-design.md`: *Improvement tickets (DMAIC)*, *Business rules*, *Roles and tenants*.
- `opex-web-api` `docs/intent/improvement/improvement-design.md`: tickets, phases, verification, endpoints; `api-conventions`: paging, date ranges, source units, Problem Details.
- `docs/intent/charting/charting-design.md`: `DimensionMetric`, `OpenRcaTicket`, value formatting.
- `docs/intent/app-shell/app-shell-design.md`: area descriptors, area context.
- `docs/intent/forms/forms-design.md`: save flow, conflicts, drafts.
- `docs/intent/insights/insights-design.md`: the reports that feedback-opened tickets link to.
