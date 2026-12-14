---
parent: high-level-design
prefix: CHART
---

# Charting

## Context and Design Philosophy

Every reporting dimension shows metrics as interactive charts. Charting is the shared layer that turns a dimension's metric series into Plotly.js charts that look, behave, and label data quality the same way everywhere, and it provides the dimension page kit — the tiles, source-item table, and comparison every dimension page is built from. It is the only module that imports Plotly.

`opex-web-api` serves every reporting area's metrics in one shape (its `api-conventions` design, *Reporting-area metrics*): for one metric, a series for the tenant and one per requested source item, each a run of date buckets clipped to the range, with a summary of the whole range. Charting is built around that shape, so one renderer, one set of tiles and one table serve every dimension.

Principles:

- **Dimensions describe, Charting draws.** A dimension builds a `ChartSpec` from its domain data — series, unit, chart kind — and Charting renders it. Dimensions never build Plotly traces or layouts, so a convention changes in one place.
- **Never make data look better than it is.** A missing value is a gap, not a zero and not an interpolation. A partial bucket looks different from a complete one. How far the data goes and when it was computed are stated whenever the API provides them. (HLD tenet: accuracy over availability.)
- **The API judges, Charting shows.** Whether a bucket is partial or empty, what a range's value and change are, and which direction is better all come from the API. Charting computes none of them.
- **Exact on demand.** Charts are dense; hover, the data table, and axis labels give the exact API value with its unit and period. (HLD tenet: analyst depth.)

## `ChartSpec`

```ts
type ChartSpec = {
  title: string;
  kind: 'line' | 'bar';
  unit: Unit;
  range: DateRange;                 // the range the API used
  series: Series[];
  asOf: Instant | null;             // the tenant series' asOf
  dataThrough: CalendarDate | null; // the tenant series' dataThrough
  sampleNoun?: SampleNoun;
};

type Unit =
  | { kind: 'count' }                       // whole numbers: tickets closed
  | { kind: 'number'; label: string }       // a mean of things: '182.4 lines'
  | { kind: 'percent' }                     // 0–100
  | { kind: 'duration' }                    // minutes
  | { kind: 'rate'; label: string };        // '2.4 comments per 100 lines'

type Series = {
  id: string;                       // stable: 'tenant' or the source item's key; drives color
  label: string;
  points: Point[];
};

type Point =
  | { start: CalendarDate; end: CalendarDate; y: number; partial: boolean; sampleSize: number | null }
  | { start: CalendarDate; end: CalendarDate; y: null };   // nothing to compute for this bucket
```

- A point is one API bucket. `start` and `end` are the bucket's first and last days after clipping to the range; the x position is `start`.
- `sampleSize` appears in the hover as "based on 14 pull requests". The dimension supplies the noun for each metric (`SampleNoun`: singular and plural); it is shown only when the API provides a sample size.
- A dimension declares each metric's `Unit` and better direction from the API's contract, which fixes both per route; the `unit` and `statistic` the API names decide the `Unit`. Durations are minutes, the unit the API serves them in.
- `ChartSpec` also carries the metric's `sampleNoun`, for the hover.

`ChartSpec`, `Unit`, the formatters, period names, and color assignment are plain TypeScript in `shared/charting/model` with no Plotly or React import, so dimensions can build and unit-test specs without a DOM. The Plotly mapping and React components live in `shared/charting/plotly` and `shared/charting/ui`.

## Data Quality Presentation

| Condition (from the API) | How it is drawn | How it is labeled |
|---|---|---|
| Point with `y: null` | Lines break at the gap (`connectgaps: false`); no bar | Hover: "No data for {period}"; the number of buckets without data is shown under the chart when any exist |
| Point with `partial: true` | Hollow marker, dashed segment into it; bar with hatch pattern | Hover: "Partial — {period} is not complete"; legend note "Hollow / hatched = partial" |
| Every point null, or no points | No chart; empty panel | "No data for this date range" and the date range |
| `dataThrough` provided | — | Footer: "Data through {dataThrough}" as a calendar date |
| `asOf` provided | — | Footer: "Computed {asOf}" in the user's local time zone |

The API marks a bucket partial when the range clips it or when it ends after the scope's `dataThrough`, so a source item whose collection has stalled shows its recent buckets as partial; that is how out-of-date data is labeled. Charting never infers partial, missing, or out-of-date data itself — for example, it does not compare `dataThrough` with today — and when the API sends no such flags, Charting adds no warning of its own.

## Formatting

| Unit | Axis and hover format | Example |
|---|---|---|
| `count` | Integer with thousands separators | `1,204` |
| `number` | One decimal place, then the label | `182.4 lines` |
| `percent` | Values are 0–100; one decimal place, `%` suffix | `83.4%` |
| `duration` | Values are minutes; shown in the largest of `min`, `h`, `d` giving a value ≥ 1, one decimal; under one minute as `min` | `3.2 h` |
| `rate` | One decimal place, then the label | `2.4 comments per 100 lines` |

