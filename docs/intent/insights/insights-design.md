---
parent: high-level-design
prefix: INS
---

# Insights

## Context and Design Philosophy

Insights is where a tenant's reports are read. `opex-insights-workflow` produces each report for a period in two workflows: **analysis** builds the report's figures and flags anomalies, and **publishing** writes the executive summaries and health statuses. Between them, the team gives **anomaly feedback**. `opex-web-api` serves the reports, records feedback, opens RCA and action tickets for confirmed issues, and starts and reruns the workflows.

Editors, for their tenants, and the administrator, for any tenant, request reports, give feedback, and rerun failed or outdated workflows. Everyone who may read a tenant's insights, demo visitors included for a demo tenant, reads its reports.

Principles:

- **The report document is the truth.** The page shows a report's status, failure, and paused state as the API serves them, and offers only the actions the API says are open (`canSubmitFeedback`, `canRerun`). It never infers a status or decides a health judgment itself.
- **Feedback is one deliberate act.** A report's feedback covers every anomaly, is submitted once, opens tickets, and can't be changed afterwards. The form keeps a draft, blocks submission until every anomaly is answered, and confirms before sending.
- **Paused is a state, not an error.** When the monthly spending guard stops runs, users who can request runs see "Insights are paused until {date}" wherever a run would start, in place of a generic failure.
- **Section and metric names come from the UI's own registry.** The API serves section keys and metric identifiers as stored; the UI maps the ones it knows to titles and still shows the ones it doesn't.

## Route and Access

- `/t/{tenantId}/insights` and `/demo/{tenantId}/insights`, shown in navigation as "Insights" to users for whom `can(user, 'viewInsights', tenant)` holds.
- Area descriptor: `id: 'insights'`, group `insights`, label "Insights", path `insights`, capability `viewInsights`, `availableInDemo: true`, `usesDateRange: false`, lazy-loaded.
- The chosen report travels as the `report` search parameter (`?report={reportId}`). Without it, the page shows the newest report. A `report` value that isn't 24 lowercase hexadecimal characters is ignored as if absent; one the API answers `404` for shows "This report doesn't exist." with a link to the newest report.
- Demo read routes add `GET /tenants/{tenantId}/insights/reports` and `GET /tenants/{tenantId}/insights/reports/{reportId}`. The demo never reads availability and never shows a run, feedback, or rerun control.
- Request and rerun controls appear only when `may('requestInsightsRun')`; the feedback form only when `may('giveAnomalyFeedback')` and the report's `canSubmitFeedback` is true. Others see the same report read-only.

## Page Layout

```
Insights · acme
[Insights are paused until Jan 1, 2027.]                 (requesters only, when paused)
┌ Reports ───────────────────────┐ ┌ Nov 1 – 30, 2026 · Awaiting feedback ─────────────┐
│ Nov 1 – 30, 2026  Warning   ●  │ │ Requested Dec 2, 2026, 9:14 AM     [Rerun analysis]│
│ Oct 1 – 31, 2026  Healthy      │ │                                                     │
│ Sep 1 – 30, 2026  Failed       │ │ Overall · Warning                                   │
│ [Show older reports]           │ │   executive summary, rationale                      │
│                                │ │ Development Velocity · Warning                      │
│ [Request a report]             │ │   executive summary, rationale, based on: …         │
└────────────────────────────────┘ │   Anomalies (2)                                     │
                                   │     PR Cycle Time · combined · up                   │
                                   │     observation; suggested root cause; suggested    │
                                   │     action; questionnaire (when feedback is open)   │
                                   │ [Submit feedback]                                   │
                                   └─────────────────────────────────────────────────────┘
```

### Report list

`GET …/insights/reports` with `limit=25`, newest first; "Show older reports" fetches the next page by `nextCursor` and appends it. Each entry links to `?report={id}` and shows the period, the status in words (or the overall health status once `FINAL`), "Paused" when `paused` is set, and the request time. The current report is marked `aria-current`. The list never polls; it refetches when the chosen report's status changes, so its entry stays in step.

