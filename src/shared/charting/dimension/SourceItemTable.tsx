import { useId, useState } from 'react';
import { formatValue } from '../model/format';
import type { DimensionMetric, SourceItemData } from './dimensionData';
import { MAX_COMPARED } from './dimensionQuery';
import { nextSort, sortSourceItems, type SourceItemSort } from './sourceItemSort';

export interface SourceItemTableProps {
  /** The table's name, e.g. "Repositories". */
  readonly name: string;
  /** The first column's heading, e.g. "Repository". */
  readonly heading: string;
  /** The source items' plural noun, for the comparison limit. */
  readonly noun: string;
  readonly metrics: readonly DimensionMetric[];
  readonly items: readonly SourceItemData[];
  readonly defaultSort: SourceItemSort;
  readonly compared: readonly string[];
  readonly onCompareChange: (compared: readonly string[]) => void;
}

type AriaSort = 'ascending' | 'descending' | undefined;

/** The source items with their range values, sortable, each with a Compare checkbox. */
// @spec CHART-KIT-004, CHART-KIT-005, CHART-KIT-006
export function SourceItemTable({
  name,
  heading,
  noun,
  metrics,
  items,
  defaultSort,
  compared,
  onCompareChange,
}: SourceItemTableProps) {
  const locale = navigator.language;
  const limitId = useId();
  const [sort, setSort] = useState(defaultSort);
  const atLimit = compared.length >= MAX_COMPARED;

  const ariaSort = (column: SourceItemSort['column']): AriaSort => {
    const same =
      sort.column.kind === column.kind &&
      (column.kind === 'key' || (sort.column.kind === 'metric' && sort.column.id === column.id));
    if (!same) return undefined;
    return sort.descending ? 'descending' : 'ascending';
  };

  const sortHeader = (column: SourceItemSort['column'], label: string, key: string) => (
    <th scope="col" key={key} aria-sort={ariaSort(column)}>
      <button
        type="button"
        onClick={() => {
          setSort(nextSort(sort, column));
        }}
      >
        {label}
      </button>
    </th>
  );

  return (
    <div className="source-items">
      <table aria-label={name}>
        <thead>
          <tr>
            <th scope="col">Compare</th>
            {sortHeader({ kind: 'key' }, heading, 'key')}
            {metrics.map((metric) =>
              sortHeader({ kind: 'metric', id: metric.id }, metric.label, metric.id),
            )}
          </tr>
        </thead>
        <tbody>
          {sortSourceItems(items, sort).map((item) => {
            const checked = compared.includes(item.key);
            const disabled = atLimit && !checked;
            const values = metrics.map((metric) => item.values[metric.id]?.value ?? null);
            return (
              <tr key={item.key}>
                <td>
                  <input
                    type="checkbox"
                    aria-label={`Compare ${item.key}`}
                    checked={checked}
                    disabled={disabled}
                    aria-describedby={disabled ? limitId : undefined}
                    onChange={() => {
                      onCompareChange(
                        checked
                          ? compared.filter((key) => key !== item.key)
                          : [...compared, item.key],
                      );
                    }}
                  />
                </td>
                <th scope="row">
                  {item.key}
                  {!item.configured && (
                    <>
                      {' '}
                      <span className="source-items__removed">Removed from configuration</span>
                    </>
                  )}
                </th>
                {values.every((value) => value === null) ? (
                  <td colSpan={metrics.length}>No data</td>
                ) : (
                  metrics.map((metric, index) => {
                    const value = values[index] ?? null;
                    return (
                      <td key={metric.id}>
                        {value === null ? '—' : formatValue(value, metric.unit, locale)}
                      </td>
                    );
                  })
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {atLimit && (
        <p id={limitId}>
          You can compare up to {MAX_COMPARED} {noun} at a time.
        </p>
      )}
    </div>
  );
}
