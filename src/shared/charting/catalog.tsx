import { createContext, useContext } from 'react';
import type { DimensionMetric } from './dimension/dimensionData';

/** One reporting dimension, as Improvement names and shows its metrics on tickets. */
export interface ReportingAreaCatalog {
  /** The dimension's route segment, e.g. `development-velocity`. */
  readonly area: string;
  /** The dimension's name, e.g. "Development Velocity". */
  readonly title: string;
  readonly sourceItems: {
    /** The dimension's source-item route under its area, e.g. `repositories`. */
    readonly path: string;
    /** One source item's label, e.g. "Repository". */
    readonly label: string;
    /** The whole tenant's label, e.g. "All repositories". */
    readonly all: string;
  };
  /** The same definitions the dimension's page uses. */
  readonly metrics: readonly DimensionMetric[];
}

export const MetricCatalogProvider = createContext<readonly ReportingAreaCatalog[]>([]);

/** The reporting dimensions' catalog entries, in registry order. */
export function useMetricCatalog(): readonly ReportingAreaCatalog[] {
  return useContext(MetricCatalogProvider);
}
