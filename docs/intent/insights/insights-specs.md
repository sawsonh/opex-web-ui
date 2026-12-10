# Insights — EARS Specs

Design: `insights-design.md`

## Access and routing

- [x] **INS-AREA-001**: The Insights area descriptor shall have id `insights`, group `insights`, label "Insights", path `insights`, capability `viewInsights`, `availableInDemo: true`, and `usesDateRange: false`, and load its page lazily.
- [x] **INS-AREA-002**: The API client's demo read routes shall include `GET /tenants/{tenantId}/insights/reports` and `GET /tenants/{tenantId}/insights/reports/{reportId}`, and no other insights route.
- [x] **INS-AREA-003**: When the `report` search parameter names a report id of 24 lowercase hexadecimal characters, the Insights page shall show that report; otherwise it shall show the newest report in the list.
- [x] **INS-AREA-004**: When the API answers `404` for the chosen report, the Insights page shall show "This report doesn't exist." with a link to the newest report.
- [x] **INS-AREA-005**: The Insights page shall show request and rerun controls only when the user may `requestInsightsRun` for the tenant, and the feedback form only when the user may `giveAnomalyFeedback` and the report's `canSubmitFeedback` is true; in the demo it shall show none of them and shall not read availability.

## Report list

- [x] **INS-LIST-001**: The Insights page shall list the tenant's reports from `GET …/insights/reports` with `limit=25`, in the order served, each linking to `?report={id}` and showing its period, its status in words or, once `FINAL`, its overall health status, "Paused" when `paused` is set, and its request time in local time.
- [x] **INS-LIST-002**: While the report list has a `nextCursor`, the Insights page shall offer "Show older reports", which fetches the next page with that cursor and appends it.
- [x] **INS-LIST-003**: The report list shall mark the shown report with `aria-current`.
- [x] **INS-LIST-004**: When the tenant has no reports, the Insights page shall show "No reports yet.", with the request form for users who may request runs.
- [x] **INS-LIST-005**: When the shown report's status changes, the Insights page shall refetch the report list.
- [x] **INS-LIST-006**: If the report list or the shown report can't be read, the Insights page shall show the failure with a way to retry, in place of the part that failed.

## Reading a report

- [x] **INS-READ-001**: The report view shall show the report's period, its status as "Analyzing", "Awaiting feedback", "Publishing", "Published", "Analysis failed" or "Publishing failed" (by `failure.workflow`), or any other status as sent, and "Requested {local date and time}".
- [x] **INS-READ-002**: While the report is `ANALYZING` or `PUBLISHING`, the report view shall say that the page updates by itself and read the report again every 10 seconds, stopping at any other status.
- [x] **INS-READ-003**: When the report is `FAILED`, the report view shall show `failure.reason`; when it also has `paused`, it shall show "Paused by the monthly spending guard until {resumesOn}" in place of the failure line.
- [x] **INS-READ-004**: The report view shall show the overall summary's health status, executive summary, and rationale, or "The overall summary couldn't be written: {reason}" when its outcome is `FAILED`, whatever the report's status.
- [x] **INS-READ-005**: The report view shall show one section for each key present in the report's `metrics`, `anomalies`, or `summary.sections`, in section registry order and then unknown keys in key order.
- [x] **INS-READ-006**: Each section shall show its title, health status, executive summary, rationale, and "Based on: {metric titles}", or "This section's summary couldn't be written: {reason}" when its summary outcome is `FAILED`, or "Not summarized yet." when it has no summary.
- [x] **INS-READ-007**: Each anomaly shall show its metric's title, its scope (the section's combined label for `combined`, otherwise the project as given), "Up" or "Down", its observation, and its suggested root cause and suggested action, each as "Couldn't suggest one: {text}" when not determined.
- [x] **INS-READ-008**: When a section's anomaly analysis outcome is `FAILED`, the section shall show "Anomalies couldn't be analyzed for this section: {failureReason}"; when it is `COMPLETED` with no items, "No anomalies flagged."
- [x] **INS-READ-009**: When the report carries submitted feedback, each anomaly shall show its verdict as "Legitimate issue" or "False flag" and each answer as its question with the chosen choice's text, or "Other: {text}".
- [x] **INS-READ-010**: The report view shall show health statuses in words — "Healthy", "Stable", "Warning", "Critical" — with a marker that does not rely on color alone.
- [x] **INS-READ-011**: The insights section registry shall title `development_velocity` "Development Velocity", label its `combined` scope "All repositories", and title its metric `totalCycleTimeMinutes` "PR Cycle Time"; an unknown section shall be titled by its key with underscores as spaces and the first letter capitalized, with `combined` labelled "Combined", and an unknown metric shown by its identifier.

## Requesting a report

- [x] **INS-REQ-001**: The request form shall offer the presets "Last 7 days" and "Last 30 days" and a custom start and end date, independent of the top bar's date range.
- [x] **INS-REQ-002**: If the requested period is missing a date, has a start after its end, ends after the area context's today, or covers more than 60 days counting both ends, then the request form shall show the reason ("Choose at most 60 days." for the last) and not send the request.
- [x] **INS-REQ-003**: When the request form is submitted, it shall send `POST …/insights/reports` with `periodStart` and `periodEnd` as `YYYY-MM-DD`.
- [x] **INS-REQ-004**: When the API rejects a request with a validation error on `/periodStart` or `/periodEnd`, the request form shall show the API's message on that date.
- [x] **INS-REQ-005**: When the API creates a report, the Insights page shall refetch the report list and show the new report.