- Formatting uses the browser's locale for separators.
- Hover shows the series label, the formatted value, and the bucket's period: a one-day bucket as its date ("12 Aug 2026"), a longer one as the range from its first to its last day in the browser's locale ("Sep 1 – 6, 2026" in US English). The period always comes from `start` and `end`, so a bucket clipped by the range is named for the days it covers.
- Bucket dates are **calendar dates**, displayed without time-zone conversion — a daily bucket for 12 Aug is labeled 12 Aug for every viewer. `asOf` is an instant and is shown in the user's local time zone.

## Interaction

- Hover with a unified x tooltip.
- Click a legend entry to hide or show a series; double-click to isolate it.
- Drag to zoom the x axis; double-click to reset. Zoom is a view-only change and does not alter the date range in the URL.
- The Plotly mode bar shows only "Download PNG" and "Reset axes".
- Each chart has a "Show table" toggle that renders the same series as an accessible HTML table — one row per bucket, one column per series, missing values marked "No data", partial values marked "(partial)". The chart container has an `aria-label` summarizing the title, date range, and series.

## Colors

- One categorical palette of 8 colors, distinguishable under common color-vision deficiencies. The tenant series always takes the first color; source items take the rest by `Series.id` in order of first appearance on the page, so a source item keeps its color across the page's charts.
- Direction-of-change indicators take the metric's better direction from the API: `HIGHER` or `LOWER`, or `null` for a metric that is neither better nor worse in itself. For `HIGHER` and `LOWER`, the indicator uses two semantic colors (better / worse), always paired with an arrow and the text "better" or "worse", never color alone. For `null`, it shows the arrow and "up" or "down" in a neutral color, with no judgment.
- A change is shown as a signed percentage with one decimal ("+9.8%", "−9.8%"), the arrow following the sign. A change of exactly 0 reads "No change", with no arrow and no judgment.
- Partial and missing styles never rely on color alone.

## Plotly Integration

- Plotly is loaded as the `plotly.js-basic-dist-min` bundle (scatter, bar, pie), in its own lazily loaded chunk, so routes without charts do not download it.
- `PlotlyChart` is a thin React component that calls `Plotly.react` on spec changes, `Plotly.purge` on unmount, and resizes with a `ResizeObserver`. It is the only component that touches Plotly's API.
- Charts render with `responsive: true`, the shared layout template (font, margins, grid, axis styles), and `displaylogo: false`.

## Panel States

