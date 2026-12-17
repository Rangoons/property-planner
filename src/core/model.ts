// The project's data model (SPEC.md §6). All lengths are in feet.

export type Id = string;
export type Vec2 = { x: number; y: number };
export type SwatchId = string;

export const SCHEMA_VERSION = 6;

export interface Project {
  schemaVersion: number;
  id: Id;
  name: string;
  site: Site;
  plans: Plan[];
  activePlanId: Id;
  lastExportedAt?: string;
}

export interface Site {
  /** The satellite image, held in the image store. */
  imageId: Id | null;
  /** The image's size in pixels. */
  imageSize: { width: number; height: number } | null;
  feetPerPixel: number;
  /** Clockwise as seen from above (plan x is east and y is north, up the screen in top view). */
  rotationDeg: number;
  /** Where the image's center sits, in plan coordinates. */
  offset: Vec2;
}

export interface Plan {
  id: Id;
  name: string;
  /** Ordered bottom to top. */
  levels: Level[];
  /** The level at ground height; levels below it are underground. */
  groundLevelId: Id;
  /** Everything outside the buildings. It belongs to the plan, not to a level (ADR-0001). */
  yard: Yard;
}

/**
 * The plan's yard. Everything in it stores only 2D plan positions, never a
 * height: heights come from the terrain (ADR-0001).
 */
export interface Yard {
  /** In drawing order: the first is at the back and the last is on top. */
  surfaces: Surface[];
  /** Fences, in the order they were drawn. */
  fences: Fence[];
  /**
   * Outdoor items from the catalog's yard category: trees and raised beds.
   * They are ordinary items, but belong to the yard rather than to a level.
   * Their `position` is where they stand on the ground; `elevation` is unused.
   */
  items: Item[];
  /** The shape of the ground. */
  terrain: Terrain;
}

/**
 * The shape of the ground (ADR-0001): a height field, a coarse grid of
 * heights over the satellite image's extent. Node (i, j) sits at plan point
 * (i * cellSize, j * cellSize) and the height between nodes is blended from
 * the four around it. Only nodes off height 0 are stored, keyed `"i,j"`, so
 * flat ground is `{}` and a sculpted plan stays small. Height 0 is the
 * ground level's floor, and anything past the image's edge is 0.
 */
export interface Terrain {
  /** Feet between nodes. */
  cellSize: number;
  /** Feet above (or below, when negative) the ground level's floor, by node. */
  heights: Record<string, number>;
}

/** The two fence styles. */
export type FenceStyle = 'board' | 'stone';

/**
 * A fence: a chain of points with one style and one height, optionally
 * closed into a loop (the last point joins the first, which is not repeated).
 * It stores only 2D points; its height above the ground comes from the
 * terrain. A change of style partway along is two fences sharing an end
 * point (the same coordinates).
 *
 * Gates and gaps (#32) are `openings` placed along the fence at an `offset`
 * (feet along the chain from its first point, closing segment included) with
 * a width, the counterpart of `Opening` on a wall.
 */
export interface Fence {
  id: Id;
  style: FenceStyle;
  /** Feet. Defaults to the style's height. */
  height: number;
  /** At least two, in drawing order. */
  points: Vec2[];
  closed: boolean;
  /**
   * Gates and gaps, in the order they were placed. Absent when there are
   * none, so fences saved before gates existed need no migration.
   */
  openings?: FenceOpening[];
}

/** The kinds of opening a fence takes: a single or double gate in a board fence, a gap in a stone wall. */
export type FenceOpeningStyle = 'gate.single' | 'gate.double' | 'gap.stone';

/**
 * A gate or gap in a fence. It lies wholly within one run of the fence (it
 * can't run past a fence point), centered `offset` feet along the fence from
 * its first point and `width` feet wide.
 */
export interface FenceOpening {
  id: Id;
  style: FenceOpeningStyle;
  offset: number;
  width: number;
}

/** A piece of ground covered with one material. */
export interface Surface {
  id: Id;
  /** A swatch of the `surface` set, e.g. `surface.gravel`. */
  material: SwatchId;
  /** Optional; the label shows the material when there is none. */
  name?: string;
  geometry: SurfaceGeometry;
}

/**
 * How a surface is drawn. A `shape` is a polygon of outline points,
 * counterclockwise; a rectangle is a four point shape. A `path` is a
 * centerline (two or more points) with a width in feet; its corners round
 * off by themselves, so no curve is stored. Every kind reports the outline
 * it covers (see `surfaceOutline`).
 */
