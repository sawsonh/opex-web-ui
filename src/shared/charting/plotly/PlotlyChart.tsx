import { useEffect, useRef, useState } from 'react';
import type { Figure } from './figure';
import { loadPlotly, type PlotlyApi } from './loadPlotly';

export interface PlotlyChartProps {
  readonly figure: Figure;
}

/** The only component that touches Plotly: draws a figure into a div and keeps it sized. */
// @spec CHART-PLOTLY-002
export function PlotlyChart({ figure }: PlotlyChartProps) {
  const element = useRef<HTMLDivElement>(null);
  const [plotly, setPlotly] = useState<PlotlyApi | null>(null);

  useEffect(() => {
    let mounted = true;
    loadPlotly().then(
      (api) => {
        if (mounted) setPlotly(() => api);
      },
      () => {
        // The chunk failed to load; the panel's figure label and table still carry the data.
      },
    );
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const target = element.current;
    if (plotly === null || target === null) return;
    void plotly.react(target, figure.data, figure.layout, figure.config);
  }, [plotly, figure]);

  useEffect(() => {
    const target = element.current;
    if (plotly === null || target === null) return;
    const observer = new ResizeObserver(() => {
      plotly.Plots.resize(target);
    });
    observer.observe(target);
    return () => {
      observer.disconnect();
      plotly.purge(target);
    };
  }, [plotly]);

  return <div ref={element} className="plotly-chart" />;
}