With no reports: "No reports yet." and, for requesters, the request form. If the list or the shown report can't be read, that part shows the failure and a retry; the other part still shows.

### Report

`GET …/insights/reports/{reportId}`. The header shows the period (calendar dates, as given), the status in words, and "Requested {local date and time}".

| Status | Shown as |
|---|---|
| `ANALYZING` | "Analyzing" — "The report's figures and anomalies are being prepared. This page updates by itself." |
| `PENDING_FEEDBACK` | "Awaiting feedback" |
| `PUBLISHING` | "Publishing" — "The executive summaries are being written. This page updates by itself." |
| `FINAL` | "Published" |
| `FAILED` | "Analysis failed" or "Publishing failed" by `failure.workflow`, with `failure.reason`; when `paused` is set, "Paused by the monthly spending guard until {resumesOn}" instead |
| any other | the status as sent |

While the report is `ANALYZING` or `PUBLISHING`, the page reads it again every 10 seconds; the API reconciles stuck runs on each read. Polling stops at any other status, and when the page is hidden (TanStack Query's default `refetchIntervalInBackground: false`).

Below the header, in this order, whatever the status: the overall summary, then each section. A section appears when the report has `metrics`, `anomalies`, or `summary` for its key.

- **Overall summary** (`summary.overall`): health status, executive summary, and rationale; a `FAILED` outcome shows "The overall summary couldn't be written: {reason}".
- **Section** (`summary.sections[key]`): title, health status, executive summary, rationale, and "Based on: {metric titles}" from `healthBasis`; a `FAILED` outcome shows "This section's summary couldn't be written: {reason}". Before publishing, a section shows "Not summarized yet."
- **Anomalies** (`anomalies[key]`): each anomaly's metric title, scope (the section's combined label for `combined`, otherwise the project as given), direction ("Up"/"Down"), and observation; the suggested root cause (`hypothesizedRca`) and suggested action (`recommendedAction`), each shown as "Couldn't suggest one: {text}" when not `determined`. A section whose analysis `outcome` is `FAILED` shows "Anomalies couldn't be analyzed for this section: {failureReason}". A `COMPLETED` section with no items shows "No anomalies flagged."
- **Submitted feedback**, once the report has it: each anomaly's verdict ("Legitimate issue" / "False flag") and its answers, with "Other: {text}" for a free-text answer.

Health statuses are shown in words, with a marker that never relies on color alone: `HEALTHY` "Healthy", `STABLE` "Stable", `WARNING` "Warning", `CRITICAL` "Critical".

A `FAILED` report that still carries a `summary` (a failed publishing rerun on a published report) shows that summary below the failure, so readers keep the last published version.

## Section Registry

Declared in the module's domain, as data:

```ts
type InsightsSection = {
  key: string;                       // 'development_velocity'
  title: string;                     // 'Development Velocity'
  combinedScope: string;             // 'All repositories': the label of scope `combined`
  metrics: Record<string, string>;   // metric identifier → title
};
const INSIGHTS_SECTIONS: readonly InsightsSection[] = [
  { key: 'development_velocity', title: 'Development Velocity',
    combinedScope: 'All repositories',
    metrics: { totalCycleTimeMinutes: 'PR Cycle Time' } },
];
```

Sections are shown in registry order, then sections the registry doesn't know in key order, titled by their key with underscores as spaces and the first letter capitalized, with `combined` labelled "Combined". A metric the registry doesn't know is shown by its identifier. Adding a section to `opex-insights-workflow` needs only a new entry here to get its title.

## Requesting a Report

"Request a report" opens a form (`formKey: insights-request`) with its own period, separate from the top bar's date range:

