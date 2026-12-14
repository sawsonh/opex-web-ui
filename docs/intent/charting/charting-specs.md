# Charting — EARS Specs

Design: `charting-design.md`

## Model

- [x] **CHART-MODEL-001**: The charting model (`ChartSpec`, `Unit`, formatters, period names, color assignment) shall have no dependency on Plotly, React, or the DOM.
- [x] **CHART-MODEL-002**: The charting module shall be the only module that imports Plotly, and `PlotlyChart` the only component that calls Plotly's API.
- [D] **CHART-MODEL-003**: When a `pie` `ChartSpec` has more or fewer than one series, the charting module shall reject it as invalid.

## Data quality

- [x] **CHART-QUAL-001**: When a point has `y: null`, the chart shall leave a gap at that bucket (lines broken, no bar), and its hover shall read "No data for {period}".
- [x] **CHART-QUAL-002**: When a chart has one or more `y: null` points, the chart panel shall state the number of buckets without data under the chart.
- [x] **CHART-QUAL-003**: The charting module shall never draw a missing value as zero and never interpolate across a missing value.
- [x] **CHART-QUAL-004**: When a point has `partial: true`, the chart shall draw it with a hollow marker and a dashed segment into it (line charts) or a hatched bar (bar charts), its hover shall read "Partial — {period} is not complete", and the legend shall note "Hollow / hatched = partial".
- [x] **CHART-QUAL-005**: When a `ChartSpec` has no points or only `y: null` points, the chart panel shall show no chart and the message "No data for this date range" with the date range.
- [x] **CHART-QUAL-006**: When a `ChartSpec` has a `dataThrough`, the chart panel shall show a footer "Data through {dataThrough}" as a calendar date without time-zone conversion; when `dataThrough` is null, it shall show no such footer.
- [x] **CHART-QUAL-007**: When a `ChartSpec` has an `asOf`, the chart panel shall show a footer "Computed {asOf}" in the browser's time zone; when `asOf` is null, it shall show no such footer.
- [x] **CHART-QUAL-008**: The charting module shall mark data as partial or missing only when the `ChartSpec` says so, and shall add no data-quality warning of its own, including none from comparing `dataThrough` with today.

## Formatting

- [x] **CHART-FMT-001**: The charting formatters shall format `count` values as integers with thousands separators, `number` and `rate` values with one decimal place followed by the unit's label, `percent` values (0–100) with one decimal place and a `%` suffix, and `duration` values (minutes) in the largest of minutes, hours, or days giving a value of at least 1 (minutes below one minute), with one decimal place.
- [x] **CHART-FMT-002**: The charting formatters shall use the browser's locale for number separators.
- [x] **CHART-FMT-003**: A chart's hover shall show the series label, the formatted value, and the bucket's period.
- [x] **CHART-FMT-004**: The charting module shall name a bucket's period from its `start` and `end` — the single date when they are equal, otherwise the date range from `start` to `end` in the browser's locale — as calendar dates without time-zone conversion, and shall show instants such as `asOf` in the browser's time zone.
- [x] **CHART-FMT-005**: When a point has a `sampleSize` and its metric has a sample noun, its hover shall show "based on {count} {noun}", using the noun's singular form for a count of 1 and its plural form otherwise.
- [D] **CHART-FMT-006**: When a point has `details`, its hover shall show each detail as "{label}: {value}" after the value, in order.
- [D] **CHART-FMT-007**: When a `pie` slice has `share`, its hover and label shall show that share as the percentage; Plotly's computed percentages shall be turned off, and a slice without `share` shall show its count only.

## Interaction

- [x] **CHART-INT-001**: Charts shall show one unified hover per bucket.
- [x] **CHART-INT-002**: Clicking a legend entry shall hide or show its series; double-clicking shall isolate it.
- [x] **CHART-INT-003**: Dragging on a chart shall zoom its x axis and double-clicking shall reset it, without changing the date range in the URL.
- [x] **CHART-INT-004**: The chart's mode bar shall offer only "Download PNG" and "Reset axes", and shall not show the Plotly logo.
- [D] **CHART-INT-005**: When a point with a `ref` is clicked and the chart has an `onPointSelect` handler, the chart shall call the handler with the point's `PointRef`.
- [D] **CHART-INT-006**: When a point with a `link` is clicked, the chart shall offer the link as a plain link opening in a new tab with `rel="noopener noreferrer"`, and shall make no request to it.
- [x] **CHART-INT-007**: Each chart shall have a "Show table" toggle that shows the same data as an HTML table with one row per bucket and one column per series, marking missing values "No data" and partial values "(partial)".
- [x] **CHART-INT-008**: Each chart container shall have an `aria-label` summarizing the chart's title, date range, and series.

## Colors