`ChartPanel` wraps a chart with the states every dimension needs, so they read the same everywhere: loading (skeleton at the chart's size), error (from `dataFailureOf`, with retry), empty, and loaded with the quality labels above.

## Dimension Page Kit

Every reporting dimension page is assembled from the same parts, in `shared/charting/dimension`. A dimension supplies its metric definitions and data; the kit supplies layout and behavior.

```ts
type DimensionMetric = {
  id: string;                    // the API's route segment, e.g. 'pr-cycle-time'
  label: string;                 // 'PR Cycle Time'
  kind: 'line' | 'bar';
  unit: Unit;                    // fixed per route by the API's contract
  betterDirection: 'HIGHER' | 'LOWER' | null;
  sampleNoun?: SampleNoun;       // { one: 'pull request', other: 'pull requests' }
};

type MetricSummary = {
  value: number | null;
  sampleSize: number | null;
  changePercent: number | null;
};
```

### Metric catalog

Improvement names a ticket's metric by a dimension's route segment and metric id, and shows its label and values the way the dimension does. Each dimension describes itself once for that purpose:

```ts
type ReportingAreaCatalog = {
  area: string;                         // the dimension's route segment, e.g. 'development-velocity'
  title: string;                        // 'Development Velocity'
  sourceItems: {
    path: string;                       // its source-item route, e.g. 'repositories'
    label: string;                      // 'Repository'
    all: string;                        // 'All repositories': the whole tenant
  };
  metrics: readonly DimensionMetric[];  // the same definitions its page uses
};
```

`MetricCatalogProvider` and `useMetricCatalog()` carry the list, which the App Shell builds from the area descriptors. `formatValue` and `formatChange` are exported, so values shown outside a chart read the same as on one.

| Part | Behavior |
|---|---|
| `DimensionPage` | Title line (dimension · tenant · resolved date range), granularity control, tiles, panels, source-item table, in that order |
| `MetricTiles` | One tile per metric, from the tenant series' summary: the range's value, its sample size, and its change from the previous period of the same length as a percentage with the direction indicator. "—" for a value the API did not provide; no indicator when it provides no change. |
| `SourceItemTable` | One row per source item the API lists for the range, with its range value per metric; sortable by any column, with the dimension's default sort; "—" for a missing value and "No data" for an item with no value for any metric. An item the API marks as no longer configured is labeled "Removed from configuration". |
| Comparison | Checking a row in `SourceItemTable` adds that item's series to every panel beside the tenant series; unchecking removes it. Tiles always show tenant-level values. Up to 5 items at once; at 5, unchecked rows are disabled with the reason. Selection is in the query string (`compare=`), so it is shareable; it is cleared on tenant switch and when moving to another dimension page. In a link, items the source-item list does not contain are dropped and only the first 5 are kept, and the URL is corrected without a message. |
| `GranularityControl` | Day, week, or month. With none chosen, the page asks the API without one and shows the granularity the API used. A choice is kept in the query string (`granularity=`) and kept when moving between dimension pages and tenants. An unknown value in a link is dropped and the URL corrected without a message. |
| `NoSourceItems` | When the source-item list is empty: "No {source items} are configured for this tenant", with a link to tenant configuration for users with `editTenantConfiguration` |
| `OpenRcaTicket` | A link "Open RCA ticket" in each chart panel's header, named "Open RCA ticket for {metric label}", shown only when the area context's `may('writeImprovementTickets')` holds. It goes to `newRcaTicketLink({ area, metric })` from `shared/ui/areaLinks`: Improvement's new-ticket form with that metric for the whole tenant. `area` is the dimension's route segment, a `DimensionPage` prop. |

Changing the comparison or the granularity replaces the current browser history entry rather than adding one, so Back returns to the previous page or date range.

A panel's request carries the range, the granularity if chosen, and the compared source items, so each panel is one API call however many items are compared. While a `compare=` value is present, panels wait for the source-item list, so that only items it contains are sent; with nothing compared, panels and the list load together. If the list fails to load, its failure and retry take the table's place and panels load the tenant's series alone, so a broken list never holds back the charts.

## Decisions & Alternatives

| Decision | Chosen | Alternatives Considered | Rationale |
|---|---|---|---|
| Interface to dimensions | Plotly-free `ChartSpec` | Dimensions build Plotly traces directly | Keeps Plotly in one module, makes conventions (gaps, partials, formats) impossible to skip, and lets specs be unit-tested without a DOM. |
| React binding | Own thin `PlotlyChart` over `Plotly.react` | `react-plotly.js` | The wrapper is a few dozen lines; owning it avoids a lightly maintained dependency and controls bundle choice and cleanup. |
| Plotly bundle | `plotly.js-basic-dist-min`, lazy | Full `plotly.js-dist-min`; custom partial build | The basic bundle covers the chart kinds in use at about a third of the full size; a custom build adds build complexity for little extra saving. |
| Chart kinds | Line and bar over date buckets | Also scatter of individual records and pie of shares | No reporting area of the API serves per-record data or shares; a kind is added with the first area that serves its data. |
| Missing values | Gaps | Zero-fill; interpolate | Zero and interpolated values are values the API never returned. |
| Out-of-date data | The API's partial flags plus a "Data through" footer | A warning when `dataThrough` is before today | Only the API knows how far each scope's data goes and marks the affected buckets. Comparing with today would warn on every range ending today, since the latest day is collected after it ends. |
| Tile values | The API's range summary | Computed from the bucket values | A mean over a range cannot be computed from bucket means; the API computes it from stored sums. |
| Durations | Minutes, as served | Converted to seconds in the adapter | One unit end to end leaves nothing to get wrong. |
| Means of counts | A `number` unit with one decimal and a label | Formatting them as integers | A mean of 182.4 lines rounded to 182 hides precision the API provides; the label keeps the axis readable. |
| Bucket period names | From the bucket's own first and last days | "Week of …" from the granularity | Buckets are clipped to the range, so the first and last may be shorter than a week or month. |
| Default granularity | The API's, shown in the control | The UI picks by range length | The API applies one rule for every caller and reports what it used. |
| Accessible alternative | "Show table" per chart | Only `aria-label` summaries | Analysts and screen-reader users both need exact values; the table serves both and doubles as a copy source. |
| Bucket date labels | Displayed as calendar dates, unconverted | Convert bucket starts to local time | A bucket names a day, not an instant; converting would shift labels across midnight for some viewers. |
| Neutral direction | The API's `null` better direction, shown without better/worse wording | Force every metric to higher or lower | Some metrics (ticket counts, comment ratios) are healthy or worrying only in context; judging them is `opex-insights-workflow`'s job. |
| Home of the dimension page kit | Charting (`shared/charting/dimension`) | Code Quality's `ui` layer; per-dimension copies | All dimensions use it; areas cannot import each other; one implementation keeps the pages consistent. |

## Open Questions & Future Decisions

### Deferred
1. A dark theme, if wanted.
2. Per-record scatter and share pie charts, when an API area serves that data.

## References

- `docs/high-level-design.md` — Presentation, not computation; Tenets
- `opex-web-api` `docs/intent/api-conventions/api-conventions-design.md` — *Reporting-area metrics*, *Date range*
- `docs/intent/api-client/api-client-design.md` — `ApiError`
- `docs/intent/app-shell/app-shell-design.md` — `dataFailureOf` and `DataFailure`
