import type { Granularity } from './dimensionData';

const OPTIONS: readonly { readonly value: Granularity; readonly label: string }[] = [
  { value: 'DAY', label: 'Day' },
  { value: 'WEEK', label: 'Week' },
  { value: 'MONTH', label: 'Month' },
];

export interface GranularityControlProps {
  /** The chosen granularity, else the one the API used; `null` until known. */
  readonly shown: Granularity | null;
  readonly onChoose: (granularity: Granularity) => void;
}

// @spec CHART-KIT-008
export function GranularityControl({ shown, onChoose }: GranularityControlProps) {
  return (
    <div role="group" aria-label="Granularity" className="granularity">
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={shown === option.value}
          onClick={() => {
            if (shown !== option.value) onChoose(option.value);
          }}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
