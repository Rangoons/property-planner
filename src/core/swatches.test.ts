import { describe, expect, it } from 'vitest';
import { DEFAULT_FLOOR } from './project';
import { CABINET_COLORS, DEFAULT_PAINT, DEFAULT_SIDING, FLOORS, PAINT, SIDING, SWATCH_SETS, swatchById, swatchSetOf } from './swatches';

const all = SWATCH_SETS.flatMap((set) => set.groups.flatMap((g) => g.swatches.map((s) => ({ set, swatch: s }))));

describe('swatch sets', () => {
  it('offers about 30 paint colors in whites, greiges, blues, greens and darks', () => {
    expect(PAINT.groups.map((g) => g.name)).toEqual(['Whites', 'Greiges', 'Blues', 'Greens', 'Darks']);
    const count = PAINT.groups.flatMap((g) => g.swatches).length;
    expect(count).toBeGreaterThanOrEqual(25);
    expect(count).toBeLessThanOrEqual(35);
  });

  it('offers wood, tile, vinyl plank, carpet and concrete floors', () => {
    expect(FLOORS.groups.map((g) => g.name)).toEqual([
      'Light wood',
      'Medium wood',
      'Dark wood',
      'Luxury vinyl plank',
      'Tile',
      'Carpet',
      'Concrete',
    ]);
  });

  it('offers board and batten in paint colors and stains, plus lap, brick and stucco siding', () => {
    expect(SIDING.groups.map((g) => g.name)).toEqual([
      'Board and batten, painted',
      'Board and batten, stained',
      'Horizontal lap',
      'Brick',
      'Stucco',
    ]);
    expect(SIDING.groups[0]!.swatches.length).toBeGreaterThanOrEqual(4);
    expect(SIDING.groups[1]!.swatches.length).toBeGreaterThanOrEqual(3);
    expect(swatchSetOf(DEFAULT_SIDING)).toBe(SIDING);
  });

  it('offers cabinet colors in paint colors and wood stains', () => {
    expect(CABINET_COLORS.groups.map((g) => g.name)).toEqual(['Painted', 'Wood stains']);
    expect(CABINET_COLORS.groups[0]!.swatches.length).toBeGreaterThanOrEqual(6);
    expect(CABINET_COLORS.groups[1]!.swatches.length).toBeGreaterThanOrEqual(4);
    expect(swatchSetOf('cab.white')).toBe(CABINET_COLORS);
  });

  it('gives every swatch a unique id under its set, a name and an sRGB color', () => {
    const ids = all.map(({ swatch }) => swatch.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const { set, swatch } of all) {
      expect(swatch.id.startsWith(`${set.id}.`)).toBe(true);
      expect(swatch.name.trim()).not.toBe('');
      expect(swatch.color).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('finds a swatch and its set by id, including the defaults', () => {
    expect(swatchById(DEFAULT_PAINT)?.name).toBe('Bright white');
    expect(swatchSetOf(DEFAULT_FLOOR)).toBe(FLOORS);
    expect(swatchById('paint.nope')).toBeUndefined();
  });
});
