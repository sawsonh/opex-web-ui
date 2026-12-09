import type { SourceItemData } from './dimensionData';

/** The column the table is sorted by: the source item's key, or a metric id. */
export interface SourceItemSort {
  readonly column: { readonly kind: 'key' } | { readonly kind: 'metric'; readonly id: string };
  readonly descending: boolean;
}

function sortValue(item: SourceItemData, sort: SourceItemSort): string | number | null {
  return sort.column.kind === 'key' ? item.key : (item.values[sort.column.id]?.value ?? null);
}

/** Sorted by the column, missing values last whatever the direction; ties keep the API's order. */
// @spec CHART-KIT-004
export function sortSourceItems(
  items: readonly SourceItemData[],
  sort: SourceItemSort,
): SourceItemData[] {
  const direction = sort.descending ? -1 : 1;
  return [...items].sort((a, b) => {
    const left = sortValue(a, sort);
    const right = sortValue(b, sort);
    if (left === null || right === null) return left === right ? 0 : left === null ? 1 : -1;
    if (typeof left === 'string' || typeof right === 'string') {
      return direction * String(left).localeCompare(String(right));
    }
    return direction * (left - right);
  });
}

/** A click on a column: the other direction on the same column, else descending first. */
export function nextSort(
  current: SourceItemSort,
  column: SourceItemSort['column'],
): SourceItemSort {
  const same =
    current.column.kind === column.kind &&
    (column.kind === 'key' ||
      (current.column.kind === 'metric' && current.column.id === column.id));
  return { column, descending: same ? !current.descending : true };
}
