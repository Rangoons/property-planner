// The catalog (SPEC.md §6): everything that can be placed as an item.
// Static typed data, not user data: furniture, kitchen cabinets, sinks,
// appliances and stairs.

/** The Decorate and Build tab groupings that items are picked from. */
export type CatalogCategory = 'furniture' | 'kitchen' | 'appliance' | 'stairs' | 'yard';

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
  /**
   * Whether the item is built into a cabinet that takes the kitchen's
   * cabinet look, such as a cooktop on a base cabinet. Cabinets themselves
   * (`cabinet.*`) always are.
   */
  cabinetBody?: boolean;
  /**
   * Set for outdoor items (category `yard`). A `tree` is round: its width is
   * its canopy and its height can be typed. A `bed` is a rectangle whose
   * width and length can be typed.
   */
  yardKind?: 'tree' | 'bed';
  /** Set for sinks: they drop into a sink base rather than standing on their own (see sinks.ts). */
  sink?: SinkShape;
}

/** A sink's basins and the hole it needs in the countertop, in feet. */
export interface SinkShape {
  basins: 1 | 2;
  /** The cutout, across the cabinet's front and front to back. */
  width: number;
  depth: number;
  /** How deep the basins go below the countertop. */
  basinDepth: number;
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

// Appliances (SPEC.md §4.6): they sit in runs like cabinets, at fixed standard sizes.

const FINISHES: readonly OptionChoice[] = [
  { id: 'finish.stainless', name: 'Stainless', color: '#c4c6c7' },
  { id: 'finish.black', name: 'Black', color: '#262626' },
  { id: 'finish.white', name: 'White', color: '#f1f0ec' },
];

/** The id of an appliance's finish option. */
export const APPLIANCE_FINISH = 'finish';
const finish: CatalogOption = { id: APPLIANCE_FINISH, name: 'Finish', choices: FINISHES, default: 'finish.stainless' };

/** Range hoods and over-the-range microwaves hang with their bottom 30" above the cooking surface. */
export const OVER_RANGE_ELEVATION = inches(66);

const appliance = (
  id: string,
  name: string,
  [width, depth, height]: [number, number, number],
  run: RunRole,
  more: Partial<CatalogEntry> = {},
): CatalogEntry => ({
  id: `appliance.${id}`,
  name,
  category: 'appliance',
  footprint: 'rectangle',
  defaultSize: { width: inches(width), depth: inches(depth), height: inches(height) },
  snapsToWalls: true,
  backToWall: true,
  options: [finish],
  run,
  ...more,
});

const STOPS_COUNTERTOP: RunRole = { band: 'floor', countertop: false };
const UNDER_COUNTERTOP: RunRole = { band: 'floor', countertop: true };
const HANGS: RunRole = { band: 'wall', countertop: false };

const sink = (id: string, name: string, basins: 1 | 2, width: number, depth: number): CatalogEntry => ({
  id: `sink.${id}`,
  name,
  category: 'kitchen',
  footprint: 'rectangle',
  defaultSize: { width: inches(width), depth: inches(depth), height: inches(9) },
  snapsToWalls: false,
  options: [],
  sink: { basins, width: inches(width), depth: inches(depth), basinDepth: inches(9) },
});

/** An outdoor tree or shrub at its mature size: canopy width (round, so also its depth) and height. */
const tree = (id: string, name: string, canopy: number, height: number): CatalogEntry => ({
  id: `tree.${id}`,
  name,
  category: 'yard',
  yardKind: 'tree',
  footprint: 'round',
  defaultSize: { width: canopy, depth: canopy, height },
  snapsToWalls: false,
  options: [],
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
  sink('single', 'Single sink', 1, 30, 18),
  sink('double', 'Double sink', 2, 33, 19),
  appliance('refrigerator', 'Refrigerator', [36, 30, 70], STOPS_COUNTERTOP),
  appliance('range', 'Range', [30, 25, 36], STOPS_COUNTERTOP),
  appliance('cooktop', 'Cooktop', [30, 24, 34.5], UNDER_COUNTERTOP, { cabinetBody: true }),
  appliance('wall-oven', 'Wall oven', [30, 24, 84], STOPS_COUNTERTOP, { cabinetBody: true, heights: TALL_CABINET_HEIGHTS }),
  appliance('dishwasher', 'Dishwasher', [24, 24, 34.5], UNDER_COUNTERTOP),
  appliance('microwave', 'Microwave', [30, 15, 17], HANGS, { elevation: OVER_RANGE_ELEVATION }),
  appliance('range-hood', 'Range hood', [30, 20, 36], HANGS, { elevation: OVER_RANGE_ELEVATION }),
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
  tree('deciduous', 'Deciduous tree', 30, 40),
  tree('evergreen', 'Evergreen tree', 15, 40),
  tree('fruit', 'Fruit tree', 15, 15),
  tree('ornamental', 'Ornamental tree', 12, 15),
  tree('shrub', 'Shrub', 4, 4),
  {
    id: 'bed.raised',
    name: 'Raised bed',
    category: 'yard',
    yardKind: 'bed',
    footprint: 'rectangle',
    defaultSize: { width: 4, depth: 8, height: 1.5 },
    snapsToWalls: false,
    options: [],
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

// Doors, windows and doorless openings: they sit in walls rather than on
// the floor, so they have their own entries.

export type OpeningKind = 'door' | 'window' | 'opening';

/** An opening's size in feet: width along the wall, height, and how far its bottom sits off the floor. */
export interface OpeningSize {
  width: number;
  height: number;
  sillHeight: number;
}

/** How a door or window is drawn. */
export type OpeningLook =
  /** One swinging panel. */
  | 'panel'
  /** Two swinging panels that meet in the middle. */
  | 'double-panel'
  /** A panel that slides along the wall: glass, into the wall, or on a track outside it. */
  | 'sliding-glass'
  | 'pocket'
  | 'barn'
  /** A window: glass in a frame, split into `panes` side by side. */
  | 'window'
  /** Nothing in the hole. */
  | 'none';

export interface OpeningEntry {
  /** e.g. `door.french`; stored on openings as `style`. */
  id: string;
  name: string;
  kind: OpeningKind;
  defaultSize: OpeningSize;
  look: OpeningLook;
  /** Whether the panels are glass. */
  glass: boolean;
  /** Window panes side by side. */
  panes: number;
  /** Whether it swings, so its swing direction can be flipped. */
  swings: boolean;
}

const DOOR_HEIGHT = 6 + 8 / 12;

const door = (id: string, name: string, width: number, look: OpeningLook, glass = false, height = DOOR_HEIGHT): OpeningEntry => ({
  id: `door.${id}`,
  name,
  kind: 'door',
  defaultSize: { width, height, sillHeight: 0 },
  look,
  glass,
  panes: 1,
  swings: look === 'panel' || look === 'double-panel',
});

const windowEntry = (id: string, name: string, [width, height, sillHeight]: [number, number, number], panes: number): OpeningEntry => ({
  id: `window.${id}`,
  name,
  kind: 'window',
  defaultSize: { width, height, sillHeight },
  look: 'window',
  glass: true,
  panes,
  swings: false,
});

export const OPENING_CATALOG: readonly OpeningEntry[] = [
  door('interior', 'Interior door', 2.5, 'panel'),
  door('exterior', 'Exterior door', 3, 'panel'),
  door('sliding-glass', 'Sliding glass door', 6, 'sliding-glass', true),
  door('french', 'French door', 5, 'double-panel', true),
  door('pocket', 'Pocket door', 2.5, 'pocket'),
  door('barn', 'Barn door', 3, 'barn', false, 7),
  windowEntry('single', 'Single window', [3, 4, 3], 1),
  windowEntry('double', 'Double window', [5, 4, 3], 2),
  windowEntry('picture', 'Picture window', [6, 5, 2], 1),
  {
    id: 'opening.doorway',
    name: 'Opening',
    kind: 'opening',
    defaultSize: { width: 4, height: 7, sillHeight: 0 },
    look: 'none',
    glass: false,
    panes: 1,
    swings: false,
  },
];

export function openingEntry(id: string): OpeningEntry | undefined {
  return OPENING_CATALOG.find((e) => e.id === id);
}

export function openingCatalog(kind: OpeningKind): OpeningEntry[] {
  return OPENING_CATALOG.filter((e) => e.kind === kind);
}