- [x] **CHART-COLOR-001**: The charting module shall assign series colors from an 8-color palette distinguishable under common color-vision deficiencies, the first color to the tenant series and the rest by `Series.id` in order of first appearance on the page, so a series keeps its color across the page's charts.
- [x] **CHART-COLOR-002**: When a metric's better direction is `HIGHER` or `LOWER`, its change indicator shall show an arrow, the word "better" or "worse", and the matching semantic color.
- [x] **CHART-COLOR-003**: When a metric's better direction is `null`, its change indicator shall show an arrow and the word "up" or "down" in a neutral color, without "better" or "worse".
- [x] **CHART-COLOR-005**: The change indicator shall show the change as a signed percentage with one decimal place and an arrow in the direction of its sign, and shall show a change of 0 as "No change" with no arrow and no judgment.
- [x] **CHART-COLOR-004**: The charting module shall never convey partial data, missing data, or direction of change by color alone.

## Plotly integration

- [x] **CHART-PLOTLY-001**: The charting module shall load Plotly as the `plotly.js-basic-dist-min` bundle in a lazily loaded chunk that routes without charts do not request.
- [x] **CHART-PLOTLY-002**: `PlotlyChart` shall call `Plotly.react` when its spec changes, `Plotly.purge` when it unmounts, and resize the chart when its container's size changes.

## Panel states

- [x] **CHART-PANEL-001**: While a chart's data is loading, `ChartPanel` shall show a skeleton at the chart's size.
- [x] **CHART-PANEL-002**: If a chart's data fails to load, then `ChartPanel` shall show the failure as `DataFailure` presents it, with a retry.

## Dimension page kit

- [x] **CHART-KIT-001**: `DimensionPage` shall show, in order, a title line (dimension · tenant · resolved date range), the granularity control, the metric tiles, the chart panels, and the source-item table.
- [x] **CHART-KIT-002**: `MetricTiles` shall show, for each metric, the tenant series' summary value, its sample size when the API provides one, and its change percentage with the metric's direction indicator.
- [x] **CHART-KIT-003**: `MetricTiles` shall show tenant-level values whatever is checked for comparison, show "—" for a value the API did not provide, and show no indicator when the API provides no change.
- [x] **CHART-KIT-004**: `SourceItemTable` shall show one row per source item the API lists for the range with its range value per metric, sortable by any column, initially sorted by the dimension's default sort, with "—" for a missing value, "No data" for an item with no value for any metric, and "Removed from configuration" for an item the API marks as not configured.
- [x] **CHART-KIT-005**: When the user checks a row in `SourceItemTable`, every chart panel on the page shall add that source item's series beside the tenant series; unchecking shall remove it.
- [x] **CHART-KIT-006**: While 5 source items are checked for comparison, `SourceItemTable` shall disable the unchecked rows and state why.
- [x] **CHART-KIT-007**: The comparison selection shall be read from and written to the query string as `compare=`, and cleared when the user switches tenant or moves to another dimension page.
- [x] **CHART-KIT-008**: `GranularityControl` shall offer day, week, and month; while none is chosen, the dimension page shall request without a granularity and the control shall show the granularity the API used; a choice shall be read from and written to the query string as `granularity=` and kept when the user moves to another dimension page or tenant.
- [x] **CHART-KIT-009**: When the source-item list is empty, `NoSourceItems` shall show "No {source items} are configured for this tenant" and, when `can(user, 'editTenantConfiguration', tenant)`, a link to the tenant's Settings.
- [x] **CHART-KIT-010**: While the area context's `may('writeImprovementTickets')` holds, each chart panel shall show a link "Open RCA ticket for {metric label}" to Improvement's new-ticket form with the page's dimension and the panel's metric, and no scope or date range.
- [x] **CHART-KIT-011**: When the user changes the comparison selection or the granularity, the dimension page kit shall replace the current browser history entry rather than add one.
- [x] **CHART-KIT-012**: When a `compare=` value names source items the source-item list does not contain, or more than 5 items, the dimension page kit shall drop the unknown items, keep the first 5, and correct the URL without showing a message.
- [D] **CHART-KIT-013**: While source items are checked for comparison, a panel that plots individual records or parts of a whole shall show only the checked items' data.
- [x] **CHART-KIT-014**: When a `granularity=` value is not day, week, or month, the dimension page kit shall drop it and correct the URL without showing a message.
- [x] **CHART-KIT-015**: Each chart panel shall request its metric once for the range, the chosen granularity if any, and the compared source items, and shall build its tenant and comparison series from that one response.
- [x] **CHART-KIT-016**: While a `compare=` value is present, the chart panels shall wait for the source-item list and request only compared items that the list contains.
- [x] **CHART-KIT-017**: If the source-item list fails to load, then the dimension page kit shall show the failure with a retry in place of the source-item table, and the chart panels shall request without compared items.
