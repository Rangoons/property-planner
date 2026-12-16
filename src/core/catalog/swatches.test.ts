import { describe, expect, it } from 'vitest';
import { DEFAULT_FLOOR } from '../project';
import { DEFAULT_PAINT, FLOORS, PAINT, SWATCH_SETS, swatchById, swatchSetOf } from './swatches';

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
