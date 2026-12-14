import { TENANT_SERIES_ID } from './chartSpec';

/**
 * Eight categorical colors, distinguishable under common color-vision deficiencies
 * (Okabe–Ito, darkened where needed to read at 3:1 on white).
 */
export const PALETTE: readonly string[] = [
  '#1f4e8c',
  '#c25e00',
  '#007a5a',
  '#b0307a',
  '#0072b2',
  '#8a6d00',
  '#5b4b9a',
  '#a33a2c',
];

export type ColorOf = (seriesId: string) => string;

/** One per page: the tenant series takes the first color, others the rest by first appearance. */
// @spec CHART-COLOR-001
export function createColorAssigner(): ColorOf {
  const assigned = new Map<string, string>();
  const itemColors = PALETTE.slice(1);
  return (seriesId) => {
    if (seriesId === TENANT_SERIES_ID) return PALETTE[0] ?? '';
    let color = assigned.get(seriesId);
    if (color === undefined) {
      color = itemColors[assigned.size % itemColors.length] ?? '';
      assigned.set(seriesId, color);
    }
    return color;
  };
}
