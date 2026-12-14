---
parent: high-level-design
prefix: DV
---

# Development Velocity

## Context and Design Philosophy

Development Velocity is the reporting dimension for pull-request flow collected from GitHub. It shows how long pull requests take to merge, how long they wait for someone to engage, how large they are, and how much discussion they get, for the whole tenant and per repository, over the selected date range.

`opex-web-api` serves each metric in the shape its `api-conventions` design defines for every reporting area (*Reporting-area metrics*), so this dimension is a thin layer over Charting's dimension page kit: it names the metrics, says how each reads, and maps the API's responses to the kit's types. Its API counterpart is `opex-web-api`'s `development-velocity` design.

Principles:

- **Show the API's numbers.** Every value, bucket or range, its sample size, and its change from the previous period come from the API. The UI never combines repositories, averages buckets, or computes a change.
- **Say what the number is.** The API serves means, not medians, so the labels say "mean". The aggregator defines what a cycle, an engagement, and a comment are; the UI restates those definitions and never changes them.
- **No per-pull-request data.** The API serves no individual pull requests, so there is no per-pull-request view.

## Metrics

Each metric is a route segment under `/v1/tenants/{tenantId}/development-velocity/`, and the route segment is the metric's id. They appear in this order on the page:

| Metric id | Label | Chart | Unit (API → UI) | Better | Sample noun |
|---|---|---|---|---|---|
| `pr-cycle-time` | PR Cycle Time (mean) | line | `MINUTES` → duration | `LOWER` | pull request |
| `pr-time-to-first-engagement` | Time to First Engagement (mean) | line | `MINUTES` → duration | `LOWER` | engaged pull request |
| `pr-first-engagement-to-merge` | First Engagement → Merge (mean) | line | `MINUTES` → duration | `LOWER` | engaged pull request |
| `pr-complexity` | PR Complexity: Lines Changed (mean) | line | `LINES` → number, "lines" | `LOWER` | pull request |
| `pr-changed-files` | PR Complexity: Files Changed (mean) | line | `FILES` → number, "files" | `LOWER` | pull request |
| `pr-complexity-comment-ratio` | Comments per 100 Lines | line | `COMMENTS_PER_100_LINES` → rate, "comments per 100 lines" | none | pull request |

- **Definitions, as the aggregator states them.** Cycle time runs from the earlier of the first commit and the pull request's opening to its merge. First engagement is the earliest review or comment by a human other than the author, at or after review start and not after merge. Complexity is lines changed (additions plus deletions) and files changed. Comments are human comments up to merge. Bot-authored pull requests are excluded, and a pull request counts on the UTC day it was merged.
- **Sample sizes.** The two engagement metrics are computed over pull requests that had an engagement, so their sample noun is "engaged pull request"; the others count merged pull requests.
- **Line charts throughout.** Every metric is a mean or a ratio per bucket, a level that moves over time rather than an amount that accumulates, so each is drawn as a line.
- **The comment ratio has no better direction.** Many comments on a large change can be healthy review that lengthens cycle time, and few comments on a fast merge can be a concern. Judging it in context is `opex-insights-workflow`'s job, so its change indicator shows up or down without "better" or "worse".

## Page

The page is Charting's `DimensionPage` with:

- **Title** "Development Velocity", and the metrics above as `DimensionMetric`s.
- **Source items:** GitHub repositories, keyed and labeled by their lowercase `owner/name` as the API returns them; table heading "Repository", noun "repository"/"repositories" (so the tenant series reads "All repositories"); default sort PR Cycle Time (mean), descending.
- **Loaders** bound to the area context's tenant: `loadMetric(metricId, request)` and `loadSourceItems(range)` from the repository port, and `failureOf` = `dataFailureOf`.

- **Area** `development-velocity`, for the kit's "Open RCA ticket" links.

Everything else (tiles, panels, comparison, granularity, the empty and failure states, "Open RCA ticket") is the kit's behavior.

## Metric Catalog Entry

The area descriptor carries the dimension's `ReportingAreaCatalog` entry, so Improvement can name its metrics on tickets: area `development-velocity`, title "Development Velocity", source items at `repositories` labelled "Repository", with "All repositories" for the whole tenant, and the six metrics above, as the page defines them.

