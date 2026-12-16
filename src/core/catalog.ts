// The catalog (SPEC.md §6): everything that can be placed as an item.
// Static typed data, not user data. Furniture and kitchen cabinets so far;
// stairs and appliances add their own categories and entries here.

/** The Decorate and Build tab groupings that items are picked from. */
export type CatalogCategory = 'furniture' | 'kitchen';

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
  /** Set for items that line up into runs, such as kitchen cabinets. */
  run?: RunRole;
  /** Feet above the floor the item sits at, e.g. upper cabinets. Default 0. */
  elevation?: number;
  /** The widths the item can take, in feet: `step` apart from `min` to `max`. Unset: fixed. */
  widths?: { min: number; max: number; step: number };
  /** The heights the item can take, in feet. Unset: fixed. */
  heights?: readonly number[];
  /** Whether pulling the item flush against a wall also turns its back to the wall. */
  backToWall?: boolean;
}

/** How an item takes part in a run (SPEC.md §4.6). */
export interface RunRole {
  /**
   * `floor` items stand on the floor (base and tall cabinets); `wall` items
   * hang on the wall (upper cabinets). Runs form within one band.
   */
  band: 'floor' | 'wall';
  /** Whether the countertop runs over the item. */
  countertop: boolean;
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

const inches = (n: number) => n / 12;

/** Cabinet widths snap to 3" steps from 9" to 48". */
export const CABINET_WIDTHS = { min: inches(9), max: inches(48), step: inches(3) } as const;
export const BASE_CABINET_HEIGHT = inches(34.5);
export const COUNTERTOP_THICKNESS = inches(1.5);
/** Uppers hang with their bottom 18" above the 36" counter. */
export const UPPER_CABINET_ELEVATION = BASE_CABINET_HEIGHT + COUNTERTOP_THICKNESS + inches(18);
export const UPPER_CABINET_HEIGHTS = [inches(30), inches(36), inches(42)] as const;
export const TALL_CABINET_HEIGHTS = [inches(84), inches(90), inches(96)] as const;

const cabinet = (
  id: string,
  name: string,
  widthInches: number,
  more: Partial<CatalogEntry> = {},
): CatalogEntry => ({
  id: `cabinet.${id}`,
  name,
  category: 'kitchen',
  footprint: 'rectangle',
  defaultSize: { width: inches(widthInches), depth: inches(24), height: BASE_CABINET_HEIGHT },
  snapsToWalls: true,
  backToWall: true,
  options: [],
  run: { band: 'floor', countertop: true },
  widths: CABINET_WIDTHS,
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
  cabinet('base', 'Base cabinet', 24),
  cabinet('drawer-base', 'Drawer base', 18),
  cabinet('sink-base', 'Sink base', 36),
  cabinet('corner-base', 'Corner base', 36),
  cabinet('upper', 'Upper cabinet', 30, {
    defaultSize: { width: inches(30), depth: inches(12), height: inches(36) },
    elevation: UPPER_CABINET_ELEVATION,
    heights: UPPER_CABINET_HEIGHTS,
    run: { band: 'wall', countertop: false },
  }),
  cabinet('tall', 'Tall pantry', 24, {
    defaultSize: { width: inches(24), depth: inches(24), height: inches(90) },
    heights: TALL_CABINET_HEIGHTS,
    run: { band: 'floor', countertop: false },
  }),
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
