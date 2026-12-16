// The project's data model (SPEC.md §6). All lengths are in feet.

export type Id = string;
export type Vec2 = { x: number; y: number };
export type SwatchId = string;

export const SCHEMA_VERSION = 1;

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
}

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
  roof?: RoofSettings;
  /**
   * The level's kitchen-wide cabinet look (see cabinetLooks.ts): door
   * style, color and hardware for every cabinet without its own setting.
   * Unset choices use the defaults.
   */
  kitchen?: KitchenLook;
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
