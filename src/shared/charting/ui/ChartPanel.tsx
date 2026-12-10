import { useId, useMemo, useState, type ReactNode } from 'react';
import { DataFailure, type DataFailureState } from '../../ui/DataFailure';
import { formatCalendarDate, formatInstant } from '../../ui/formatDate';
import { hasData, hasPartial, periodsWithoutData, type ChartSpec } from '../model/chartSpec';
import type { ColorOf } from '../model/colors';
import { periodName } from '../model/format';
import { tableOf } from '../model/table';
import { toFigure } from '../plotly/figure';
import { PlotlyChart } from '../plotly/PlotlyChart';

export type ChartPanelState =
  | { readonly status: 'loading' }
  | {
      readonly status: 'failed';
      readonly failure: DataFailureState | null;
      readonly retry: () => void;
    }
  | { readonly status: 'loaded'; readonly spec: ChartSpec };

export interface ChartPanelProps {
  readonly title: string;
  readonly state: ChartPanelState;
  readonly colorOf: ColorOf;
  /** A link or control shown beside the panel's heading. */
  readonly action?: ReactNode;
}

/** The chart's height, which the loading skeleton keeps. */
export const CHART_HEIGHT = 320;

const chartSize = { height: `${String(CHART_HEIGHT)}px` };

/** One chart with its heading, states, notes, footers, and table. */
// @spec CHART-PANEL-001, CHART-PANEL-002
export function ChartPanel({ title, state, colorOf, action }: ChartPanelProps) {
  const headingId = useId();
  return (
    <section className="chart-panel" aria-labelledby={headingId}>
      <h2 id={headingId}>{title}</h2>
      {action}
      {state.status === 'loading' && (
        <div
          role="status"
          aria-label={`Loading ${title}`}
          className="chart-panel__skeleton"
          style={chartSize}
        />
      )}
      {state.status === 'failed' && state.failure !== null && (
        <DataFailure failure={state.failure} onRetry={state.retry} />
      )}
      {state.status === 'loaded' && <LoadedChart spec={state.spec} colorOf={colorOf} />}
    </section>
  );
}

function LoadedChart({ spec, colorOf }: { spec: ChartSpec; colorOf: ColorOf }) {
  const locale = navigator.language;
  const rangeName = periodName(spec.range.from, spec.range.to, locale);
  return (
    <>
      {hasData(spec) ? (
        <DrawnChart spec={spec} colorOf={colorOf} rangeName={rangeName} />
      ) : (
        // @spec CHART-QUAL-005
        <div className="chart-panel__empty">
          <p>No data for this date range</p>
          <p>{rangeName}</p>
        </div>
      )}
      <ChartFooter spec={spec} />
    </>
  );
}

// @spec CHART-QUAL-002, CHART-QUAL-004, CHART-INT-008
function DrawnChart({
  spec,
  colorOf,
  rangeName,
}: {
  spec: ChartSpec;
  colorOf: ColorOf;
  rangeName: string;
}) {
  const locale = navigator.language;
  const figure = useMemo(() => toFigure(spec, colorOf, locale), [spec, colorOf, locale]);
  const gaps = periodsWithoutData(spec);
  const label = `${spec.title}, ${rangeName}: ${spec.series.map((series) => series.label).join(', ')}`;
  return (
    <>
      <figure className="chart-panel__chart" aria-label={label} style={chartSize}>
        <PlotlyChart figure={figure} />
      </figure>
      {hasPartial(spec) && <p className="chart-panel__note">Hollow / hatched = partial</p>}
      {gaps > 0 && (
        <p className="chart-panel__note">
          {gaps === 1 ? '1 period without data' : `${String(gaps)} periods without data`}
        </p>
      )}
      <ChartTableToggle spec={spec} />
    </>
  );
}

// @spec CHART-INT-007
function ChartTableToggle({ spec }: { spec: ChartSpec }) {
  const [shown, setShown] = useState(false);
  const tableId = useId();
  const table = useMemo(() => (shown ? tableOf(spec, navigator.language) : null), [shown, spec]);
  return (
    <>
      <button
        type="button"
        aria-expanded={shown}
        aria-controls={tableId}
        onClick={() => {
          setShown((current) => !current);
        }}
      >
        {shown ? 'Hide table' : 'Show table'}
      </button>
      <div id={tableId}>
        {table !== null && (
          <table aria-label={spec.title}>
            <thead>
              <tr>
                <th scope="col">Period</th>
                {table.columns.map((column, index) => (
                  // Labels can repeat; their position cannot.
                  <th scope="col" key={`${String(index)}-${column}`}>
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row) => (
                <tr key={row.period}>
                  <th scope="row">{row.period}</th>
                  {row.cells.map((cell, index) => (
                    <td key={String(index)}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}

// @spec CHART-QUAL-006, CHART-QUAL-007
function ChartFooter({ spec }: { spec: ChartSpec }) {
  const locale = navigator.language;
  if (spec.dataThrough === null && spec.asOf === null) return null;
  return (
    <footer className="chart-panel__footer">
      {spec.dataThrough !== null && (
        <p>Data through {formatCalendarDate(spec.dataThrough, locale)}</p>
      )}
      {spec.asOf !== null && <p>Computed {formatInstant(spec.asOf, locale)}</p>}
    </footer>
  );
}
