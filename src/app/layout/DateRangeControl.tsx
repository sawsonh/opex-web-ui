import { useId, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { DateRangePreset } from '../../shared/domain/dateRange';
import { formatCalendarDateRange } from '../../shared/ui/formatDate';
import {
  MAX_RANGE_DAYS,
  isTooLongCustomRange,
  isValidCustomRange,
  readRange,
  withRange,
} from '../dateRangeQuery';
import { useShell } from '../shellContext';

const PRESET_LABELS: Readonly<Record<DateRangePreset, string>> = {
  'last-7-days': 'Last 7 days',
  'last-30-days': 'Last 30 days',
  'last-90-days': 'Last 90 days',
  'last-quarter': 'Last quarter',
  'year-to-date': 'Year to date',
};

const CUSTOM = 'custom';

/** The date range picker; reads and writes the query string, pushing a history entry. */
// @spec SHELL-RANGE-003, SHELL-RANGE-005, SHELL-RANGE-008, SHELL-RANGE-010
export function DateRangeControl() {
  const { today } = useShell();
  const [searchParams, setSearchParams] = useSearchParams();
  const todayDate = today();
  const reading = readRange(searchParams, todayDate);
  const [editingCustom, setEditingCustom] = useState(false);
  const tooLongId = useId();
  const [from, setFrom] = useState(reading.resolved.from);
  const [to, setTo] = useState(reading.resolved.to);

  const value =
    reading.selected.kind === 'preset' && !editingCustom ? reading.selected.preset : CUSTOM;

  return (
    <div className="date-range">
      <select
        aria-label="Date range"
        value={value}
        onChange={(event) => {
          const chosen = event.target.value;
          if (chosen === CUSTOM) {
            setFrom(reading.resolved.from);
            setTo(reading.resolved.to);
            setEditingCustom(true);
            return;
          }
          setEditingCustom(false);
          setSearchParams(
            withRange(searchParams, { kind: 'preset', preset: chosen as DateRangePreset }),
          );
        }}
      >
        {Object.entries(PRESET_LABELS).map(([preset, label]) => (
          <option key={preset} value={preset}>
            {label}
          </option>
        ))}
        <option value={CUSTOM}>Custom range</option>
      </select>
      <span data-testid="resolved-range">
        {formatCalendarDateRange(reading.resolved, navigator.language)}
      </span>
      {value === CUSTOM && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setEditingCustom(false);
            setSearchParams(withRange(searchParams, { kind: 'custom', from, to }));
          }}
        >
          <label>
            From
            <input
              type="date"
              value={from}
              max={todayDate}
              onChange={(event) => {
                setFrom(event.target.value);
              }}
            />
          </label>
          <label>
            To
            <input
              type="date"
              value={to}
              max={todayDate}
              onChange={(event) => {
                setTo(event.target.value);
              }}
            />
          </label>
          <button
            type="submit"
            disabled={!isValidCustomRange(from, to, todayDate)}
            aria-describedby={isTooLongCustomRange(from, to, todayDate) ? tooLongId : undefined}
          >
            Apply
          </button>
          {isTooLongCustomRange(from, to, todayDate) && (
            <p id={tooLongId}>Choose at most {MAX_RANGE_DAYS} days.</p>
          )}
        </form>
      )}
    </div>
  );
}
