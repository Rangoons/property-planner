// The catalog (SPEC.md §6): everything that can be placed as an item.
// Static typed data, not user data. Furniture comes first; stairs and
// kitchen cabinets add their own categories and entries here.

/** The Decorate and Build tab groupings that items are picked from. */
export type CatalogCategory = 'furniture' | 'stairs';

/** One choice for an option, such as a fabric or wood finish. */
export interface OptionChoice {
  id: string;
  name: string;
  /** sRGB hex, used to draw the item. */
  color: string;
}

/** Something about an item that can be changed, such as its fabric. */
export interface CatalogOption {
  id: string;
  name: string;
  choices: readonly OptionChoice[];
  /** The id of the choice a new item starts with. */
  default: string;
}

/** Item sizes in feet. Width runs along the item's front; depth runs front to back. */
export interface ItemSize {
  width: number;
  depth: number;
  height: number;
}

export interface CatalogEntry {
  /** e.g. `furniture.sofa`; stored on items as `catalogId`. */
  id: string;
  name: string;
  category: CatalogCategory;
  /** The shape the item covers on the floor, width × depth. */
  footprint: 'rectangle' | 'round';
  defaultSize: ItemSize;
  /** Whether the item's footprint is pulled flush against a nearby wall. */
  snapsToWalls: boolean;
  options: readonly CatalogOption[];
}

const FABRICS: readonly OptionChoice[] = [
  { id: 'fabric.oatmeal', name: 'Oatmeal', color: '#d8cdb8' },
  { id: 'fabric.slate', name: 'Slate', color: '#6f7a84' },
  { id: 'fabric.sage', name: 'Sage', color: '#a3b09a' },
  { id: 'fabric.rust', name: 'Rust', color: '#b0664a' },
];

const WOODS: readonly OptionChoice[] = [
  { id: 'wood.oak', name: 'Oak', color: '#c49a6c' },
  { id: 'wood.walnut', name: 'Walnut', color: '#7a5236' },
  { id: 'wood.white', name: 'White', color: '#eeebe4' },
  { id: 'wood.black', name: 'Black', color: '#2f2d2b' },
];

const RUGS: readonly OptionChoice[] = [
  { id: 'rug.cream', name: 'Cream', color: '#ece3cf' },
  { id: 'rug.indigo', name: 'Indigo', color: '#3e4f73' },
  { id: 'rug.terracotta', name: 'Terracotta', color: '#c07a5a' },
  { id: 'rug.gray', name: 'Gray', color: '#a7a9a8' },
];

const fabric: CatalogOption = { id: 'fabric', name: 'Fabric', choices: FABRICS, default: 'fabric.oatmeal' };
const wood: CatalogOption = { id: 'wood', name: 'Wood', choices: WOODS, default: 'wood.oak' };
const rug: CatalogOption = { id: 'color', name: 'Color', choices: RUGS, default: 'rug.cream' };

const furniture = (
  id: string,
  name: string,
  [width, depth, height]: [number, number, number],
  options: readonly CatalogOption[],
  more: Partial<Pick<CatalogEntry, 'footprint' | 'snapsToWalls'>> = {},
): CatalogEntry => ({
  id: `furniture.${id}`,
  name,
  category: 'furniture',
  footprint: 'rectangle',
  defaultSize: { width, depth, height },
  snapsToWalls: true,
  options,
  ...more,
});

export const CATALOG: readonly CatalogEntry[] = [
  furniture('sofa', 'Sofa', [7, 3, 2.75], [fabric, wood]),
  furniture('armchair', 'Armchair', [3, 3, 2.75], [fabric, wood]),
  furniture('coffee-table', 'Coffee table', [4, 2, 1.5], [wood]),
  furniture('dining-table', 'Dining table', [6, 3, 2.5], [wood]),
  furniture('dining-chair', 'Dining chair', [1.5, 1.75, 3], [wood], { snapsToWalls: false }),
  furniture('bar-stool', 'Bar stool', [1.25, 1.25, 2.5], [wood], { footprint: 'round', snapsToWalls: false }),
  // Mattress plus a 3" frame each side and a 1" frame at the foot, with a headboard.
  furniture('bed-queen', 'Queen bed', [5.5, 7.25, 4], [fabric, wood]),
  furniture('bed-king', 'King bed', [6.75, 7.25, 4], [fabric, wood]),
  furniture('nightstand', 'Nightstand', [2, 1.5, 2], [wood]),
  furniture('dresser', 'Dresser', [5, 1.5, 2.75], [wood]),
  furniture('desk', 'Desk', [4.5, 2, 2.5], [wood]),
  furniture('rug', 'Rug', [8, 5, 0.05], [rug], { snapsToWalls: false }),
  // A straight run. Its depth (the run) and height (the rise) come from the
  // level heights (see stairs.ts); these are for a 9' ceiling and 1' floor.
  {
    id: 'stairs.straight',
    name: 'Stairs',
    category: 'stairs',
    footprint: 'rectangle',
    defaultSize: { width: 3, depth: 12.5, height: 10 },
    snapsToWalls: true,
    options: [wood],
  },
];

export function catalogEntry(id: string): CatalogEntry | undefined {
  return CATALOG.find((e) => e.id === id);
}

export function catalogCategory(category: CatalogCategory): CatalogEntry[] {
  return CATALOG.filter((e) => e.category === category);
}

/** The options a new item starts with: each option's default choice. */
export function defaultOptions(entry: CatalogEntry): Record<string, string> {
  return Object.fromEntries(entry.options.map((o) => [o.id, o.default]));
}
