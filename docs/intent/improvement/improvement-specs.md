# Improvement — EARS Specs

Design: `improvement-design.md`

## Access and routing

- [x] **DMAIC-AREA-001**: The Improvement area descriptor shall have id `improvement`, group `improvement`, label "Improvement", scope `tenant`, path `improvement`, capability `viewImprovement`, `availableInDemo: false`, and `usesDateRange: false`, and load its page lazily.
- [x] **DMAIC-AREA-002**: The API client's demo read routes shall include no improvement route.
- [x] **DMAIC-AREA-003**: When the `ticket` search parameter is 24 lowercase hexadecimal characters, the Improvement page shall show that RCA ticket beside the ticket list; otherwise it shall show the list alone.
- [x] **DMAIC-AREA-004**: When the API answers `404` for the chosen RCA ticket, the Improvement page shall show "This ticket doesn't exist." with a link to the ticket list.
- [x] **DMAIC-AREA-005**: When the `new` search parameter is present and the user may `writeImprovementTickets`, the Improvement page shall show the new-ticket form beside the list, whatever the `ticket` parameter holds; for a user who may not, it shall ignore `new`.
- [x] **DMAIC-AREA-006**: While the user may not `writeImprovementTickets`, the Improvement page shall show tickets, verification, and action tickets as text, with no form, phase, state, or action control.

## Ticket list

- [x] **DMAIC-LIST-001**: The ticket list shall request `GET …/improvement/rca-tickets` with `limit=25` and `state=OPEN` by default, `state=CLOSED` when the `state` search parameter is `CLOSED`, and no `state` when it is `ALL`, treating any other `state` value as absent.
- [x] **DMAIC-LIST-002**: The ticket list shall offer "Open", "Closed", and "All" filters that set the `state` search parameter, with the current one marked.
- [x] **DMAIC-LIST-003**: The ticket list shall show each RCA ticket, in the API's order, as a link to `?ticket={id}` keeping the `state` parameter, with its title, its phase in words, "Closed" when closed, its metric's label and scope or "No metric yet", "From insights" when it has a `reportId`, and "Opened {local date}", and shall mark the shown ticket's entry `aria-current`.
- [x] **DMAIC-LIST-004**: When the list response has a `nextCursor`, the ticket list shall show "Show older tickets", which fetches the next page with that cursor and appends it.
- [x] **DMAIC-LIST-005**: When the filtered list is empty, the ticket list shall show "No open tickets.", "No closed tickets.", or "No tickets yet." for the Open, Closed, and All filters.
- [x] **DMAIC-LIST-006**: If the ticket list can't be read, then the Improvement page shall show its failure with a retry in place of the list and still show the chosen ticket.

## RCA ticket view

- [x] **DMAIC-VIEW-001**: The RCA ticket view shall be a region named by the ticket's title, showing the five phases Define, Measure, Analyze, Improve, and Control in order with the current one marked `aria-current="step"`, the state "Open" or "Closed", "Opened {local date}", and "Updated {local date}".
- [x] **DMAIC-VIEW-002**: When an RCA ticket's phase is not one of the five known phases, the RCA ticket view shall show the phase as sent and no phase controls.
- [x] **DMAIC-VIEW-003**: When an RCA ticket has a `reportId`, the RCA ticket view shall show "Opened from anomaly feedback", the anomaly's observation, scope, and direction ("Up" or "Down"), and a link "Open the report" to the Insights report it came from.
- [x] **DMAIC-VIEW-004**: If the chosen RCA ticket can't be read for a reason other than `404`, then the RCA ticket view shall show the failure with a retry.

## Metric catalog

- [x] **DMAIC-CAT-001**: The Improvement page shall show a ticket's metric with its label from the metric catalog and its scope as the catalog entry's "all" label when `project` is `null`, or the project as given otherwise.
- [x] **DMAIC-CAT-002**: When a ticket's metric `area` or `metric` is not in the metric catalog, the Improvement page shall show it as "{area} / {metric}" (in the ticket form, as "Metric: {area} / {metric}" with "Choose another metric", which reveals the Dimension, Metric, and Scope selects), show its verification values as plain numbers, keep it unchanged when the ticket is saved without choosing another metric, and count it as a metric for the Measure gate.
- [x] **DMAIC-CAT-003**: When a dimension is chosen in a ticket form, the form shall offer that dimension's metrics in catalog order, and clear the metric and scope when the dimension changes.
- [x] **DMAIC-CAT-004**: When a metric is chosen in a ticket form, the form shall offer the scopes "{all}", then the source items from `GET …/{area}/{sourceItems.path}` with `from` 365 days before today and `to` today, in the API's order, then the ticket's stored `project` if the list doesn't contain it.
- [x] **DMAIC-CAT-005**: If a dimension's source items can't be read, then the ticket form shall offer the scopes "{all}" and the stored or linked `project`, if any, and show the failure with a retry beside the scope.
- [x] **DMAIC-CAT-006**: When a metric is chosen in the new-ticket or ticket form while the goal is unset, the form shall set the goal to "Decrease" for a `LOWER` better direction and "Increase" for `HIGHER`, and leave it unset for a metric with no better direction; while a goal is set, choosing a metric shall leave it unchanged.