## API Mapping

The adapter maps the two endpoints to the kit's types.

**One metric over time** (`GET …/development-velocity/{metric}?from&to[&granularity][&projects]`):

- `granularity` is sent only when chosen, and `projects` only when non-empty, comma-separated.
- Each series becomes a `MetricSeriesData`: `project`, `dataThrough`, `asOf`, the `summary`'s `value`, `sampleSize` and `changePercent` (`previousValue` is not shown), and its points.
- A point with `value: null` becomes a gap (`y: null`); otherwise `{ start, end, y: value, partial, sampleSize }`.
- The response's `metric.unit` and `metric.betterDirection` must equal the metric's definition above. If they differ, the adapter fails the request as a defect, so a value is never formatted in the wrong unit or judged in the wrong direction.

**Repositories** (`GET …/development-velocity/repositories?from&to`):

- Each item becomes a `SourceItemData`: `project` as its key, `configured`, and each listed metric's `value` and `sampleSize` by metric id. Metric ids not defined above are ignored. The list is unpaged; `nextCursor` is ignored.

Until the OAS snapshot exists, the request and response shapes are transcribed from `opex-web-api`'s design into `infrastructure/apiPaths.ts`, as the access-request adapter does.

## Layers and Registration

| Layer | Contents |
|---|---|
| `domain/` | `DevelopmentVelocityMetricId`, the metric table above as `DimensionMetric`s, the API unit each metric expects. No React or HTTP. |
| `application/` | `DevelopmentVelocityRepository` port: `metric(tenantId, metricId, request)` → `MetricData`; `repositories(tenantId, range)` → `SourceItemData[]`. |
| `infrastructure/` | The adapter over the API client, the mapping above, and the transcribed path types. |
| `ui/` | `DevelopmentVelocityPage`: `DimensionPage` with this dimension's metrics, source items, and loaders. |

- Module: `src/dimensions/development-velocity`, exposing only its lazily loaded page.
- Area descriptor: `id: 'development-velocity'`, label "Development Velocity", group `dimensions`, scope `tenant`, path `development-velocity`, capability `viewReporting`, `availableInDemo: true`, `usesDateRange: true`.
- `DEMO_READ_ROUTES` gains the seven read routes: the six metrics and `repositories`, each as `/tenants/{tenantId}/development-velocity/<segment>`.

## Decisions & Alternatives

| Decision | Chosen | Alternatives Considered | Rationale |
|---|---|---|---|
| Statistic shown | The API's mean, labeled "(mean)" | Median and 90th percentile; unlabeled | The API serves means only (its data holds daily sums and counts). Durations are skewed, so a reader who assumes a median would misread them; the label says which. |
| Complexity | Two metrics, lines changed and files changed | One combined score | The aggregator defines both as plain sums and no weighted score; inventing one would be a metric definition the UI doesn't own. |
| Per-pull-request scatter | Not shown | Scatter of complexity against comments | The API serves no per-pull-request data. |
| Unit or direction differing from the definition | Failed as a defect | Follow the response; ignore the response | The labels and directions here are written for specific units; following a different unit silently would mislabel values, and ignoring it would hide a contract change. |
| Chart kind | Line for every metric | Bars for complexity | Means per bucket are levels, not amounts; bars suggest totals. |

## Open Questions & Future Decisions

### Deferred

1. **Per-pull-request view.** Waits for a per-pull-request contract from `opex-aggregator-worker` and an endpoint in `opex-web-api`.
2. **Medians and percentiles.** Wait for the aggregator to store distributions.

## References

- `docs/intent/charting/charting-design.md`: Dimension Page Kit, `ChartSpec`, formatting.
- `docs/intent/app-shell/app-shell-design.md`: area descriptor, area context, date range.
- `docs/intent/api-client/api-client-design.md`: `DEMO_READ_ROUTES`, `dataFailureOf`.
- `opex-web-api`: `docs/intent/api-conventions/api-conventions-design.md` (*Reporting-area metrics*), `docs/intent/development-velocity/development-velocity-design.md`.
