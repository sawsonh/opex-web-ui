import { describe, expect, it } from 'vitest';
import { TENANT_SERIES_ID } from './chartSpec';
import { PALETTE, createColorAssigner } from './colors';

function luminance(hex: string): number {
  const channel = (offset: number) => {
    const c = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

// @spec CHART-COLOR-001
describe('series colors', () => {
  it('come from eight distinct colors, each readable on white', () => {
    expect(PALETTE).toHaveLength(8);
    expect(new Set(PALETTE).size).toBe(8);
    for (const color of PALETTE) {
      expect(color).toMatch(/^#[0-9a-f]{6}$/);
      expect(1.05 / (luminance(color) + 0.05)).toBeGreaterThanOrEqual(3);
    }
  });

  it('give the tenant the first color and source items the rest, by first appearance', () => {
    const colorOf = createColorAssigner();
    expect(colorOf('acme/web')).toBe(PALETTE[1]);
    expect(colorOf(TENANT_SERIES_ID)).toBe(PALETTE[0]);
    expect(colorOf('acme/api')).toBe(PALETTE[2]);
    expect(colorOf('acme/web')).toBe(PALETTE[1]);
  });

  it('never give a source item the tenant’s color, however many there are', () => {
    const colorOf = createColorAssigner();
    const colors = Array.from({ length: 10 }, (_, index) => colorOf(`item-${String(index)}`));
    expect(colors).not.toContain(PALETTE[0]);
    expect(colors.slice(0, 7)).toEqual(PALETTE.slice(1));
  });
});