## Creating an RCA ticket

- [x] **DMAIC-NEW-001**: The new-ticket form shall have Title (required, 1–200 code points after trimming), Problem (optional, at most 4,000 code points), Dimension, Metric, and Scope, and Goal ("Decrease" or "Increase", optional), and keep a draft under `improvement/new`.
- [x] **DMAIC-NEW-002**: When the new-ticket form is saved, the Improvement page shall send `POST …/improvement/rca-tickets` with `title` and `problem` trimmed, an empty problem as `null`, `metric` as `{ area, metric, project }` or `null` when no metric is chosen, and `goal` or `null`.
- [x] **DMAIC-NEW-003**: When the API creates the RCA ticket, the Improvement page shall refetch the ticket list and show the new ticket at `?ticket={id}`.
- [x] **DMAIC-NEW-004**: When the Improvement page opens with `new`, an `area` and `metric` that name a catalog metric, and optionally a `project`, the new-ticket form shall start with that dimension and metric chosen, the scope set to `project` or "{all}", and the goal from the metric's better direction; it shall ignore an `area` and `metric` that don't name a catalog metric.

## Editing an RCA ticket

- [x] **DMAIC-EDIT-001**: For a user who may write tickets, an open RCA ticket's form shall have the new-ticket fields plus Baseline (start and end date), Root cause (optional, at most 4,000 code points), and Control (start and end date), start from the stored ticket and its `version`, and keep a draft, version included, under `improvement/rca/{rcaTicketId}`.
- [x] **DMAIC-EDIT-002**: If a ticket form's baseline or control has only one of its two dates, then the form shall reject it with "Choose both dates or neither."; if its start is after its end, with "The start must be on or before the end."; and if it covers more than 366 days counting both ends, with "Choose at most 366 days."
- [x] **DMAIC-EDIT-003**: If a ticket form's control start is not after its baseline end, then the form shall reject it on the control start with "The control period must start after the baseline ends."
- [x] **DMAIC-EDIT-004**: If a ticket form empties a field while the stored ticket is in or past the phase that field opens (metric and goal from Measure, baseline from Analyze, root cause from Improve), then the form shall reject it with "Needed from the {Phase} phase on."
- [x] **DMAIC-EDIT-005**: When the ticket form is saved, the Improvement page shall send `PUT …/rca-tickets/{rcaTicketId}` with `title`, `problem`, `metric`, `goal`, `baseline`, `rca`, and `control`, free text trimmed and empty text as `null`, periods as `{ from, to }` or `null`, and the form's `version`.
- [x] **DMAIC-EDIT-006**: When the API accepts a ticket save, the Improvement page shall show the returned ticket and refetch the ticket list.
- [x] **DMAIC-EDIT-007**: When the stored RCA ticket changes while its form has no unsaved changes, the form shall show the stored ticket and its version; while the form has unsaved changes, it shall keep them and the version they were made against.
- [x] **DMAIC-EDIT-008**: When the API rejects a ticket save with validation errors, the ticket form shall show each error on its field by pointer (`/title`, `/problem`, `/rca`, `/goal`, `/metric/metric` on Metric, `/metric/project` on Scope, `/baseline/from`, `/baseline/to`, `/control/from`, `/control/to` on the matching date) and keep every value.
- [x] **DMAIC-EDIT-009**: When the API answers a ticket save with `409`, the ticket form shall state that the ticket changed since it was opened, keep every value, and offer "Load latest version".
- [x] **DMAIC-EDIT-010**: While an RCA ticket is closed, the RCA ticket view shall show its fields as text with "This ticket is closed. Reopen it to make changes."
- [x] **DMAIC-EDIT-011**: When the user chooses another ticket while the ticket form has unsaved changes, the Improvement page shall show the other ticket without asking, and returning to the first ticket shall restore its changes from the draft.

## Phases and state

