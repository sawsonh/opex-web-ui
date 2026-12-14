import type * as Plotly from 'plotly.js';

/** The part of Plotly's API that `PlotlyChart` uses. */
export type PlotlyApi = Pick<typeof Plotly, 'react' | 'purge' | 'Plots'>;

let loading: Promise<PlotlyApi> | null = null;

/** Plotly's basic bundle, in its own chunk, fetched the first time a chart draws. */
// @spec CHART-MODEL-002, CHART-PLOTLY-001
export function loadPlotly(): Promise<PlotlyApi> {
  loading ??= import('plotly.js-basic-dist-min').then(
    (module) => module.default as PlotlyApi,
    (error: unknown) => {
      loading = null;
      throw error;
    },
  );
  return loading;
}