- presets that fit the 60-day rule — "Last 7 days" and "Last 30 days" — and a custom start and end date;
- client checks: both dates present and valid, start ≤ end, end no later than today (the area context's), and at most 60 days counting both ends ("Choose at most 60 days.");
- `POST …/insights/reports` with `periodStart` and `periodEnd`. The API's data check (`periodEnd` after the latest aggregated day) returns a validation error on `/periodEnd`, shown on the end date as the API words it.

On `201`, the page invalidates the report list and opens the new report (`?report={id}`). The form isn't kept open; a new report starts `ANALYZING`, or `FAILED` when its start failed, and the report view shows either.

## Anomaly Feedback

Shown when the report is `PENDING_FEEDBACK`, `canSubmitFeedback` is true, and `may('giveAnomalyFeedback')`. One form for the whole report (`formKey: insights-feedback/{reportId}`), drafted like any other form. Each anomaly, in section order then the API's item order, gets:

| Field | Control | Rule |
|---|---|---|
| Verdict | Radios "Legitimate issue" / "False flag" | Required |
| Each question | Radios of its choices, then "Other" with a text field | Required; "Other" needs 1–1,000 code points, not only whitespace |
| RCA write-up | Text area, only for "Legitimate issue" | Required, 1–4,000 code points, not only whitespace. "Use the suggested root cause" copies the suggestion into it when one was determined. |
| Action item | Text field, only for "Legitimate issue" | Optional, at most 200 code points. "Use the suggested action" copies the suggestion into it when one was determined. |

The suggestions are copied only when the user asks, so the write-up is the team's own. A copied action over 200 code points stays as copied and is marked over the limit, per the HLD's business rules.

Submitting:

1. Client validation; the first invalid field takes focus.
2. A confirmation: "Submit feedback on {n} anomalies? It can't be changed afterwards. An RCA ticket is opened for each legitimate issue, and publishing starts." ("1 anomaly" when there is one.) For a report with no anomalies, the form is only a "Publish report" button with "No anomalies were flagged. Publishing writes the executive summaries." and no confirmation.
3. `POST …/insights/reports/{reportId}/feedback` with one entry per anomaly: `anomalyId`, `verdict`, `answers` (`questionId` with `choiceId` or `otherText`), and, for `LEGITIMATE`, `rca` and, when given, `action: { title }`. Text is sent as typed, trimmed of surrounding whitespace.
4. On `200`, the page shows the report as returned (`PUBLISHING`), clears the draft, and states "Feedback submitted. Publishing has started."

API validation errors are mapped from their pointers (`/entries/{i}/rca`, `/entries/{i}/answers/{j}/otherText`, `/entries/{i}/action/title`, …) to the matching field by the entry's position. A `409` that isn't `insights-paused` means the report moved on (another submission, or a rerun): the page reloads the report, keeps the draft until the user leaves, and says "This report changed since you opened it, so your feedback wasn't submitted."

## Reruns

A rerun button appears when `canRerun` is set and the user may request runs: "Rerun analysis" (`ANALYZE`) or "Rerun publishing" (`PUBLISH`). Each confirms first:

- Analysis: "Rerun the analysis? It replaces this report's figures and anomalies, and any feedback you've started is discarded."
- Publishing: "Rerun publishing? It replaces this report's executive summaries."

`POST …/insights/reports/{reportId}/reruns` with `{ workflow }`. On `200`, the page shows the report as returned, and an analysis rerun discards the report's feedback draft. A plain `409` reloads the report and says "This report changed since you opened it."

## Paused State

The insights module maps a paused state from two sources, and shows it only to users who may request runs:

- `GET …/insights/availability` → `{ paused: boolean, resumesOn: string | null }`, read when the page opens for such a user and after any paused refusal. If it can't be read, insights are treated as not paused; the API still refuses a paused write, and the refusal shows the banner. While paused, a banner reads "Insights are paused until {resumesOn}. Reports can be read, but new runs and feedback wait until then.", and the request, rerun, and submit buttons are disabled with that reason.
- A write refused with `409` and problem type `urn:opex:problem:insights-paused` carries `resumesOn`. The page shows the same banner and refetches availability; nothing is lost (a feedback draft stays).

`resumesOn` is a calendar date and is shown as given. A report whose `paused` is set shows its own paused line (see *Report*), to every reader.

## Layers

```
insights/
  domain/          sections registry, report model, status and health wording,
                   feedback rules and limits, period rule (60 days)
  application/     InsightsRepository port: availability, list page, report,
                   request, submit feedback, rerun; InsightsPaused error
  infrastructure/  apiPaths (DTOs transcribed from opex-web-api's insights design),
                   adapter mapping DTOs to the domain and paused 409s to InsightsPaused
  ui/              InsightsPage, ReportList, ReportView, RequestReportForm,
                   FeedbackForm, RerunButton
```

The domain has no React, HTTP, or outer-layer import. Constants: `MAX_REPORT_DAYS = 60`, `MAX_OTHER_ANSWER_LENGTH = 1000`, `MAX_RCA_LENGTH = 4000`, `MAX_ACTION_TITLE_LENGTH = 200`, `REPORT_PAGE_SIZE = 25`, `IN_PROGRESS_POLL_MS = 10_000`.

The adapter reads the paused problem from `ApiError.details.problem` (the API Client's Problem Details passthrough) and raises `InsightsPaused(resumesOn)`; every other error passes through unchanged.

## Decisions & Alternatives

| Decision | Chosen | Alternatives Considered | Rationale |
|---|---|---|---|
| Choosing a report | Newest by default; `?report=` names another | Pick the report matching the top bar's date range; a separate route per report | Reports have their own periods, and several can share one. A search parameter needs no new shell route and survives a reload or a shared link. |
| Progress | Poll the one report every 10 s while in progress | Poll the list; a refresh button | Reading the report is what reconciles a stuck run. 10 s is quick enough for runs measured in minutes and light on the API. |
| Suggested root cause and action | Copied into the form only on request | Prefill the write-up; no copy | The write-up becomes an RCA ticket in the team's name, so it shouldn't start as the model's text unasked; copying saves retyping when the suggestion is right. |
| Feedback confirmation | Confirm before submitting | Submit directly | Submission opens tickets and can't be undone. |
| Paused source | Availability read plus paused 409s | Availability only; errors only | Availability warns before a request is written; the 409 covers the minutes between the guard acting and the cache noticing. |
| Paused detection | Problem `type` from the API Client's passthrough | Match the `detail` text; treat every 409 on a write as paused | The type is the API's stable signal; text and status alone are ambiguous. |
| Unknown sections and metrics | Shown, with a derived title or the identifier | Hidden | A section added upstream before the UI learns its title still carries the team's report. |
| Figures (`metrics`) | Not shown as a table | A per-section table of period values and changes | Anomaly observations and rationales cite the values that matter, and the reporting dimensions chart the series; a table would duplicate them before anyone has asked for it. |

## Open Questions & Future Decisions

### Deferred

1. **Report DTO details.** `opex-web-api` has no OAS yet; the DTOs are transcribed from its insights design. The shape of the submitted feedback in a served report (assumed: per anomaly, `verdict` and `answers` with `questionId`, `choiceId`, `otherText`) must be checked against the OAS when it exists.
2. **Links to tickets.** Once Improvement is built, a legitimate anomaly with submitted feedback could link to the RCA ticket it opened; the served report doesn't yet carry ticket ids.
3. **Figures table.** See *Decisions & Alternatives*.

## References

- `docs/high-level-design.md`: *Insights runs and the paused state*, *Business rules*, *Roles and tenants*.
- `opex-web-api` `docs/intent/insights/insights-design.md`: endpoints, statuses, served report, feedback rules, spending guard; `api-conventions`: paging and Problem Details.
- `opex-insights-workflow` `docs/intent/anomaly-analysis`, `executive-summary`, `report-building`, `sections`: the shapes of `anomalies`, `summary`, and `metrics`, and the section registry.
- `docs/intent/api-client/api-client-design.md`: error mapping, the Problem Details passthrough.
- `docs/intent/forms/forms-design.md`: drafts, confirmed save, validation display.
