import type { Granularity, SourceItemData } from './dimensionData';

/** The most source items compared at once. */
export const MAX_COMPARED = 5;

const GRANULARITY_PARAMETER = 'granularity';
const COMPARE_PARAMETER = 'compare';

const GRANULARITIES: Readonly<Record<string, Granularity>> = {
  day: 'DAY',
  week: 'WEEK',
  month: 'MONTH',
};

export interface DimensionQuery {
  /** `null` when none is chosen, or the link's value is not one. */
  readonly granularity: Granularity | null;
  /** Whether the link has a `granularity=` that is not day, week, or month. */
  readonly unknownGranularity: boolean;
  /** The compared keys as the link gives them, in order, without repeats. */
  readonly compare: readonly string[];
}

// @spec CHART-KIT-007, CHART-KIT-008, CHART-KIT-014
export function readDimensionQuery(search: URLSearchParams): DimensionQuery {
  const value = search.get(GRANULARITY_PARAMETER);
  const granularity = value === null ? null : (GRANULARITIES[value] ?? null);
  const compare = (search.get(COMPARE_PARAMETER) ?? '')
    .split(',')
    .filter((key, index, keys) => key !== '' && keys.indexOf(key) === index);
  return {
    granularity,
    unknownGranularity: value !== null && granularity === null,
    compare,
  };
}

export function withGranularity(
  search: URLSearchParams,
  granularity: Granularity | null,
): URLSearchParams {
  const next = new URLSearchParams(search);
  if (granularity === null) next.delete(GRANULARITY_PARAMETER);
  else next.set(GRANULARITY_PARAMETER, granularity.toLowerCase());
  return next;
}

export function withCompare(search: URLSearchParams, compare: readonly string[]): URLSearchParams {
  const next = new URLSearchParams(search);
  if (compare.length === 0) next.delete(COMPARE_PARAMETER);
  else next.set(COMPARE_PARAMETER, compare.join(','));
  return next;
}

/** The link's compared keys that the list contains, the first 5 of them. */
// @spec CHART-KIT-012, CHART-KIT-016
export function knownCompared(
  compare: readonly string[],
  items: readonly SourceItemData[],
): readonly string[] {
  const keys = new Set(items.map((item) => item.key));
  return compare.filter((key) => keys.has(key)).slice(0, MAX_COMPARED);
}