- [x] **DMAIC-PHASE-001**: While an open RCA ticket is in a phase before Control, the RCA ticket view shall show "Move to {next phase}" to users who may write tickets.
- [x] **DMAIC-PHASE-002**: While the stored RCA ticket lacks a field the next phase needs (a metric and a goal for Measure, a baseline for Analyze, a root cause for Improve), the RCA ticket view shall disable "Move to {next phase}" and state "Needs {fields} first."
- [x] **DMAIC-PHASE-003**: While an open RCA ticket is past Define, the RCA ticket view shall offer "Move back to" with every earlier phase and a "Move" button, sending the move without a confirmation.
- [x] **DMAIC-PHASE-004**: When the user moves an RCA ticket, the Improvement page shall send `POST …/rca-tickets/{rcaTicketId}/phase` with `{ phase, version }` using the shown ticket's version.
- [x] **DMAIC-PHASE-005**: The RCA ticket view shall show "Close ticket" on an open ticket and "Reopen ticket" on a closed one to users who may write tickets, and send `POST …/close` or `…/reopen` with the shown ticket's `version` without a confirmation.
- [x] **DMAIC-PHASE-006**: When the API accepts a phase move, close, or reopen, the Improvement page shall show the returned ticket and refetch the ticket list.
- [x] **DMAIC-PHASE-007**: While the ticket form has unsaved changes, the RCA ticket view shall disable every phase and state control and state "Save or discard your changes first."
- [x] **DMAIC-PHASE-008**: While a phase move, close, reopen, or action status change is in flight, the RCA ticket view shall disable every phase, state, and action status control.
- [x] **DMAIC-PHASE-009**: When the API answers a phase move, close, reopen, new action, or action status change with `409`, the Improvement page shall reload the RCA ticket and its actions and show "To move to {phase}, first set {fields}." for problem type `urn:opex:problem:phase-gate` (fields from `missing`), "This ticket is closed. Reopen it to make changes." for `urn:opex:problem:ticket-closed`, and "This ticket changed since you opened it, so nothing was changed." otherwise.

## Verification

- [x] **DMAIC-VER-001**: While an RCA ticket is in Control, open or closed, the RCA ticket view shall show a region "Verification" with its status as "Not started — set a control period to verify the improvement." (`NOT_STARTED`), "Waiting for data — the control period isn't fully collected yet." (`PENDING`), "No data — the baseline or control period has no value." (`NO_DATA`), "Verified" (`VERIFIED`), "Not verified" (`NOT_VERIFIED`), or the status as sent otherwise.
- [x] **DMAIC-VER-002**: When verification carries a baseline value, control value, or change, the Verification region shall show "Baseline {value}" with the baseline period, "Control {value}" with the control period, formatted in the metric's unit, and "Change {changePercent}" formatted as Charting formats a change, and shall show none it does not carry.
- [x] **DMAIC-VER-003**: While an RCA ticket is not in Control, the RCA ticket view shall show no Verification region.

## Action tickets

- [x] **DMAIC-ACT-001**: The RCA ticket view shall list the ticket's action tickets from `GET …/rca-tickets/{rcaTicketId}/actions` with `limit=25`, oldest first, each with its title, description, and "Open" or "Done", "No actions yet." when there are none, and "Show more actions" while the response has a `nextCursor`.
- [x] **DMAIC-ACT-002**: While an RCA ticket is open and the user may write tickets, the action list shall offer "Add an action": a form with Title (required, 1–200 code points after trimming) and Description (optional, at most 4,000 code points), drafted under `improvement/rca/{rcaTicketId}/new-action`, that sends `POST …/actions` with `title` and `description` trimmed and an empty description as `null`.
- [x] **DMAIC-ACT-003**: When the API creates an action ticket, the action list shall clear the new-action form and refetch the ticket's actions.
- [x] **DMAIC-ACT-004**: While an RCA ticket is open and the user may write tickets, each action shall offer "Mark done" when open and "Mark open" when done, which sends `PUT …/actions/{actionTicketId}` with the stored title and description, the other status, and the action's version.
- [x] **DMAIC-ACT-005**: While an RCA ticket is open and the user may write tickets, each action shall offer "Edit": a form with Title and Description, drafted under `improvement/action/{actionTicketId}`, that sends `PUT …/actions/{actionTicketId}` with the stored status and the form's version, and handles validation errors and `409` as the ticket form does.

## Links

- [x] **DMAIC-LINK-001**: `newRcaTicketLink({ area, metric, project? })` in `shared/ui/areaLinks` shall build a link to the active tenant's Improvement area with `new`, `area`, `metric`, and `project` when given, and `insightsReportLink(reportId)` a link to the active tenant's Insights area with `report`.

## API mapping and layering

- [x] **DMAIC-API-001**: The Improvement adapter shall map the API's RCA tickets, action tickets, verification, and lists to the domain, and a `409` with problem type `urn:opex:problem:phase-gate` or `urn:opex:problem:ticket-closed` to a `TicketRefused` error carrying the type and, for a phase gate, the missing field names, passing every other error through unchanged.
- [x] **DMAIC-LAYER-001**: The Improvement domain layer shall import nothing from React, the API client, or the module's other layers, and the module shall import no other area module.