## Anomaly feedback

- [x] **INS-FB-001**: The feedback form shall ask, for each anomaly in section order and then the API's item order, a verdict ("Legitimate issue" or "False flag") and an answer to each question from its choices or "Other" with free text.
- [x] **INS-FB-002**: When an anomaly's verdict is "Legitimate issue", the feedback form shall ask for an RCA write-up and an optional action item, and shall not send either for "False flag".
- [x] **INS-FB-003**: If a verdict or an answer is missing, an "Other" answer is empty or over 1,000 code points, a legitimate issue's RCA write-up is empty or over 4,000 code points, or an action item is over 200 code points, then the feedback form shall mark the field and not submit; text that is only whitespace counts as empty.
- [x] **INS-FB-004**: When the user chooses "Use the suggested root cause" or "Use the suggested action" on an anomaly whose suggestion was determined, the feedback form shall copy the suggestion's text into the RCA write-up or action item, unchanged.
- [x] **INS-FB-005**: When valid feedback on one or more anomalies is submitted, the feedback form shall first ask "Submit feedback on {n} anomalies? It can't be changed afterwards. An RCA ticket is opened for each legitimate issue, and publishing starts." (with "1 anomaly" when there is one) and send it only if the user confirms.
- [x] **INS-FB-006**: When the report has no anomalies, the feedback form shall show "No anomalies were flagged. Publishing writes the executive summaries." and a "Publish report" button that submits an empty list without a confirmation.
- [x] **INS-FB-007**: When feedback is sent, the feedback form shall send `POST …/insights/reports/{reportId}/feedback` with one entry per anomaly: `anomalyId`, `verdict` (`LEGITIMATE` or `FALSE_FLAG`), `answers` each with `questionId` and either `choiceId` or `otherText`, and for `LEGITIMATE` the `rca` and, when given, `action: { title }`, with text trimmed of surrounding whitespace.
- [x] **INS-FB-008**: When the API rejects feedback with validation errors pointing into `/entries/{i}`, the feedback form shall show each error on the matching field of the i-th anomaly and keep every value.
- [x] **INS-FB-009**: When the API accepts feedback, the Insights page shall show the report as returned, clear the feedback draft, and state "Feedback submitted. Publishing has started."
- [x] **INS-FB-010**: When the API answers feedback with a `409` other than insights paused, the Insights page shall reload the report, keep the feedback draft, and say "This report changed since you opened it, so your feedback wasn't submitted."
- [x] **INS-FB-011**: The feedback form shall keep a draft under the key `insights-feedback/{reportId}` with Forms' draft rules.

## Reruns

- [x] **INS-RERUN-001**: When the report's `canRerun` is `ANALYZE` or `PUBLISH`, the report view shall offer "Rerun analysis" or "Rerun publishing" respectively.
- [x] **INS-RERUN-002**: When the user chooses a rerun, the report view shall first ask "Rerun the analysis? It replaces this report's figures and anomalies, and any feedback you've started is discarded." or "Rerun publishing? It replaces this report's executive summaries.", and send `POST …/insights/reports/{reportId}/reruns` with `{ workflow }` only if the user confirms.
- [x] **INS-RERUN-003**: When the API accepts a rerun, the report view shall show the report as returned and, for an analysis rerun, discard the report's feedback draft.
- [x] **INS-RERUN-004**: When the API answers a rerun with a `409` other than insights paused, the report view shall reload the report and say "This report changed since you opened it."

## Paused state

- [x] **INS-PAUSE-001**: For a user who may request runs, the Insights page shall read `GET …/insights/availability` and, while it reports paused, show "Insights are paused until {resumesOn}. Reports can be read, but new runs and feedback wait until then." and disable requesting, rerunning, and submitting feedback.
- [x] **INS-PAUSE-002**: When a request, feedback, or rerun is answered `409` with problem type `urn:opex:problem:insights-paused`, the Insights page shall show the paused message with the response's `resumesOn`, refetch availability, and keep any feedback draft.
- [x] **INS-PAUSE-003**: The insights adapter shall map a `409` whose problem type is `urn:opex:problem:insights-paused` to an `InsightsPaused` error carrying `resumesOn`, and pass every other error through unchanged.
- [x] **INS-PAUSE-004**: The Insights page shall show `resumesOn` and report periods as the calendar dates given, without time-zone conversion.
- [x] **INS-PAUSE-005**: If availability can't be read, the Insights page shall treat insights as not paused and show no message about it.

## Adapter and layers

- [x] **INS-API-001**: The insights adapter shall map served reports, report list pages, and availability to the domain model, treating absent `metrics`, `anomalies`, `summary`, and feedback as not yet produced and ignoring fields it doesn't know.
- [x] **INS-LAYER-001**: The insights `domain` layer shall import nothing from React, HTTP, Plotly, browser APIs, or the module's outer layers.