export type SurfaceGeometry = { kind: 'shape'; outline: Vec2[] } | { kind: 'path'; centerline: Vec2[]; width: number };

export interface Level {
  id: Id;
  name: string;
  /** Default 9. */
  ceilingHeight: number;
  /** Default 1. */
  floorThickness: number;
  corners: Corner[];
  walls: Wall[];
  rooms: Room[];
  openings: Opening[];
  items: Item[];
  /**
   * The level's decks (ADR-0001): part of the house, drawn at this level's
   * floor height and held up by posts down to the terrain. Touching
   * rectangles are always kept together in one deck (see decks.ts).
   */
  decks: Deck[];
  roof?: RoofSettings;
  /**
   * The level's kitchen-wide cabinet look (see cabinetLooks.ts): door
   * style, color and hardware for every cabinet without its own setting.
   * Unset choices use the defaults.
   */
  kitchen?: KitchenLook;
}

/**
 * A deck: one or more rectangles that touch, which together make one outline.
 * Decks are stored already joined: adding, moving or resizing a rectangle
 * runs the joining again (`joinDecks`), so rectangles that touch are never
 * in different decks. The deck keeps its id (and later, its decking and
 * railing choices) when rectangles are added to it or taken away.
 */
export interface Deck {
  id: Id;
  /** In the order they were drawn. */
  rects: DeckRect[];
  /** A decking swatch (`decking.*`); cedar when missing. */
  decking?: SwatchId;
  /** The railing's own decking swatch; missing when the railing matches the deck. */
  railing?: SwatchId;
  /**
   * The ids (`DeckEdge.id`, e.g. `0,0>16,0`) of outline edges whose railing
   * is switched off. An id that no longer names an edge does nothing.
   */
  railingOff?: string[];
  /** Steps down to the ground from the deck's edges, if it has any. */
  steps?: DeckSteps[];
}

/**
 * Steps from a deck down to the ground, on one of the deck's edges. Only
 * where they stand is stored: how many steps there are comes from the
 * deck's height over the ground where they land (see deckSteps.ts).
 */
export interface DeckSteps {
  id: Id;
  /** The middle of the steps' top, on the deck's edge. */
  at: Vec2;
  /** Feet, along the edge. */
  width: number;
}

/** One rectangle of a deck, on the plan, square to the grid: `x0 < x1` and `y0 < y1`. */
export interface DeckRect {
  id: Id;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Kitchen-wide cabinet choices; each is the catalog id of a door style, cabinet color swatch, hardware style or finish. */
export interface KitchenLook {
  /** Never `glass`: that is only for uppers. */
  doorStyle?: string;
  /** Set when uppers take a different style from the rest: glass fronts. */
  upperDoorStyle?: string;
  color?: SwatchId;
  hardware?: string;
  hardwareFinish?: string;
}

export interface Corner {
  id: Id;
  position: Vec2;
}

export interface Wall {
  id: Id;
  /** Corner id. */
  start: Id;
  /** Corner id. */
  end: Id;
  /** Default 0.5. */
  thickness: number;
  /** Overrides the level's ceilingHeight. */
  height?: number;
  /** Each face is relative to the start→end direction. */
  left: WallFinish;
  right: WallFinish;
}

/**
 * A side of a wall, relative to its start→end direction. With plan x east
 * and y north, `left` is the side a walker going start→end has on the left.
 */
export type WallSide = 'left' | 'right';

/** One face of one wall. */
export interface WallFace {
  wallId: Id;
  side: WallSide;
}

export interface WallFinish {
  paint?: SwatchId;
  siding?: SwatchId;
  backsplash?: SwatchId;
}

export interface Room {
  id: Id;
  name: string;
  wallIds: Id[];
  floor: SwatchId;
}

export interface Opening {
  id: Id;
  wallId: Id;
  kind: 'door' | 'window' | 'opening';
  style: string;
  /** From the wall's start to the opening's center. */
  offset: number;
  width: number;
  height: number;
  /** 0 for doors. */
  sillHeight: number;
  /** Which way a door swings. */
  flip?: boolean;
}

export interface Item {
  id: Id;
  catalogId: string;
  position: Vec2;
  rotationDeg: number;
  elevation?: number;
  size?: Partial<{ width: number; depth: number; height: number }>;
  options: Record<string, string>;
}

/** Reserved for roofs; shape to be designed later. */
export interface RoofSettings {}
