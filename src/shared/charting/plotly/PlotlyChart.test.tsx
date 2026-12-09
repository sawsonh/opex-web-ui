import { render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakePlotly, fakeResizeObserver } from '../../../test/fakePlotly';
import type { Figure } from './figure';
import { PlotlyChart } from './PlotlyChart';

const plotly = vi.hoisted(() => ({ current: null as ReturnType<typeof fakePlotly> | null }));
vi.mock('./loadPlotly', () => ({
  loadPlotly: () => Promise.resolve(plotly.current?.api),
}));

const FIRST: Figure = { data: [{ y: [1] }], layout: { title: { text: 'a' } }, config: {} };
const SECOND: Figure = { data: [{ y: [2] }], layout: { title: { text: 'b' } }, config: {} };

beforeEach(() => {
  plotly.current = fakePlotly();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

// @spec CHART-PLOTLY-002
describe('PlotlyChart', () => {
  it('draws with Plotly.react, again when the figure changes, and purges on unmount', async () => {
    fakeResizeObserver();
    const fake = plotly.current;
    const view = render(<PlotlyChart figure={FIRST} />);
    await waitFor(() => {
      expect(fake?.react).toHaveBeenCalledTimes(1);
    });
    const element = fake?.react.mock.calls[0]?.[0];
    expect(fake?.react).toHaveBeenLastCalledWith(element, FIRST.data, FIRST.layout, FIRST.config);

    view.rerender(<PlotlyChart figure={SECOND} />);
    await waitFor(() => {
      expect(fake?.react).toHaveBeenLastCalledWith(
        element,
        SECOND.data,
        SECOND.layout,
        SECOND.config,
      );
    });

    view.unmount();
    expect(fake?.purge).toHaveBeenCalledWith(element);
  });

  it('resizes the chart when its container changes size, and stops watching on unmount', async () => {
    const observer = fakeResizeObserver();
    const fake = plotly.current;
    const view = render(<PlotlyChart figure={FIRST} />);
    await waitFor(() => {
      expect(fake?.react).toHaveBeenCalled();
    });

    observer.resizeAll();
    expect(fake?.resize).toHaveBeenCalledWith(fake?.react.mock.calls[0]?.[0]);

    view.unmount();
    expect(observer.disconnect).toHaveBeenCalled();
  });

  it('draws nothing if it unmounts before Plotly has loaded', async () => {
    fakeResizeObserver();
    const fake = plotly.current;
    const view = render(<PlotlyChart figure={FIRST} />);
    view.unmount();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fake?.react).not.toHaveBeenCalled();
  });
});
