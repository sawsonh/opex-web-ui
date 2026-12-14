import { vi } from 'vitest';
import type { Figure } from '../shared/charting/plotly/figure';
import type { PlotlyApi } from '../shared/charting/plotly/loadPlotly';

/** A Plotly stand-in that records what it was asked to draw, per element. */
export function fakePlotly() {
  const drawn = new Map<HTMLElement, Figure>();
  const react = vi.fn((element: HTMLElement, data: unknown, layout: unknown, config: unknown) => {
    drawn.set(element, { data, layout, config } as Figure);
    return Promise.resolve(element);
  });
  const purge = vi.fn((element: HTMLElement) => {
    drawn.delete(element);
  });
  const resize = vi.fn(() => Promise.resolve());
  const api = { react, purge, Plots: { resize } } as unknown as PlotlyApi;
  return { api, react, purge, resize, drawn };
}

/** A `ResizeObserver` the test triggers by hand. */
export function fakeResizeObserver() {
  const callbacks = new Set<() => void>();
  const disconnect = vi.fn();
  class FakeResizeObserver {
    private readonly callback: () => void;
    constructor(callback: () => void) {
      this.callback = callback;
    }
    observe() {
      callbacks.add(this.callback);
    }
    unobserve() {
      callbacks.delete(this.callback);
    }
    disconnect() {
      callbacks.delete(this.callback);
      disconnect();
    }
  }
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  return {
    resizeAll: () => {
      for (const callback of callbacks) callback();
    },
    disconnect,
  };
}
