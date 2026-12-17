import { describe, expect, it } from 'vitest';
import { CATALOG, catalogCategory, catalogEntry, OPENING_CATALOG, openingCatalog, openingEntry } from './catalog';

describe('the catalog', () => {
  it('has the starter furniture set', () => {
    expect(catalogCategory('furniture').map((e) => e.name)).toEqual([
      'Sofa',
      'Armchair',
      'Coffee table',
      'Dining table',
      'Dining chair',
      'Bar stool',
      'Queen bed',
      'King bed',
      'Nightstand',
      'Dresser',
      'Desk',
      'Rug',
    ]);
  });

  it('gives every entry a unique id, a footprint, a default size and default options', () => {
    expect(new Set(CATALOG.map((e) => e.id)).size).toBe(CATALOG.length);
    for (const entry of CATALOG) {
      expect(['rectangle', 'round']).toContain(entry.footprint);
      expect(entry.defaultSize.width).toBeGreaterThan(0);
      expect(entry.defaultSize.depth).toBeGreaterThan(0);
      expect(entry.defaultSize.height).toBeGreaterThan(0);
      for (const option of entry.options) {
        expect(option.choices.map((c) => c.id)).toContain(option.default);
      }
    }
  });

  it('sizes a queen bed at 60" × 80" and a king at 76" × 80" before the frame', () => {
    expect(catalogEntry('furniture.bed-queen')?.defaultSize).toMatchObject({ width: 5.5, depth: 7.25 });
    expect(catalogEntry('furniture.bed-king')?.defaultSize).toMatchObject({ width: 6.75, depth: 7.25 });
  });

  it('finds nothing for an unknown id', () => {
    expect(catalogEntry('furniture.unicorn')).toBeUndefined();
  });
});

describe('the opening catalog', () => {
  it('has the doors, windows and doorless opening', () => {
    expect(openingCatalog('door').map((e) => e.name)).toEqual([
      'Interior door',
      'Exterior door',
      'Sliding glass door',
      'French door',
      'Pocket door',
      'Barn door',
    ]);
    expect(openingCatalog('window').map((e) => e.name)).toEqual(['Single window', 'Double window', 'Picture window']);
    expect(openingCatalog('opening').map((e) => e.name)).toEqual(['Opening']);
  });

  it('gives each type a default size, with doors and openings standing on the floor', () => {
    expect(openingEntry('door.interior')?.defaultSize).toEqual({ width: 2.5, height: 6 + 8 / 12, sillHeight: 0 });
    expect(openingEntry('window.single')?.defaultSize).toEqual({ width: 3, height: 4, sillHeight: 3 });
    for (const entry of OPENING_CATALOG) {
      expect(entry.defaultSize.width).toBeGreaterThan(0);
      expect(entry.defaultSize.height).toBeGreaterThan(0);
      if (entry.kind !== 'window') expect(entry.defaultSize.sillHeight).toBe(0);
    }
    expect(new Set(OPENING_CATALOG.map((e) => e.id)).size).toBe(OPENING_CATALOG.length);
  });
});
