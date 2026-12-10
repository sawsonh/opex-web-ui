# Development Velocity — EARS Specs

Design: `development-velocity-design.md`

## Metrics

- [x] **DV-001**: The Development Velocity dimension shall present, in this order, `pr-cycle-time` "PR Cycle Time (mean)", `pr-time-to-first-engagement` "Time to First Engagement (mean)", and `pr-first-engagement-to-merge` "First Engagement → Merge (mean)" (each a duration, lower is better), `pr-complexity` "PR Complexity: Lines Changed (mean)" (number of lines, lower is better), `pr-changed-files` "PR Complexity: Files Changed (mean)" (number of files, lower is better), and `pr-complexity-comment-ratio` "Comments per 100 Lines" (rate, no better direction), each as a line chart.
- [x] **DV-002**: The Development Velocity dimension shall count the sample size of `pr-time-to-first-engagement` and `pr-first-engagement-to-merge` in engaged pull requests, and of every other metric in pull requests.

## Page

- [x] **DV-PAGE-001**: The Development Velocity page shall be Charting's `DimensionPage` titled "Development Velocity", with GitHub repositories as its source items, keyed and labeled by the `owner/name` the API returns, under the heading "Repository".
- [x] **DV-PAGE-002**: The Development Velocity source-item table shall be initially sorted by PR Cycle Time (mean), descending.
- [x] **DV-PAGE-003**: The Development Velocity page shall load its metrics and repositories for the area context's tenant.
- [x] **DV-PAGE-004**: The Development Velocity page shall give the kit `development-velocity` as its area, so its panels' "Open RCA ticket" links name that dimension.

## API mapping

- [x] **DV-API-001**: The Development Velocity adapter shall request a metric at `/tenants/{tenantId}/development-velocity/{metric}` with `from` and `to`, with `granularity` only when one is chosen, and with `projects` as a comma-separated list only when items are compared.
- [x] **DV-API-002**: The Development Velocity adapter shall map each response series to the kit's series data, a point with a `null` value to a gap, and every other point to its value, `partial` flag, and sample size.
- [x] **DV-API-003**: If a metric response's `metric.unit` or `metric.betterDirection` differs from the metric's definition, then the Development Velocity adapter shall fail the request as a defect.
- [x] **DV-API-004**: The Development Velocity adapter shall request `/tenants/{tenantId}/development-velocity/repositories` with `from` and `to`, and map each item to a source item with its key, `configured` flag, and range values by metric id, ignoring metric ids the dimension does not define.

## Registration

- [x] **DV-REG-001**: The Development Velocity area descriptor shall have id `development-velocity`, label "Development Velocity", group `dimensions`, scope `tenant`, path `development-velocity`, capability `viewReporting`, `availableInDemo: true`, and `usesDateRange: true`.
- [x] **DV-REG-002**: The API client's `DEMO_READ_ROUTES` shall list the six Development Velocity metric routes and its `repositories` route.
- [x] **DV-REG-003**: The Development Velocity area descriptor shall carry a `reportingArea` catalog entry with area `development-velocity`, title "Development Velocity", source items at `repositories` labelled "Repository" with "All repositories" for the whole tenant, and the dimension's metric definitions.
