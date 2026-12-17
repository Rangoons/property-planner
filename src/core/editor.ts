import { nanoid } from 'nanoid';
import type { Deck, DeckSteps, Fence, FenceOpeningStyle, FenceStyle, Id, Item, Level, Plan, Project, Surface, SurfaceGeometry, SwatchId, Terrain, Vec2, WallFace, WallSide, Yard } from './model';
import { DEFAULT_SURFACE, swatchSetOf } from './swatches';
import {
  addDeckRect,
  deckOfRect,
  deckPreview,
  deckViews,
  fitsDeckSide,
  moveDeck,
  removeDeck,
  removeDeckRect,
  resizeDeckRect,
  newDeckRect,
  deckEdgesOf,
  setDecking,
  setEdgeRailing,
  setRailing,
  type DeckMove,
  type DeckToolPreview,
  type DeckView,
} from './decks';
import {
  alongEdge,
  crowds,
  DEFAULT_STEPS_WIDTH,
  edgeOfSteps,
  fitOffset,
  fitsStepsWidth,
  keepOnEdge,
  nearestEdge,
  stepsAtOffset,
  stepsOffset,
} from './deckSteps';
import { DEFAULT_WALL_THICKNESS, newProject, type IdGenerator } from './project';
import {
  chooseImage,
  currentStep,
  feetPerPixel,
  finishSetup,
  normalizeDegrees,
  parsePlainFeet,
  placeScalePoint,
  startSetup,
  stepIsDone,
  type SetupState,
  type SetupStep,
} from './setup';
import { formatArea, formatLength, parseLength, snapToGrid } from './units';
import { cutawayWalls, outsideWallFaces, roomFloors, roomLabels, roomSize, roomWallFaces, syncRooms, type OutsideFace, type RoomFloor, type RoomLabel } from './rooms';
import { catalogEntry, defaultOptions, openingEntry } from './catalog';
import {
  addLevel,
  canDeleteLevel,
  deleteLevel,
  levelAfterDelete,
  levelStack,
  renameLevel,
  setCeilingHeight,
  type LevelView,
} from './levels';
import {
  addOpening,
  editOpening,
  moveOpening,
  newOpening,
  openingView,
  openingViews,
  refitOpenings,
  removeOpening,
  resizeOpening,
  restyleOpening,
  snapOpening,
  type OpeningSpot,
  type OpeningView,
} from './openings';
import {
  footprintOf,
  itemSize,
  itemView,
  itemViews,
  levelItemView,
  normalizeRotation,
  resizeItem,
  snapItem,
  type ItemPlacement,
  type ItemView,
} from './items';
import { cabinetLook, isCabinet, kitchenLook, matchingKitchen, withKitchenLook, withOwnLook, type CabinetLook, type CabinetLookView } from './cabinetLooks';
import { backsplashes, backsplashFaces, type Backsplash } from './backsplash';
import { footprintHas, isSink, isSinkBase, withSink } from './sinks';
import { cabinetRuns, countertops, runOf, RUN_OPTIONS, type CabinetRun, type Countertop } from './runs';
import {
  floorHoles,
  hasLevelAbove,
  isStairs,
  MAX_STAIR_WIDTH,
  MIN_STAIR_WIDTH,
  stairDirection,
  stairRise,
  stairRotation,
  STAIRS_ID,
  type FloorHole,
  type StairDirection,
} from './stairs';
import {
  areaSummary,
  canDeletePlan,
  deletePlan,
  duplicatePlan,
  nextPlanId,
  switchPlan,
  type AreaSummary,
} from './plans';
import {
  addRectangleWalls,
  addWall,
  MIN_WALL_LENGTH,
  moveWalls,
  finishWallFaces,
  removeWalls,
  roomSide,
  setWallLength,
  snapLength,
  snapWallPoint,
  wallLength,
  wallNormal,
  wallSolids,
  type WallMove,
  type WallSolid,
} from './walls';
import {
  addFence,
  addFenceOpening,
  DEFAULT_FENCE_STYLE,
  fenceOfOpening,
  fenceOpeningEntry,
  fenceOpeningView,
  moveFenceOpening,
  newFenceOpening,
  removeFenceOpening,
  resizeFenceOpening,
  snapFenceOpening,
  type FenceOpeningSpot,
  type FenceOpeningView,
  fencePreview,
  fenceLength,
  fenceSegments,
  fenceViews,
  FENCE_STYLES,
  MAX_FENCE_HEIGHT,
  MIN_FENCE_HEIGHT,
  moveFencePoint,
  removeFence,
  setFenceHeight,
  setFenceSegmentLength,
  setFenceStyle,
  type FenceDraft,
  type FencePointMove,
  type FenceToolPreview,
  type FenceView,
} from './fences';
import { drapePolygon, groundProfile, type DrapedMesh, type GroundSample } from './draping';
import {
  addSurface,
  DEFAULT_PATH_WIDTH,
  MAX_PATH_WIDTH,
  MIN_PATH_WIDTH,
  hasSurface,
  isPath,
  moveSurface,
  outdoorAnchors,
  rectangleOutline,
  removeSurface,
  renameSurface,
  sendSurfaceToBack,
  setPathWidth,
  setSurfaceMaterial,
  pathGeometry,
  pathPreview,
  shapeGeometry,
  shapePreview,
  validGeometry,
  snapOutdoor,
  snapOutdoorPoint,
  surfacePreview,
  surfaceViews,
  type ShapeDraft,
  type SurfaceKind,
  type SurfaceMove,
  type SurfaceToolPreview,
  type SurfaceView,
} from './yard';
import {
  BRUSH_KINDS,
  brushTerrain,
  clampBrushSize,
  DEFAULT_BRUSH_SIZE,
  extendStroke,
  startStroke,
  terrainExtent,
  terrainHeight,
  type BrushKind,
  type BrushStroke,
} from './terrain';
import { houseFootprint, terrainMesh, type TerrainMesh } from './terrainMesh';
import {
  addYardItem,
  fitsYardItem,
  isYardItem,
  MAX_TREE_HEIGHT,
  MAX_YARD_ITEM_SPAN,
  moveYardItem,
  newYardItem,
  removeYardItem,
  resizeYardItemIn,
  rotateYardItem,
  yardItemViews,
  type YardItemMove,
  type YardItemSize,
} from './yardItems';

export { MIN_WALL_LENGTH };
export { BRUSH_KINDS, MAX_BRUSH_SIZE, MIN_BRUSH_SIZE, BRUSH_NAMES, type BrushKind } from './terrain';
export type { TerrainMesh } from './terrainMesh';

/**
 * What a click in the 3D view landed on, found by the shell's raycast.
 * A wall face is relative to the wall's start→end direction.
 */
export type HitTarget =
  | { kind: 'wall'; wallId: Id; face: WallSide }
  | { kind: 'room'; roomId: Id }
  | { kind: 'item'; itemId: Id }
  | { kind: 'opening'; openingId: Id }
  /** One rectangle of a deck on the current level. */
  | { kind: 'deck'; deckId: Id; rectId: Id }
  /** The steps down from a deck on the current level. */
  | { kind: 'deckSteps'; deckId: Id; stepsId: Id }
  /** One outline edge of a deck on the current level (its railing, whether or not it has one), by `DeckEdge.id`. */
  | { kind: 'deckEdge'; deckId: Id; edgeId: string }
  /** A surface in the yard. Only the Yard tab can select it. */
  | { kind: 'surface'; surfaceId: Id }
  /** A run of a fence (`segment` counts from its first point). Only the Yard tab can select it. */
  | { kind: 'fence'; fenceId: Id; segment: number }
  /** A post at a fence point (`index` counts from its first point): clicking selects the run that starts there, pressing on it drags the point. */
  | { kind: 'fencePoint'; fenceId: Id; index: number }
  /** A gate or gap in a fence. Only the Yard tab can select it; pressing on it drags it along the fence. */
  | { kind: 'fenceOpening'; fenceId: Id; openingId: Id }
  /** A tree or raised bed in the yard. Only the Yard tab can select it. */
  | { kind: 'yardItem'; itemId: Id }
  | { kind: 'ground' };

/** A pointer action from the shell, already turned into plan coordinates (feet). */
export type ToolEvent =
  /**
   * `target` is what the press landed on; with the Select tool, a press on
   * an item or opening, or on the selected wall, starts dragging it.
   */
  | { type: 'pointerDown'; point: Vec2; target?: HitTarget; shift?: boolean }
  /** `shift` is whether Shift was held: drawing in the yard then locks to 45° steps. */
  | { type: 'pointerMove'; point: Vec2; shift?: boolean }
  | { type: 'pointerUp'; point: Vec2; shift?: boolean }
  /**
   * A click (press and release without a drag) on something in the 3D view.
   * `modifier` is whether the accent-wall key was held.
   */
  | { type: 'click'; target: HitTarget; modifier?: boolean };

/**
 * What is selected: a wall, room, item or opening on the current level, or
 * a surface of the active plan's yard (selectable only in the Yard tab).
 */
export type Selection =
  | { kind: 'wall'; id: Id }
  | { kind: 'room'; id: Id }
  | { kind: 'item'; id: Id }
  | { kind: 'opening'; id: Id }
  /** A rectangle of a deck: `id` is the deck, `rectId` the rectangle that was picked. */
  | { kind: 'deck'; id: Id; rectId: Id }
  /** The steps down from a deck: `id` is the steps'. */
  | { kind: 'deckSteps'; id: Id }
  /** One outline edge of a deck: `id` is the deck, `edgeId` the `DeckEdge.id`. */
  | { kind: 'deckEdge'; id: Id; edgeId: string }
  | { kind: 'surface'; id: Id }
  /** One run of a fence, counting from its first point. */
  | { kind: 'fence'; id: Id; segment: number }
  /** A gate or gap, by its own id; `fenceId` is the fence it is in. */
  | { kind: 'fenceOpening'; id: Id; fenceId: Id }
  | { kind: 'yardItem'; id: Id };

/** What the side panel shows for the selection. */
export type SelectionView =
  /** `size` is the wall's length, e.g. `12' 6"`. */
  | { kind: 'wall'; id: Id; size: string }
  /**
   * `size` is a rectangular room's inside width (along x) and length
   * (along y), e.g. `12' 6"`; null for a room of any other shape.
   */
  | { kind: 'room'; id: Id; name: string; area: string; size: { width: string; length: string } | null }
  /**
   * `size` is the item's width × depth, e.g. `7' × 3'`. `width` is set for
   * items whose width can be typed, such as cabinets. `heights` lists the
   * heights the item can take, in feet, or is null when its height is fixed.
   */
  | {
      kind: 'item';
      id: Id;
      name: string;
      size: string;
      width: string | null;
      height: number;
      heights: readonly number[] | null;
      stairs?: StairsView;
    }
  /**
   * A door, window or doorless opening. Sizes are formatted, e.g. `2' 6"`;
   * `sillHeight` is null for doors and openings, which stand on the floor.
   * `canFlip` is whether it is a door that swings.
   */
  | {
      kind: 'opening';
      id: Id;
      name: string;
      style: string;
      openingKind: OpeningView['kind'];
      width: string;
      height: string;
      sillHeight: string | null;
      canFlip: boolean;
      flip: boolean;
    }
  /**
   * A rectangle of a deck. `width` and `length` are the rectangle's sides
   * (along x and y), e.g. `16'`; `area` is the whole deck's, e.g. `320 sq ft`;
   * `rects` is how many rectangles the deck is drawn from. `decking` and
   * `railing` are swatch ids; `railingMatchesDeck` is false when the
   * railing was given its own.
   */
  | {
      kind: 'deck';
      id: Id;
      rectId: Id;
      width: string;
      length: string;
      size: string;
      area: string;
      label: string;
      rects: number;
      decking: SwatchId;
      railing: SwatchId;
      railingMatchesDeck: boolean;
    }
  /**
   * One outline edge of a deck. `railing` is whether it has a railing now;
   * `againstWall` edges have none and can't be given one.
   */
  | { kind: 'deckEdge'; id: Id; edgeId: string; length: string; railing: boolean; againstWall: boolean }
  /**
   * Steps down from a deck. `width` is how wide they are, e.g. `4'`; `steps`
   * is how many there are, from the deck height over the ground where they
   * land, with that `rise` and the `run` they take up on the ground.
   */
  | { kind: 'deckSteps'; id: Id; deckId: Id; width: string; steps: number; rise: string; run: string }
  /**
   * A yard surface. `name` is the name the user gave it, '' when it has none;
   * `label` is what the 3D view shows, e.g. "Gravel · 2,140 sq ft".
   */
  | {
      kind: 'surface';
      id: Id;
      name: string;
      material: SwatchId;
      materialName: string;
      /** e.g. `2,140 sq ft` */
      area: string;
      label: string;
      /** The width of a path, e.g. `10'`; null for a shape. */
      pathWidth: string | null;
    }
  /**
   * A fence and one of its runs. `length` is the whole fence and
   * `segment.length` the selected run, e.g. `12' 6"`; `height` is e.g. `4'`.
   */
  | {
      kind: 'fence';
      id: Id;
      style: FenceStyle;
      styleName: string;
      height: string;
      closed: boolean;
      length: string;
      segment: { index: number; count: number; length: string };
    }
  /**
   * A gate or gap in a fence. `width` is formatted, e.g. `3'`; `height` is
   * the fence's.
   */
  | {
      kind: 'fenceOpening';
      id: Id;
      fenceId: Id;
      style: FenceOpeningStyle;
      name: string;
      openingKind: 'gate' | 'gap';
      width: string;
      height: string;
    }
  /**
   * A tree or raised bed. A `tree`'s `width` is its canopy and `height` its
   * height; a `bed` has a `width` and a `length`, and a fixed height.
   * Sizes are formatted, e.g. `30'`; `length` is null for a tree.
   */
  | {
      kind: 'yardItem';
      id: Id;
      name: string;
      shape: 'tree' | 'bed';
      /** Width × depth, e.g. `30' × 30'`. */
      size: string;
      width: string;
      length: string | null;
      height: string;
    };


/** What the side panel shows for selected stairs. */
export interface StairsView {
  /** e.g. `3'` */
  width: string;
  direction: StairDirection;
  /** Floor to floor, e.g. `10'`. */
  rise: string;
  /** Length on the floor, e.g. `12' 6"`. */
  run: string;
  /** How many risers. */
  steps: number;
}

/** Shown when stairs are picked on a level with nothing above it. */
export const STAIRS_NEED_LEVEL_ABOVE =
  'Stairs lead up to the level above, and there isn’t one yet. Open the level menu and choose “Add level above”, then come back down to this level to place the stairs.';

/**
 * A size field in the side panel: a selected wall's length, a selected
 * rectangular room's inside width (along x) or length (along y), a
 * selected opening's width, height or sill height, selected stairs' width,
 * a selected item's width (cabinets), a selected path's width, or the
 * current level's ceiling height.
 */
export type SizeField =
  | 'wallLength'
  | 'roomWidth'
  | 'roomLength'
  | 'openingWidth'
  | 'openingHeight'
  | 'openingSill'
  | 'stairWidth'
  | 'itemWidth'
  /** The selected fence's selected run: typing moves the run's end point. */
  | 'fenceLength'
  | 'fenceHeight'
  /** The selected gate or gap's width. */
  | 'fenceOpeningWidth'
  /** A selected path's width. */
  | 'pathWidth'
  /** A selected tree's canopy width and height. */
  | 'canopyWidth'
  | 'canopyHeight'
  /** A selected raised bed's width and length. */
  | 'bedWidth'
  | 'bedLength'
  /** A selected deck rectangle's sides: along x, and along y. */
  | 'deckWidth'
  | 'deckLength'
  /** A selected deck's steps' width. */
  | 'deckStepsWidth'
  | 'ceilingHeight';

/** How a yard item size field changes the item: which size it sets, and the kind of item that has it. */
const YARD_SIZE_FIELDS = {
  canopyWidth: { size: 'width', kind: 'tree', max: MAX_YARD_ITEM_SPAN },
  canopyHeight: { size: 'height', kind: 'tree', max: MAX_TREE_HEIGHT },
  bedWidth: { size: 'width', kind: 'bed', max: MAX_YARD_ITEM_SPAN },
  bedLength: { size: 'depth', kind: 'bed', max: MAX_YARD_ITEM_SPAN },
} as const satisfies Record<string, { size: keyof YardItemSize; kind: 'tree' | 'bed'; max: number }>;

const isYardSizeField = (field: SizeField): field is keyof typeof YARD_SIZE_FIELDS => field in YARD_SIZE_FIELDS;

const SIZE_FIELD_KIND: Record<
  Exclude<
    SizeField,
    'ceilingHeight' | 'stairWidth' | 'itemWidth' | 'deckWidth' | 'deckLength' | 'deckStepsWidth' | 'pathWidth' | 'fenceLength' | 'fenceHeight' | 'fenceOpeningWidth' | keyof typeof YARD_SIZE_FIELDS
  >,
  Selection['kind']
> = {
  wallLength: 'wall',
  roomWidth: 'room',
  roomLength: 'room',
  openingWidth: 'opening',
  openingHeight: 'opening',
  openingSill: 'opening',
};

/** A size being typed in the side panel. */
export interface SizeEdit {
  field: SizeField;
  text: string;
  /** A gentle message when the text isn't a size or the size doesn't fit; null when it previews. */
  error: string | null;
}

/** Shown when typed text isn't a size. */
export const NOT_A_SIZE = `Try a size like 12' 6" or 150"`;
/** Shown when a typed size would squash a wall. */
export const SIZE_DOES_NOT_FIT = `That size doesn't fit here`;

/**
 * The tools in the bottom panel. `select` is the default. `paint`, `floor`
 * and `siding` apply the picked swatch to what is clicked.
 */
export type ToolName = 'select' | 'room' | 'wall' | 'deck' | 'steps' | 'paint' | 'floor' | 'siding' | 'backsplash' | 'surface' | 'fence' | 'terrain';

/**
 * The tools that use a swatch, named after the swatch set they use. All
 * but `surface` apply it to what is clicked; the Surface tool draws with it.
 */
const SWATCH_TOOLS = {
  paint: 'paint',
  floor: 'floor',
  /** Decking is picked under Floors and applied by the Floors tool, to decks only. */
  decking: 'floor',
  siding: 'siding',
  backsplash: 'backsplash',
  surface: 'surface',
} as const satisfies Record<string, ToolName>;

/**
 * The bottom panel's tabs. Each mode has its own tools and catalog: Build
 * draws the house (rooms, walls, stairs, doors, windows and openings),
 * Decorate finishes and furnishes it, and Yard works on everything outside:
 * the plan's yard (ADR-0001). Yard things are selectable only in Yard.
 */
export type Mode = 'build' | 'decorate' | 'yard';

/** The modes, in the order the tabs show them. */
export const MODES: readonly Mode[] = ['build', 'decorate', 'yard'];

/** The tools that belong to a mode; `select` belongs to every mode. */
const MODE_TOOLS: Record<Mode, readonly ToolName[]> = {
  build: ['select', 'room', 'wall', 'deck', 'steps'],
  decorate: ['select', 'paint', 'floor', 'siding', 'backsplash'],
  yard: ['select', 'surface', 'fence', 'terrain'],
};

/** The mode a tool is chosen in, or null for `select`, which every mode has. */
export function modeOfTool(tool: ToolName): Mode | null {
  if (tool === 'select') return null;
  return MODES.find((m) => MODE_TOOLS[m].includes(tool)) ?? null;
}

/** The mode a swatch is picked in, or null for an unknown swatch. Surface materials belong to Yard; every other swatch to Decorate. */
export function modeOfSwatch(swatchId: SwatchId): Mode | null {
  const set = swatchSetOf(swatchId);
  if (!set) return null;
  return set.id === 'surface' ? 'yard' : 'decorate';
}

/**
 * The mode a catalog item, door, window or opening is picked in, or null
 * when the id is unknown. Stairs and everything that goes in a wall belong
 * to Build; furniture, kitchen and appliances to Decorate; trees and
 * raised beds to Yard.
 */
export function modeOfItem(catalogId: string): Mode | null {
  if (openingEntry(catalogId)) return 'build';
  if (fenceOpeningEntry(catalogId)) return 'yard';
  const entry = catalogEntry(catalogId);
  if (!entry) return null;
  return entry.category === 'stairs' ? 'build' : entry.category === 'yard' ? 'yard' : 'decorate';
}

/** The active tool: one from the bottom panel, or `place` while an item or opening picked from the catalog is being placed. */
export type ActiveTool = ToolName | 'place';

/** The rectangle being dragged out with the Room tool. */
export interface RoomToolPreview {
  /** Opposite corners, on wall centerlines. */
  from: Vec2;
  to: Vec2;
  /** Inside measurements, from wall face to wall face. */
  width: number;
  length: number;
  /** e.g. `12' 6" × 10'` */
  label: string;
}

/** The wall being dragged out with the Wall tool. */
export interface WallToolPreview {
  /** The wall's ends, on its centerline, after snapping. */
  from: Vec2;
  to: Vec2;
  /** Centerline length, corner to corner. */
  length: number;
  /** e.g. `12' 6"` */
  label: string;
}

/** The rectangle being dragged out with the Surface tool. */
export type { SurfaceToolPreview, SurfaceView };
export type { DrapedMesh, GroundSample };
export type { DeckToolPreview, DeckView };

/** Every change to the project goes through a command. */
export type Command =
  | { type: 'renamePlan'; planId: Id; name: string }
  | { type: 'renameRoom'; roomId: Id; name: string }
  | { type: 'deleteWall'; wallId: Id }
  /** Removes the room's walls that no other room uses. */
  | { type: 'deleteRoom'; roomId: Id }
  /** Deletes the selected wall or room (the Delete key or the side panel's button). */
  | { type: 'deleteSelection' }
  /** Adds a complete copy of a plan, such as "Today copy", and switches to it. */
  | { type: 'duplicatePlan'; planId: Id }
  /** Deletes a plan (the shell confirms first). The last remaining plan stays. */
  | { type: 'deletePlan'; planId: Id }
  /** Shows another plan. Not recorded for undo; the camera stays put. */
  | { type: 'switchPlan'; planId: Id }
  /** Shows the next plan in the list, wrapping around to the first. */
  | { type: 'switchToNextPlan' }
  /** Adds an empty level on top of the house or under it (a basement), and switches to it. */
  | { type: 'addLevel'; where: 'above' | 'below' }
  | { type: 'renameLevel'; levelId: Id; name: string }
  /**
   * Removes a level and everything on it (the shell confirms first). The
   * last level stays. Removing the current level moves to the one below.
   */
  | { type: 'deleteLevel'; levelId: Id }
  /** Ignored when the height is out of range (see MIN_CEILING_HEIGHT). */
  | { type: 'setCeilingHeight'; levelId: Id; height: number }
  /** Works on another level of the active plan. View state: not recorded for undo. */
  | { type: 'switchLevel'; levelId: Id }
  /** Works on the level above or below the current one (the switcher's arrows). */
  | { type: 'levelUp' }
  | { type: 'levelDown' }
  /** Four walls around a rectangle; `from` and `to` are opposite corners on the wall centerlines. */
  | { type: 'addRoom'; levelId: Id; from: Vec2; to: Vec2 }
  /** One wall between two points on the plan. */
  | { type: 'addWall'; levelId: Id; from: Vec2; to: Vec2 }
  /**
   * A deck rectangle between two opposite corners on a level. It joins every
   * deck of the level it touches; ignored when it has no width or length.
   */
  | { type: 'addDeck'; levelId: Id; from: Vec2; to: Vec2; rectId?: Id }
  /** Slides a whole deck by `by` feet. */
  | { type: 'moveDeck'; deckId: Id; by: Vec2 }
  /** Sets a deck rectangle's width (along x, growing east) and/or length (along y, growing south), in feet. Ignored outside 6" to 100 ft (see `fitsDeckSide`). */
  | { type: 'setDeckRectSize'; rectId: Id; width?: number; length?: number }
  /** Removes a whole deck, every rectangle of it. */
  | { type: 'deleteDeck'; deckId: Id }
  /** Removes one rectangle of a deck; what is left stays, as two decks if it falls apart. */
  | { type: 'deleteDeckRect'; rectId: Id }
  /**
   * Steps down from a deck's edge (`edgeId` as in `DeckView.edges`), their
   * middle `offset` feet along it, snapped to the 6" grid and kept on the
   * edge. 4' wide unless `width` is given. Ignored on an edge against a house
   * wall, where other steps already are, or that is too short for them.
   */
  | { type: 'addDeckSteps'; deckId: Id; edgeId: string; offset: number; width?: number; stepsId?: Id }
  /** Slides steps along their edge to `offset` feet from its start. Ignored where other steps are. */
  | { type: 'moveDeckSteps'; stepsId: Id; offset: number }
  /** Sets steps' width, in feet, keeping their middle where it is as far as the edge allows. */
  | { type: 'setDeckStepsWidth'; stepsId: Id; width: number }
  | { type: 'deleteDeckSteps'; stepsId: Id }
  /** Gives a deck a decking swatch (`decking.*`). Ignored for any other swatch. */
  | { type: 'setDeckDecking'; deckId: Id; decking: SwatchId }
  /** Gives a deck's railing its own decking swatch, or `null` to match the deck again. */
  | { type: 'setDeckRailing'; deckId: Id; railing: SwatchId | null }
  /** Switches the railing along one deck edge (`DeckEdge.id`) on or off. Ignored for an edge against a house wall. */
  | { type: 'setDeckEdgeRailing'; deckId: Id; edgeId: string; on: boolean }
  /**
   * Paints the room-facing side of every wall around the room `face` looks
   * into. On an outside face, paints just that face.
   */
  | { type: 'paintRoom'; face: WallFace; paint: SwatchId }
  /** Paints one wall face: an accent wall. */
  | { type: 'paintWall'; face: WallFace; paint: SwatchId }
  | { type: 'setFloor'; roomId: Id; floor: SwatchId }
  /** Sides every outside wall face of a level (SPEC.md §4.5), replacing any single-wall siding. */
  | { type: 'sideLevel'; levelId: Id; siding: SwatchId }
  /** Gives every wall face on a level that shows a backsplash this one. */
  | { type: 'backsplashLevel'; levelId: Id; backsplash: SwatchId }
  /** Gives one wall face's backsplash this one. */
  | { type: 'backsplashWall'; face: WallFace; backsplash: SwatchId }
  /** Sides one outside wall face. Does nothing to a face that borders a room. */
  | { type: 'sideWall'; face: WallFace; siding: SwatchId }
  /** A catalog item, at an exact position (the tool snaps before sending this). */
  | { type: 'placeItem'; levelId: Id; catalogId: string; position: Vec2; rotationDeg: number; itemId?: Id }
  /** Moves an item, turning it to `rotationDeg` if given. */
  | { type: 'moveItem'; itemId: Id; position: Vec2; rotationDeg?: number }
  /** Turns an item by `byDeg`, counterclockwise from above. Stairs turn only in quarter turns. */
  | { type: 'rotateItem'; itemId: Id; byDeg: number }
  /** Turns stairs to climb toward `direction`. */
  | { type: 'setStairDirection'; itemId: Id; direction: StairDirection }
  /** Ignored outside MIN_STAIR_WIDTH to MAX_STAIR_WIDTH. */
  | { type: 'setStairWidth'; itemId: Id; width: number }
  | { type: 'deleteItem'; itemId: Id }
  /** Changes an item's width (snapped to its steps) or height (one of its heights), where its catalog entry allows. */
  | { type: 'setItemSize'; itemId: Id; width?: number; height?: number }
  /** Gives the whole run of the item a countertop swatch. */
  | { type: 'setRunCountertop'; itemId: Id; countertop: SwatchId }
  /**
   * Sets cabinet door style, color or hardware: for the whole kitchen (the
   * cabinet's level) by default, where every cabinet without its own setting
   * takes it, or as the cabinet's own setting with `justThisCabinet`.
   */
  | { type: 'setCabinetLook'; itemId: Id; look: Partial<CabinetLook>; justThisCabinet?: boolean }
  /** Removes a cabinet's own settings so it matches the kitchen again. */
  | { type: 'matchKitchen'; itemId: Id }
  /** Sets the seating overhang of the item's run, used when the run is an island; 0 for none. */
  | { type: 'setRunSeating'; itemId: Id; inches: number }
  /** Picks one of an item's catalog options, such as an appliance's finish. Ignored for a choice the option doesn't offer. */
  | { type: 'setItemOption'; itemId: Id; option: string; choice: string }
  /** Drops a sink (a `sink.*` catalog id) into a sink base, replacing any there; null takes it out. Sinks go only in sink bases. */
  | { type: 'setSink'; itemId: Id; sink: string | null }
  /** A door, window or opening from the catalog, at an exact spot on a wall (the tool snaps before sending this). */
  | { type: 'placeOpening'; levelId: Id; style: string; wallId: Id; offset: number; openingId?: Id }
  | { type: 'moveOpening'; openingId: Id; wallId: Id; offset: number }
  /** Turns a door to swing the other way. */
  | { type: 'flipOpening'; openingId: Id }
  /** Changes an opening to another catalog type, at that type's default size. */
  | { type: 'restyleOpening'; openingId: Id; style: string }
  | { type: 'deleteOpening'; openingId: Id }
  /**
   * Adds a surface to the active plan's yard, on top of the others. Ignored
   * for a material that isn't a surface material.
   */
  | { type: 'addSurface'; geometry: SurfaceGeometry; material: SwatchId; surfaceId?: Id }
  /** Gives a surface a name; an empty name takes the name away. */
  | { type: 'renameSurface'; surfaceId: Id; name: string }
  | { type: 'setSurfaceMaterial'; surfaceId: Id; material: SwatchId }
  /** Slides a surface by `by` feet. */
  | { type: 'moveSurface'; surfaceId: Id; by: Vec2 }
  /** Sets the width of a path surface; ignored for a shape, or a width a path can't have. */
  | { type: 'setPathWidth'; surfaceId: Id; width: number }
  /** Moves a surface under all the others. */
  | { type: 'sendSurfaceToBack'; surfaceId: Id }
  | { type: 'deleteSurface'; surfaceId: Id }
  /**
   * Adds a fence to the active plan's yard. `height` defaults to the style's.
   * Ignored with fewer than two points (three when closed), or two in a row at the same place.
   */
  | { type: 'addFence'; points: Vec2[]; closed: boolean; style: FenceStyle; height?: number; fenceId?: Id }
  /** Changes a fence's style; a height still at the old style's default takes the new one's. */
  | { type: 'setFenceStyle'; fenceId: Id; style: FenceStyle }
  | { type: 'setFenceHeight'; fenceId: Id; height: number }
  /** Moves the end point of a run of a fence so the run is `length` feet long. */
  | { type: 'setFenceSegmentLength'; fenceId: Id; segment: number; length: number }
  /** Moves the fence point at `from`, and every fence point at the same place with it, to `to`. */
  | { type: 'moveFencePoint'; from: Vec2; to: Vec2 }
  | { type: 'deleteFence'; fenceId: Id }
  /** Puts a gate or gap into a fence, `offset` feet along it from its first point. Only board fences take gates and only stone walls take gaps. */
  | { type: 'placeFenceOpening'; fenceId: Id; style: FenceOpeningStyle; offset: number; openingId?: Id }
  /** Moves a gate or gap along its fence, or onto another fence of its style. */
  | { type: 'moveFenceOpening'; openingId: Id; fenceId: Id; offset: number }
  | { type: 'deleteFenceOpening'; openingId: Id }
  /**
   * Sculpts the active plan's terrain with one brush stroke along `path`
   * (plan points, in order), `size` feet across. Ground beyond the image's
   * edge doesn't change; a stroke that changes nothing is ignored.
   */
  | { type: 'brushTerrain'; brush: BrushKind; size: number; path: Vec2[] }
  /** A tree or raised bed (a yard catalog id) at an exact spot in the active plan's yard; ignored for any other catalog id. */
  | { type: 'placeYardItem'; catalogId: string; position: Vec2; rotationDeg: number; itemId?: Id }
  | { type: 'moveYardItem'; itemId: Id; position: Vec2 }
  /** Turns a yard item by `byDeg`, counterclockwise from above. */
  | { type: 'rotateYardItem'; itemId: Id; byDeg: number }
  /**
   * Sizes a yard item: `width` is a tree's canopy (it stays round) or a
   * bed's width, `depth` a bed's length, `height` a tree's height. A size
   * the item can't take changes nothing.
   */
  | ({ type: 'setYardItemSize'; itemId: Id } & YardItemSize)
  | { type: 'deleteYardItem'; itemId: Id }
  /** Runs the property setup again, to replace or realign the image. */
  | { type: 'openSetup' }
  | { type: 'cancelSetup' }
  // Property setup. Image points are in image pixels.
  | { type: 'setupImage'; imageId: Id; width: number; height: number }
  | { type: 'placeScalePoint'; point: Vec2 }
  | { type: 'setSetupRotation'; rotationDeg: number }
  | { type: 'setSetupPlanName'; name: string }
  /** Moves to the next step, or finishes on the last one. */
  | { type: 'setupNext' }
  | { type: 'setupBack' };

/** A level to draw, with whether it is the one being worked on. */
export interface ShownLevel extends LevelView {
  current: boolean;
}

/** The satellite image as it lies on the ground. Lengths in feet. */
export interface GroundImage {
  imageId: Id;
  /** The image's center in plan coordinates. */
  center: Vec2;
  widthFeet: number;
  heightFeet: number;
  /** Clockwise as seen from above. */
  rotationDeg: number;
}

/** What the property setup shows, while it is open. */
export interface SetupView extends Readonly<SetupState> {
  step: SetupStep;
  feetPerPixel: number | null;
  canGoBack: boolean;
  canGoNext: boolean;
  isLastStep: boolean;
}

export interface Queries {
  project(): Readonly<Project>;
  plans(): readonly Plan[];
  activePlan(): Readonly<Plan>;
  /** False when only one plan is left. */
  canDeletePlan(): boolean;
  levels(): readonly Level[];
  /** The active plan's levels, bottom to top, with their heights off the ground. */
  levelStack(): LevelView[];
  groundLevel(): Readonly<Level>;
  /** The level the tools work on. */
  currentLevel(): Readonly<Level>;
  /** Whether stairs can go on the current level: there must be a level above (see STAIRS_NEED_LEVEL_ABOVE). */
  canPlaceStairs(): boolean;
  /** The holes in a level's floor (the current level by default) for stairs coming up from the level below. */
  floorHoles(levelId?: Id): FloorHole[];
  /**
   * The levels to draw, bottom to top: the current one and those below it
   * (which the shell may fade). Levels above the current one are hidden.
   */
  shownLevels(): ShownLevel[];
  /** Whether to draw the ground (grass and image): not while working below ground level. */
  groundShown(): boolean;
  /** Whether there is a level above the current one. */
  canGoUp(): boolean;
  /** False when only one level is left. */
  canDeleteLevel(): boolean;
  /** Whether there is a level below the current one. */
  canGoDown(): boolean;
  /** The property setup, or null when it is closed. */
  setup(): SetupView | null;
  /** The satellite image on the ground, or null before the setup is done. */
  groundImage(): GroundImage | null;
  /** Which bottom panel tab the user is in. */
  mode(): Mode;
  /**
   * Whether the ground shows the satellite image (true) or plain grass
   * (false). View state: not undoable, not in the project. Always true while
   * no image has been set up, since there is nothing to hide.
   */
  satelliteShown(): boolean;
  activeTool(): ActiveTool;
  /** The swatch the active tool applies, or null for a tool without one. */
  pickedSwatch(): SwatchId | null;
  /** Whether the paint tool paints only the clicked wall face. */
  justThisWall(): boolean;
  roomToolPreview(): RoomToolPreview | null;
  wallToolPreview(): WallToolPreview | null;
  /** The rectangle being dragged out with the Deck tool, or null. */
  deckToolPreview(): DeckToolPreview | null;
  /**
   * The decks of a level (the current level by default) to draw, with
   * outlines, edges, railings and posts, one being dragged shown where it is now.
   * Each sits at its level's floor height; the posts read the terrain.
   */
  decks(levelId?: Id): DeckView[];
  /** The rectangle being dragged out with the Surface tool, or null. */
  surfaceToolPreview(): SurfaceToolPreview | null;
  /** What the Surface tool draws: a shape (or rectangle), or a path. */
  surfaceKind(): SurfaceKind;
  /** The width, in feet, the Surface tool gives a path it draws. */
  pathWidth(): number;
  /**
   * Whether to draw the yard: like the ground, not while working below
   * ground level. Yard things can be seen in every mode.
   */
  yardShown(): boolean;
  /**
   * The yard's surfaces to draw, from the back to the top, with one being
   * dragged shown where it is now. Empty while the yard is hidden.
   */
  surfaces(): SurfaceView[];
  /**
   * The yard's fences to draw, with the style, height, runs and where the
   * posts stand, and a point being dragged shown where it is now. Empty
   * while the yard is hidden.
   */
  fences(): FenceView[];
  /** The fence being clicked out with the Fence tool, or null. */
  fenceToolPreview(): FenceToolPreview | null;
  /** The style the Fence tool draws, board fence until another is picked. */
  pickedFenceStyle(): FenceStyle;
  /** Whether a fence point, or a gate or gap, is being dragged. It lies on the ground, so its drag is read there. */
  isDraggingFence(): boolean;
  /** The gate or gap being placed from the Yard tab, shown where it would land on a fence, or null while it is off every fence. */
  fenceOpeningPreview(): FenceOpeningView | null;
  /** The catalog id of the gate or gap being carried from the Yard tab, or null. */
  pickedFenceOpening(): FenceOpeningStyle | null;
  /** Whether a gate or gap is being carried from the Yard tab's catalog. It lies on the ground, so its drop is read there. */
  isPlacingFenceOpening(): boolean;
  /**
   * The ground height at a plan point, in feet above the ground level's
   * floor (negative below it). 0 on untouched ground and past the satellite
   * image's edge. It includes a brush stroke still being dragged. Available
   * whether or not the yard is shown.
   */
  groundHeight(point: Vec2): number;
  /**
   * A polygon (counterclockwise) laid on the terrain as it is now, with a
   * stroke in progress: for drawing previews on the ground.
   */
  drape(outline: Vec2[]): DrapedMesh;
  /** The ground under a straight run, for drawing previews on the ground. See `groundProfile`. */
  groundProfile(from: Vec2, to: Vec2): GroundSample[];
  /**
   * The sculpted ground as a mesh to draw, without the triangles inside the
   * house's footprint, or null while the ground is flat. The same object
   * until the terrain or the house changes.
   */
  terrainMesh(): TerrainMesh | null;
  /** The brush the Terrain tool sculpts with. */
  terrainBrush(): BrushKind;
  /** How wide the brush is, in feet. */
  brushSize(): number;
  /** Where the brush would land while the Terrain tool is hovering over the ground, or null. */
  brushCursor(): { center: Vec2; radius: number; brush: BrushKind } | null;
  /** The selected wall, room, deck rectangle, item, opening, surface, tree, raised bed or fence run, or null when nothing is selected. */
  selection(): SelectionView | null;
  /** Boxes to draw for the walls of a level (the current level by default). */
  wallSolids(levelId?: Id): WallSolid[];
  /** The floor of each room on a level (the current level by default), with stair holes cut out. */
  roomFloors(levelId?: Id): RoomFloor[];
  /** Name and area labels for the rooms of a level (the current level by default). */
  roomLabels(levelId?: Id): RoomLabel[];
  /**
   * The outside wall faces of a level (the current level by default): those
   * that don't border any room, with the siding each shows.
   */
  outsideWallFaces(levelId?: Id): OutsideFace[];
  /** Room area per level of the active plan, compared with another plan when given. */
  areaSummary(comparePlanId?: Id): AreaSummary;
  /**
   * The walls of a level (the current level by default) that cutaway mode
   * drops to stubs when the camera looks along `facing`: those on the
   * camera's side of a room they border.
   */
  cutawayWalls(facing: Vec2, levelId?: Id): Id[];
  /** The items on a level (the current level by default), with one being dragged shown where it is now. */
  items(levelId?: Id): ItemView[];
  /** The item being placed from the catalog, where it would land, or null. */
  itemPreview(): ItemView | null;
  /**
   * The trees and raised beds of the active plan's yard, in the order they
   * were placed, with one being dragged shown where it is now. They belong
   * to the yard, not a level, so this doesn't change with the level. Empty
   * while the yard is hidden.
   */
  yardItems(): ItemView[];
  /** Whether a tree or raised bed is being placed or dragged, so the pointer is read on the ground, not on the current level's floor. */
  isPlacingYardItem(): boolean;
  isDraggingYardItem(): boolean;
  /** The cabinet runs on a level (the current level by default). */
  cabinetRuns(levelId?: Id): CabinetRun[];
  /** The countertops over the base cabinets of a level (the current level by default). */
  countertops(levelId?: Id): Countertop[];
  /** The backsplash on the wall faces behind the countertop runs of a level (the current level by default). */
  backsplashes(levelId?: Id): Backsplash[];
  /** A cabinet's door style, color and hardware, with the choices it has its own setting for; null if it isn't a cabinet on the active plan. */
  cabinetLook(itemId: Id): CabinetLookView | null;
  /**
   * The kitchen-wide cabinet look of a level (the current level by default),
   * which cabinets without their own setting show. Its hardware finish is
   * the kitchen's, e.g. for faucets.
   */
  kitchenLook(levelId?: Id): ReturnType<typeof kitchenLook>;
  /** The doors, windows and openings on a level (the current level by default), with one being dragged shown where it is now. */
  openings(levelId?: Id): OpeningView[];
  /** The opening being placed from the catalog, where it would land, or null when it is off any wall. */
  openingPreview(): OpeningView | null;
  /** The catalog id of the door, window or opening picked to place, even while it is off any wall; null otherwise. */
  pickedOpening(): string | null;
  /** Whether an item, opening or surface is being dragged, so the pointer belongs to it rather than the camera. */
  isDraggingItem(): boolean;
  /** Whether a surface is being dragged. It lies on the ground, so its drag is read there, not on the current level's floor. */
  isDraggingSurface(): boolean;
  /**
   * Whether a door, window or opening is being placed or dragged, so the
   * pointer's point is best taken where it meets a wall, not the ground behind.
   */
  isMovingOpening(): boolean;
  /** Whether a wall is being dragged, so the shell leaves the camera alone. */
  isDraggingWall(): boolean;
  /** The size being typed in the side panel, or null. */
  sizeEdit(): SizeEdit | null;
  /**
   * The walls a size being typed, or a wall being dragged, moves in the
   * preview. Empty when nothing is previewed.
   */
  movingWalls(): Id[];
  canUndo(): boolean;
  canRedo(): boolean;
}

export interface Editor {
  readonly query: Queries;
  dispatch(command: Command): void;
  /**
   * Switches to a bottom panel tab, dropping back to the Select tool and
   * putting down anything half done. Not an undo step and not saved.
   */
  setMode(mode: Mode): void;
  /** Chooses a tool. A tool that doesn't belong to the current mode is ignored. */
  selectTool(tool: ToolName): void;
  /** Picks a swatch from the catalog and switches to the tool that applies it. */
  pickSwatch(swatchId: SwatchId): void;
  /** Switches to the Fence tool (in the Yard tab) drawing this style. */
  pickFenceStyle(style: FenceStyle): void;
  /** Turns "just this wall" on or off for the paint tool. */
  setJustThisWall(on: boolean): void;
  /** Chooses whether the Surface tool draws shapes or paths. Drops a shape or path half drawn. */
  setSurfaceKind(kind: SurfaceKind): void;
  /** Sets the width, in feet, of the paths the Surface tool draws next. Ignored when it isn't a width a path can have. */
  setPathWidth(feet: number): void;
  /** Chooses the brush the Terrain tool sculpts with. Not an undo step and not saved. */
  setTerrainBrush(brush: BrushKind): void;
  /** Sets the brush's width in feet, kept between the smallest and largest size. Not an undo step and not saved. */
  setBrushSize(feet: number): void;
  /** Switches the ground between the satellite image and plain grass. Does nothing before an image is set up. */
  setSatelliteShown(on: boolean): void;
  toolEvent(event: ToolEvent): void;
  /**
   * Picks a catalog item, door, window or opening to place: it follows the
   * pointer and drops where the pointer is released. Doors, windows and
   * openings snap into the nearest wall.
   */
  pickItem(catalogId: string): void;
  /**
   * Turns the selected item, or the item being placed, by `byDeg`
   * (90 for R or the button, 45 with the modifier key; negative turns back).
   */
  rotate(byDeg: number): void;
  /** A size or value typed by the user, such as `12' 6"`. */
  typeValue(text: string): void;
  /**
   * Text typed into a size field for the selection. A size previews at
   * once; `commitSize` (Enter) keeps it and `cancelSize` (Escape) drops it.
   */
  typeSize(field: SizeField, text: string): void;
  commitSize(): void;
  cancelSize(): void;
  /** Called after every change. Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
  undo(): void;
  redo(): void;
  /** Records when the project was last exported. Not an undoable change. */
  markExported(at: string): void;
  /**
   * Swaps in a whole project, such as one imported from a file. Like
   * reopening the app: the setup closes and the undo history is cleared.
   */
  replaceProject(project: Project): void;
}

/** How many changes can be undone. */
export const HISTORY_LIMIT = 200;

export interface EditorOptions {
  /** A saved project to restore. Without one, the editor starts a new project. */
  project?: Project;
  newId?: IdGenerator;
}

interface State {
  project: Project;
  setup: SetupState | null;
  /** Not part of the undo history. */
  selection: Selection | null;
  /**
   * The level the tools work on. View state: not undone or saved. When the
   * level is gone (or the plan lacks it), the ground level is current.
   */
  currentLevelId: Id | null;
}

export function createEditor(options: EditorOptions = {}): Editor {
  const newId = options.newId ?? nanoid;
  let state: State = {
    project: options.project ?? newProject(newId),
    // A new project opens the first-run setup. A restored one never does,
    // even if the setup was skipped; it can be run again from the menu.
    setup: options.project ? null : startSetup(),
    selection: null,
    currentLevelId: null,
  };
  const listeners = new Set<() => void>();
  // The tab the user is in; like the tool, not part of the project.
  let mode: Mode = 'build';
  let activeTool: ActiveTool = 'select';
  // The swatch each swatch tool applies; tool state, not part of the project.
  let picked: Partial<Record<ActiveTool, SwatchId>> = { surface: DEFAULT_SURFACE };
  let justThisWall = false;
  let satelliteShown = true;
  let drag: { from: Vec2; to: Vec2 } | null = null;
  /** The deck being dragged with the Select tool, and how far it has been moved so far. */
  let movingDeck: DeckMove | null = null;
  /** The steps being dragged with the Select tool: where the pointer grabbed them along their edge, and where they are now. */
  let movingSteps: { stepsId: Id; grab: number; offset: number } | null = null;
  /** The shape being clicked out corner by corner with the Surface tool. Not saved, not undoable until it is closed. */
  let shape: ShapeDraft | null = null;
  /** What the Surface tool draws, and the width of the paths it draws. `shape` holds the corners of either kind. */
  let surfaceKind: SurfaceKind = 'shape';
  let pathWidth = DEFAULT_PATH_WIDTH;
  /** The surface being dragged, and how far it has been moved so far. */
  let movingSurface: SurfaceMove | null = null;
  /** The style the Fence tool draws. */
  let fenceStyle: FenceStyle = DEFAULT_FENCE_STYLE;
  /** The fence being clicked out point by point with the Fence tool. Not saved, not undoable until it is finished. */
  let fenceDraft: FenceDraft | null = null;
  /** The fence point being dragged with the Select tool. */
  let movingFencePoint: FencePointMove | null = null;
  // The Terrain tool: the brush and its width (tool state, like the picked swatch), the stroke being
  // dragged with the terrain so far, the points it has passed through, and where the brush hovers.
  let terrainBrush: BrushKind = BRUSH_KINDS[0];
  let brushSize = DEFAULT_BRUSH_SIZE;
  let stroke: { path: Vec2[]; state: BrushStroke } | null = null;
  let brushHover: Vec2 | null = null;
  let meshCache: { terrain: Terrain; levels: Plan['levels']; groundLevelId: Id; mesh: TerrainMesh | null } | null = null;
  /** The tree or raised bed being dragged. */
  let movingYardItem: YardItemMove | null = null;
  /**
   * The catalog item being placed: the turn the user gave it, where the
   * pointer is, and where it would land (null until the pointer is over the plan).
   */
  let placing: { catalogId: string; rotationDeg: number; point: Vec2 | null; landing: ItemPlacement | null } | null = null;
  /** While placing a sink: the sink base it would drop into, or null when it isn't over one. */
  let sinkTarget: Id | null = null;
  /** The item being dragged: where it was grabbed from its center, and where it would land. */
  let moving: { itemId: Id; grab: Vec2; landing: ItemPlacement } | null = null;
  /** The opening being placed from the catalog, and where it would land (null while off any wall). */
  let placingOpening: { style: string; spot: OpeningSpot | null } | null = null;
  /** The opening being dragged: where it was grabbed from its center, and where it would land. */
  let movingOpening: { openingId: Id; grab: Vec2; spot: OpeningSpot } | null = null;
  /** The gate or gap being placed from the Yard tab, and where it would land (null while off any fence). */
  let placingGate: { style: FenceOpeningStyle; spot: FenceOpeningSpot | null } | null = null;
  /** The gate or gap being dragged: where it was grabbed from its center, and where it would land. */
  let movingGate: { openingId: Id; grab: Vec2; spot: FenceOpeningSpot } | null = null;
  /** Whether the press that dropped an item began on the plan, so its click is still to come and must not select. */
  let dropClickPending = false;
  /** A press on the selected wall, with the Select tool. */
  let wallDrag: { wallId: Id; from: Vec2 } | null = null;
  let sizeEdit: SizeEdit | null = null;
  /** A change shown but not yet made: a size being typed or a wall being dragged. */
  let preview: { project: Project; movingWalls: Id[] } | null = null;
  /** The project to draw: the preview, if any. */
  const shown = () => preview?.project ?? state.project;

  const notify = () => {
    for (const listener of listeners) listener();
  };

  // Undo history: whole-project snapshots. Edits never mutate a project,
  // so each snapshot shares everything that didn't change. The setup in
  // progress is not part of the history; only its finished result is.
  let past: Project[] = [];
  let future: Project[] = [];

  /**
   * Takes the next state, recording project changes for undo unless
   * `record` is false. Returns whether anything changed.
   */
  const commit = (next: State, record = true): boolean => {
    if (
      next.project === state.project &&
      next.setup === state.setup &&
      next.selection === state.selection &&
      next.currentLevelId === state.currentLevelId
    ) {
      return false;
    }
    if (record && next.project !== state.project) {
      past = [...past.slice(-(HISTORY_LIMIT - 1)), state.project];
      future = [];
    }
    if (next.project !== state.project || next.selection !== state.selection) {
      sizeEdit = null;
      preview = null;
    }
    state = next;
    return true;
  };

  const run = (command: Command): boolean => commit(applyCommand(state, command, newId), isRecorded(command));

  const activePlan = (): Plan => {
    const project = shown();
    const plan = project.plans.find((p) => p.id === project.activePlanId);
    if (!plan) throw new Error(`Active plan ${project.activePlanId} not found`);
    return plan;
  };

  /**
   * The active plan's yard with the terrain as it is right now, including a
   * brush stroke still in progress: what everything in the yard stands on.
   * The same object comes back until the yard or the terrain changes.
   */
  let drapedYard: { yard: Yard; terrain: Terrain; result: Yard } | null = null;
  const yardOnTerrain = (): Yard => {
    const yard = activePlan().yard;
    const terrain = stroke?.state.terrain ?? yard.terrain;
    if (terrain === yard.terrain) return yard;
    if (!drapedYard || drapedYard.yard !== yard || drapedYard.terrain !== terrain) drapedYard = { yard, terrain, result: { ...yard, terrain } };
    return drapedYard.result;
  };

  const levelById = (levelId: Id | undefined): Level => {
    if (levelId === undefined) return query.currentLevel();
    const level = activePlan().levels.find((l) => l.id === levelId);
    if (!level) throw new Error(`Level ${levelId} not found`);
    return level;
  };

  /** How far stairs on a level of the active plan climb. */
  const riseOf = (levelId: Id) => stairRise(activePlan(), levelId);
  const holesIn = (levelId: Id) => floorHoles(activePlan(), levelId, catalogEntry(STAIRS_ID)!.defaultSize.width);

  const currentIndex = () => activePlan().levels.indexOf(query.currentLevel() as Level);

  const query: Queries = {
    project: () => state.project,
    plans: () => state.project.plans,
    activePlan,
    canDeletePlan: () => canDeletePlan(state.project),
    levels: () => activePlan().levels,
    levelStack: () => levelStack(activePlan()),
    groundLevel: () => {
      const plan = activePlan();
      const level = plan.levels.find((l) => l.id === plan.groundLevelId);
      if (!level) throw new Error(`Ground level ${plan.groundLevelId} not found`);
      return level;
    },
    currentLevel: () => currentLevelOf(shown(), state.currentLevelId),
    shownLevels: () => {
      const current = query.currentLevel().id;
      const stack = levelStack(activePlan());
      const index = stack.findIndex((l) => l.id === current);
      return stack.slice(0, index + 1).map((l) => ({ ...l, current: l.id === current }));
    },
    canPlaceStairs: () => hasLevelAbove(activePlan(), query.currentLevel().id),
    floorHoles: (levelId) => holesIn(levelById(levelId).id),
    groundShown: () => !levelStack(activePlan()).find((l) => l.id === query.currentLevel().id)?.underground,
    canDeleteLevel: () => canDeleteLevel(activePlan()),
    canGoUp: () => currentIndex() < activePlan().levels.length - 1,
    canGoDown: () => currentIndex() > 0,
    setup: () => {
      const setup = state.setup;
      if (!setup) return null;
      return {
        ...setup,
        step: currentStep(setup),
        feetPerPixel: feetPerPixel(setup),
        canGoBack: setup.stepIndex > 0,
        canGoNext: stepIsDone(setup),
        isLastStep: setup.stepIndex === setup.steps.length - 1,
      };
    },
    groundImage: () => {
      const site = state.project.site;
      if (site.imageId === null || !site.imageSize) return null;
      return {
        imageId: site.imageId,
        center: site.offset,
        widthFeet: site.imageSize.width * site.feetPerPixel,
        heightFeet: site.imageSize.height * site.feetPerPixel,
        rotationDeg: site.rotationDeg,
      };
    },
    mode: () => mode,
    activeTool: () => activeTool,
    pickedSwatch: () => picked[activeTool] ?? null,
    justThisWall: () => justThisWall,
    satelliteShown: () => satelliteShown,
    roomToolPreview: () => (drag && activeTool === 'room' ? roomPreview(drag.from, drag.to) : null),
    wallToolPreview: () => (drag && activeTool === 'wall' ? wallPreview(drag.from, drag.to) : null),
    deckToolPreview: () => (drag && activeTool === 'deck' ? deckPreview(drag.from, drag.to) : null),
    decks: (levelId) => {
      const level = levelById(levelId);
      const elevation = levelStack(activePlan()).find((l) => l.id === level.id)?.elevation ?? 0;
      return deckViews(level, elevation, query.groundHeight, movingDeck, movingSteps);
    },
    surfaceToolPreview: () => {
      if (activeTool !== 'surface') return null;
      if (shape) return surfaceKind === 'path' ? pathPreview(shape, pathWidth) : shapePreview(shape);
      return drag ? surfacePreview(drag.from, drag.to) : null;
    },
    surfaceKind: () => surfaceKind,
    pathWidth: () => pathWidth,
    yardShown: () => query.groundShown(),
    surfaces: () => (query.yardShown() ? surfaceViews(yardOnTerrain(), movingSurface) : []),
    fences: () => {
      if (!query.yardShown()) return [];
      const yard = yardOnTerrain();
      return fenceViews(movingGate ? moveFenceOpening(yard, movingGate.openingId, movingGate.spot) : yard, movingFencePoint);
    },
    fenceOpeningPreview: () => {
      const entry = placingGate && fenceOpeningEntry(placingGate.style);
      const spot = placingGate?.spot;
      if (!entry || !spot || !query.yardShown()) return null;
      const yard = yardOnTerrain();
      const fence = yard.fences.find((f) => f.id === spot.fenceId);
      return fence ? fenceOpeningView(fence, newFenceOpening(entry, spot, ''), yard.terrain) : null;
    },
    isPlacingFenceOpening: () => placingGate !== null,
    pickedFenceOpening: () => placingGate?.style ?? null,
    fenceToolPreview: () => (activeTool === 'fence' && fenceDraft ? fencePreview(fenceDraft) : null),
    pickedFenceStyle: () => fenceStyle,
    isDraggingFence: () => movingFencePoint !== null || movingGate !== null,
    groundHeight: (point) => terrainHeight(yardOnTerrain().terrain, point),
    drape: (outline) => drapePolygon(outline, yardOnTerrain().terrain),
    groundProfile: (from, to) => groundProfile(yardOnTerrain().terrain, from, to),
    terrainMesh: () => {
      const plan = activePlan();
      const terrain = stroke?.state.terrain ?? plan.yard.terrain;
      if (!meshCache || meshCache.terrain !== terrain || meshCache.levels !== plan.levels || meshCache.groundLevelId !== plan.groundLevelId) {
        meshCache = { terrain, levels: plan.levels, groundLevelId: plan.groundLevelId, mesh: terrainMesh(terrain, houseFootprint(plan)) };
      }
      return query.yardShown() ? meshCache.mesh : null;
    },
    terrainBrush: () => terrainBrush,
    brushSize: () => brushSize,
    brushCursor: () =>
      brushHover && activeTool === 'terrain' && query.yardShown()
        ? { center: brushHover, radius: brushSize / 2, brush: terrainBrush }
        : null,
    yardItems: () => (query.yardShown() ? yardItemViews(yardOnTerrain(), movingYardItem) : []),
    selection: () =>
      state.selection?.kind === 'deckSteps'
        ? deckStepsSelection(query.decks(), state.selection.id)
        : state.selection
        ? selectionView(query.currentLevel(), state.selection, riseOf(query.currentLevel().id), activePlan().yard)
        : null,
    wallSolids: (levelId) => wallSolids(levelById(levelId)),
    roomLabels: (levelId) => roomLabels(levelById(levelId)),
    roomFloors: (levelId) => {
      const level = levelById(levelId);
      return roomFloors(level, holesIn(level.id).map((h) => h.outline));
    },
    outsideWallFaces: (levelId) => outsideWallFaces(levelById(levelId)),
    areaSummary: (comparePlanId) =>
      areaSummary(activePlan(), state.project.plans.find((p) => p.id === comparePlanId)),
    cutawayWalls: (facing, levelId) => cutawayWalls(levelById(levelId), facing),
    items: (levelId) => {
      const level = levelById(levelId);
      return itemViews(withMoving(level), riseOf(level.id));
    },
    itemPreview: () => {
      if (!placing?.landing) return null;
      const { catalogId, landing } = placing;
      if (isSink(catalogId)) {
        const level = query.currentLevel();
        const base = level.items.find((i) => i.id === sinkTarget);
        return base ? levelItemView(level, withSink(base, catalogId)) : null;
      }
      const entry = catalogEntry(catalogId);
      const item = { id: '', catalogId, ...landing, options: entry ? defaultOptions(entry) : {} };
      const view = itemView(item, riseOf(query.currentLevel().id));
      return view && isCabinet(catalogId) ? { ...view, cabinetLook: cabinetLook(query.currentLevel(), item) } : view;
    },
    cabinetRuns: (levelId) => cabinetRuns(withMoving(levelById(levelId))),
    countertops: (levelId) => countertops(withMoving(levelById(levelId))),
    backsplashes: (levelId) => backsplashes(withMoving(levelById(levelId))),
    cabinetLook: (itemId) => {
      const level = activeLevels(state.project).find((l) => l.items.some((i) => i.id === itemId));
      const item = level?.items.find((i) => i.id === itemId);
      return level && item && isCabinet(item.catalogId) ? cabinetLook(level, item) : null;
    },
    kitchenLook: (levelId) => kitchenLook(levelById(levelId)),
    openings: (levelId) => {
      const level = levelById(levelId);
      if (!movingOpening) return openingViews(level);
      const { openingId, spot } = movingOpening;
      return level.openings
        .map((o) => openingView(level, o.id === openingId ? { ...o, ...spot } : o))
        .filter((v): v is OpeningView => v !== null);
    },
    openingPreview: () => {
      const entry = placingOpening && openingEntry(placingOpening.style);
      if (!entry || !placingOpening?.spot) return null;
      return openingView(query.currentLevel(), newOpening(entry, placingOpening.spot, ''));
    },
    isDraggingItem: () =>
      moving !== null ||
      movingOpening !== null ||
      movingSurface !== null ||
      movingYardItem !== null ||
      movingFencePoint !== null ||
      movingGate !== null ||
      movingDeck !== null ||
      movingSteps !== null,
    isDraggingSurface: () => movingSurface !== null,
    isPlacingYardItem: () => placing !== null && isYardItem(placing.catalogId),
    isDraggingYardItem: () => movingYardItem !== null,
    pickedOpening: () => placingOpening?.style ?? null,
    isMovingOpening: () => placingOpening !== null || movingOpening !== null,
    isDraggingWall: () => wallDrag !== null,
    sizeEdit: () => sizeEdit,
    movingWalls: () => preview?.movingWalls ?? [],
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
  };

  /** The level with the item being dragged where it would land. */
  const withMoving = (level: Level): Level => {
    if (!moving || !level.items.some((i) => i.id === moving?.itemId)) return level;
    const { itemId, landing } = moving;
    return { ...level, items: level.items.map((i) => (i.id === itemId ? { ...i, ...landing } : i)) };
  };

  /** Where an item would land with its center at `point`, or null if its catalog entry is gone. */
  const landing = (catalogId: string, item: Item | null, rotationDeg: number, point: Vec2): ItemPlacement | null => {
    const entry = catalogEntry(catalogId);
    if (!entry) return null;
    if (entry.category === 'yard') return { position: snapOutdoor(point), rotationDeg };
    const level = query.currentLevel();
    const size = itemSize(entry, item ?? undefined, riseOf(level.id));
    return snapItem(level, entry, size, rotationDeg, point, item?.id);
  };

  const levelItem = (itemId: Id): Item | undefined => query.currentLevel().items.find((i) => i.id === itemId);

  /** Where an opening `width` wide would land with its center near `point`. */
  const snapOpeningAt = (width: number, point: Vec2, ignoreId?: Id) =>
    snapOpening(query.currentLevel(), width, point, ignoreId);

  const placeOpeningEvent = (event: Exclude<ToolEvent, { type: 'click' }>) => {
    if (!placingOpening) return;
    const entry = openingEntry(placingOpening.style);
    const spot = entry ? snapOpeningAt(entry.defaultSize.width, event.point) : null;
    if (event.type !== 'pointerUp') {
      if (event.type === 'pointerDown') dropClickPending = true;
      placingOpening = { ...placingOpening, spot };
      return;
    }
    const { style } = placingOpening;
    placingOpening = null;
    activeTool = 'select';
    if (!spot) return;
    const openingId = newId();
    const levelId = query.currentLevel().id;
    const next = applyCommand(state, { type: 'placeOpening', levelId, style, ...spot, openingId }, newId);
    commit(next === state ? next : { ...next, selection: { kind: 'opening', id: openingId } });
  };

  const levelOpening = (openingId: Id) => query.currentLevel().openings.find((o) => o.id === openingId);

  /** Dragging an opening with the Select tool: it slides along walls, and can hop to another wall. */
  const moveOpeningEvent = (event: Exclude<ToolEvent, { type: 'click' }>) => {
    if (event.type === 'pointerDown') {
      const target = event.target;
      if (target?.kind !== 'opening') return;
      const opening = levelOpening(target.openingId);
      const view = opening && openingView(query.currentLevel(), opening);
      if (!opening || !view) return;
      movingOpening = {
        openingId: opening.id,
        grab: { x: event.point.x - view.center.x, y: event.point.y - view.center.y },
        spot: { wallId: opening.wallId, offset: opening.offset },
      };
      commit({ ...state, selection: { kind: 'opening', id: opening.id } });
      return;
    }
    if (!movingOpening) return;
    const opening = levelOpening(movingOpening.openingId);
    const center = { x: event.point.x - movingOpening.grab.x, y: event.point.y - movingOpening.grab.y };
    const spot = opening ? snapOpeningAt(opening.width, center, opening.id) : null;
    if (event.type === 'pointerMove') {
      // Off every wall, it stays where it last fit.
      if (spot) movingOpening = { ...movingOpening, spot };
      return;
    }
    const { openingId, spot: last } = movingOpening;
    movingOpening = null;
    const to = spot ?? last;
    if (opening && (to.wallId !== opening.wallId || to.offset !== opening.offset)) {
      run({ type: 'moveOpening', openingId, ...to });
    }
  };

  /** Where a gate or gap `width` wide would land with its center near `point`. */
  const snapGateAt = (style: FenceOpeningStyle, width: number, point: Vec2, ignoreId?: Id) =>
    query.yardShown() ? snapFenceOpening(activePlan().yard, style, width, point, ignoreId) : null;

  /** Dropping a gate or gap from the Yard tab onto a fence. */
  const placeGateEvent = (event: Exclude<ToolEvent, { type: 'click' }>) => {
    if (!placingGate) return;
    const entry = fenceOpeningEntry(placingGate.style);
    const spot = entry ? snapGateAt(placingGate.style, entry.width, event.point) : null;
    if (event.type !== 'pointerUp') {
      if (event.type === 'pointerDown') dropClickPending = true;
      placingGate = { ...placingGate, spot };
      return;
    }
    const { style } = placingGate;
    placingGate = null;
    activeTool = 'select';
    if (!spot) return;
    const openingId = newId();
    const next = applyCommand(state, { type: 'placeFenceOpening', style, ...spot, openingId }, newId);
    commit(next === state ? next : { ...next, selection: { kind: 'fenceOpening', id: openingId, fenceId: spot.fenceId } });
  };

  /** Dragging a gate or gap with the Select tool: it slides along its fence, and can hop to another fence of its style. */
  const moveGateEvent = (event: Exclude<ToolEvent, { type: 'click' }>) => {
    if (event.type === 'pointerDown') {
      const target = event.target;
      if (target?.kind !== 'fenceOpening' || !yardSelectable()) return;
      const fence = activePlan().yard.fences.find((f) => f.id === target.fenceId);
      const opening = fence?.openings?.find((o) => o.id === target.openingId);
      const view = fence && opening && fenceOpeningView(fence, opening, activePlan().yard.terrain);
      if (!fence || !opening || !view) return;
      movingGate = {
        openingId: opening.id,
        grab: { x: event.point.x - view.center.x, y: event.point.y - view.center.y },
        spot: { fenceId: fence.id, offset: opening.offset },
      };
      commit({ ...state, selection: { kind: 'fenceOpening', id: opening.id, fenceId: fence.id } });
      return;
    }
    if (!movingGate) return;
    const { openingId, grab } = movingGate;
    const yard = activePlan().yard;
    const fence = fenceOfOpening(yard, openingId);
    const opening = fence?.openings?.find((o) => o.id === openingId);
    const center = { x: event.point.x - grab.x, y: event.point.y - grab.y };
    const spot = opening ? snapGateAt(opening.style, opening.width, center, openingId) : null;
    if (event.type === 'pointerMove') {
      // Off every fence, it stays where it last fit.
      if (spot) movingGate = { ...movingGate, spot };
      return;
    }
    const { spot: last } = movingGate;
    movingGate = null;
    const to = spot ?? last;
    if (fence && opening && (to.fenceId !== fence.id || to.offset !== opening.offset)) {
      run({ type: 'moveFenceOpening', openingId, ...to });
      if (state.selection?.kind === 'fenceOpening') state = { ...state, selection: { kind: 'fenceOpening', id: openingId, fenceId: to.fenceId } };
    }
  };

  /** The sink base on the current level under `point`, if any. */
  const sinkBaseAt = (point: Vec2): ItemView | undefined =>
    itemViews(query.currentLevel()).find((v) => isSinkBase(v.catalogId) && footprintHas(footprintOf(v), point));

  /** Placing a sink: it drops only into the sink base under the pointer. */
  const placeSinkEvent = (event: Exclude<ToolEvent, { type: 'click' }>) => {
    if (!placing) return;
    const base = sinkBaseAt(event.point);
    sinkTarget = base?.itemId ?? null;
    const landed = base ? { position: base.position, rotationDeg: base.rotationDeg } : null;
    if (event.type !== 'pointerUp') {
      if (event.type === 'pointerDown') dropClickPending = true;
      placing = { ...placing, point: event.point, landing: landed };
      return;
    }
    const { catalogId } = placing;
    placing = null;
    sinkTarget = null;
    activeTool = 'select';
    if (!base) return;
    const next = applyCommand(state, { type: 'setSink', itemId: base.itemId, sink: catalogId }, newId);
    commit({ ...next, selection: { kind: 'item', id: base.itemId } });
  };

  const placeEvent = (event: Exclude<ToolEvent, { type: 'click' }>) => {
    if (placingOpening) return placeOpeningEvent(event);
    if (placingGate) return placeGateEvent(event);
    if (!placing) return;
    if (isSink(placing.catalogId)) return placeSinkEvent(event);
    const landed = landing(placing.catalogId, null, placing.rotationDeg, event.point);
    if (event.type !== 'pointerUp') {
      if (event.type === 'pointerDown') dropClickPending = true;
      placing = { ...placing, point: event.point, landing: landed };
      return;
    }
    const { catalogId } = placing;
    placing = null;
    activeTool = 'select';
    if (!landed) return;
    const itemId = newId();
    if (isYardItem(catalogId)) {
      if (!query.yardShown()) return;
      const next = applyCommand(state, { type: 'placeYardItem', catalogId, ...landed, itemId }, newId);
      commit(next === state ? next : { ...next, selection: { kind: 'yardItem', id: itemId } });
      return;
    }
    const levelId = query.currentLevel().id;
    const next = applyCommand(state, { type: 'placeItem', levelId, catalogId, ...landed, itemId }, newId);
    commit(next === state ? next : { ...next, selection: { kind: 'item', id: itemId } });
  };

  const selectEvent = (event: Exclude<ToolEvent, { type: 'click' }>) => {
    if (event.type === 'pointerDown') {
      const target = event.target;
      if (target?.kind !== 'item') return;
      const item = levelItem(target.itemId);
      if (!item) return;
      moving = {
        itemId: item.id,
        grab: { x: event.point.x - item.position.x, y: event.point.y - item.position.y },
        landing: { position: item.position, rotationDeg: item.rotationDeg },
      };
      commit({ ...state, selection: { kind: 'item', id: item.id } });
      return;
    }
    if (!moving) return;
    const item = levelItem(moving.itemId);
    const center = { x: event.point.x - moving.grab.x, y: event.point.y - moving.grab.y };
    const landed = item ? landing(item.catalogId, item, item.rotationDeg, center) : null;
    if (event.type === 'pointerMove') {
      if (landed) moving = { ...moving, landing: landed };
      return;
    }
    const { itemId } = moving;
    moving = null;
    if (!item || !landed) return;
    const { position, rotationDeg } = landed;
    if (position.x !== item.position.x || position.y !== item.position.y || rotationDeg !== item.rotationDeg) {
      run({ type: 'moveItem', itemId, position, rotationDeg });
    }
  };

  /** Whether a click can select yard things: only in the Yard tab, and not below ground level. */
  const yardSelectable = () => mode === 'yard' && query.yardShown();

  /** Dragging a deck with the Select tool: the whole deck slides in 6" grid steps and lands where the pointer is released. */
  const moveDeckEvent = (event: Exclude<ToolEvent, { type: 'click' }>) => {
    if (event.type === 'pointerDown') {
      const target = event.target;
      if (target?.kind !== 'deck' || !deckOfRect(query.currentLevel().decks, target.rectId)) return;
      movingDeck = { deckId: target.deckId, from: event.point, by: { x: 0, y: 0 } };
      commit({ ...state, selection: { kind: 'deck', id: target.deckId, rectId: target.rectId } });
      return;
    }
    if (!movingDeck) return;
    const by = snapToGrid({ x: event.point.x - movingDeck.from.x, y: event.point.y - movingDeck.from.y });
    if (event.type === 'pointerMove') {
      movingDeck = { ...movingDeck, by };
      return;
    }
    const { deckId } = movingDeck;
    movingDeck = null;
    movingSteps = null;
    run({ type: 'moveDeck', deckId, by });
  };

  /** The steps of the current level with this id, the edge they stand on and how far along it. */
  const stepsOnLevel = (stepsId: Id) => {
    const level = query.currentLevel();
    for (const deck of level.decks) {
      const steps = deck.steps?.find((s) => s.id === stepsId);
      const edge = steps && edgeOfSteps(deckEdgesOf(level, deck), steps);
      if (steps && edge) return { deck, steps, edge, offset: stepsOffset(edge, steps)! };
    }
    return null;
  };

  /** Dragging a deck's steps with the Select tool: they slide along their edge in 6" steps, and land where the pointer is released. */
  const moveStepsEvent = (event: Exclude<ToolEvent, { type: 'click' }>) => {
    if (event.type === 'pointerDown') {
      const target = event.target;
      const found = target?.kind === 'deckSteps' ? stepsOnLevel(target.stepsId) : null;
      if (!found) return;
      movingSteps = { stepsId: found.steps.id, grab: alongEdge(found.edge, event.point) - found.offset, offset: found.offset };
      commit({ ...state, selection: { kind: 'deckSteps', id: found.steps.id } });
      return;
    }
    if (!movingSteps) return;
    const found = stepsOnLevel(movingSteps.stepsId);
    if (!found) {
      movingSteps = null;
      return;
    }
    const { steps, edge, deck } = found;
    const offset = fitOffset(edge, alongEdge(edge, event.point) - movingSteps.grab, steps.width);
    const free = offset !== null && !crowds(edge, (deck.steps ?? []).filter((s) => s !== steps), offset - steps.width / 2, offset + steps.width / 2);
    if (event.type === 'pointerMove') {
      if (free) movingSteps = { ...movingSteps, offset };
      return;
    }
    movingSteps = null;
    if (offset !== null) run({ type: 'moveDeckSteps', stepsId: steps.id, offset });
  };

  /** Clicking with the Steps tool puts steps on the nearest deck edge of the current level. */
  const stepsEvent = (event: Exclude<ToolEvent, { type: 'click' }>) => {
    if (event.type !== 'pointerDown') return;
    const level = query.currentLevel();
    let best: { deckId: Id; edgeId: string; offset: number; distance: number } | null = null;
    for (const deck of level.decks) {
      const edges = deckEdgesOf(level, deck);
      const hit = nearestEdge(edges, event.point);
      if (!hit) continue;
      const d = hit.edge;
      const [px, py] = [d.from.x + ((d.to.x - d.from.x) * hit.offset) / d.length, d.from.y + ((d.to.y - d.from.y) * hit.offset) / d.length];
      const distance = Math.hypot(event.point.x - px, event.point.y - py);
      if (!best || distance < best.distance) best = { deckId: deck.id, edgeId: d.id, offset: hit.offset, distance };
    }
    if (best) run({ type: 'addDeckSteps', deckId: best.deckId, edgeId: best.edgeId, offset: best.offset });
  };

  /** Dragging a surface with the Select tool: it slides in grid steps, and lands where the pointer is released. */
  const moveSurfaceEvent = (event: Exclude<ToolEvent, { type: 'click' }>) => {
    if (event.type === 'pointerDown') {
      const target = event.target;
      if (target?.kind !== 'surface' || !yardSelectable() || !hasSurface(activePlan().yard, target.surfaceId)) return;
      movingSurface = { surfaceId: target.surfaceId, from: event.point, by: { x: 0, y: 0 } };
      commit({ ...state, selection: { kind: 'surface', id: target.surfaceId } });
      return;
    }
    if (!movingSurface) return;
    const by = snapOutdoor({ x: event.point.x - movingSurface.from.x, y: event.point.y - movingSurface.from.y });
    if (event.type === 'pointerMove') {
      movingSurface = { ...movingSurface, by };
      return;
    }
    const { surfaceId } = movingSurface;
    movingSurface = null;
    run({ type: 'moveSurface', surfaceId, by });
  };

  /** Dragging a tree or raised bed with the Select tool: it slides in grid steps, and lands where the pointer is released. */
  const moveYardItemEvent = (event: Exclude<ToolEvent, { type: 'click' }>) => {
    if (event.type === 'pointerDown') {
      const target = event.target;
      const item = target?.kind === 'yardItem' ? activePlan().yard.items.find((i) => i.id === target.itemId) : undefined;
      if (!item || !yardSelectable()) return;
      movingYardItem = {
        itemId: item.id,
        grab: { x: event.point.x - item.position.x, y: event.point.y - item.position.y },
        position: item.position,
      };
      commit({ ...state, selection: { kind: 'yardItem', id: item.id } });
      return;
    }
    if (!movingYardItem) return;
    const position = snapOutdoor({ x: event.point.x - movingYardItem.grab.x, y: event.point.y - movingYardItem.grab.y });
    if (event.type === 'pointerMove') {
      movingYardItem = { ...movingYardItem, position };
      return;
    }
    const { itemId } = movingYardItem;
    movingYardItem = null;
    run({ type: 'moveYardItem', itemId, position });
  };

  /** Where an outdoor point lands: on a nearby yard point or house corner, else the 1 ft grid, and with Shift locked to 45° from the last corner. */
  const outdoorPoint = (event: Exclude<ToolEvent, { type: 'click' }>, from: Vec2 | null, drawn: readonly Vec2[] = shape?.corners ?? []): Vec2 =>
    snapOutdoorPoint(event.point, {
      anchors: [...outdoorAnchors(activePlan().levels, activePlan().yard), ...drawn],
      from,
      lock45: event.shift === true,
    });

  /** Adds the surface the shape's corners make and ends the shape. Does nothing, keeping the shape, when they enclose nothing. */
  const closeShape = () => {
    const material = picked.surface;
    if (!shape || !material) return;
    const geometry = surfaceKind === 'path' ? pathGeometry(shape.corners, pathWidth) : shapeGeometry(shape.corners);
    if (!geometry) return;
    shape = null;
    run({ type: 'addSurface', geometry, material });
  };

  /**
   * The Surface tool. Dragging out a rectangle makes a surface at once. A
   * press and release in one spot places a corner instead, and the next
   * clicks place more, until the first corner is clicked again (or Enter).
   */
  const surfaceEvent = (event: Exclude<ToolEvent, { type: 'click' }>) => {
    const last = shape?.corners[shape.corners.length - 1] ?? null;
    const point = outdoorPoint(event, last);
    const path = surfaceKind === 'path';
    if (shape) {
      if (event.type === 'pointerMove') shape = { ...shape, cursor: point };
      else if (event.type === 'pointerUp') {
        const [first, ...rest] = shape.corners;
        const again = point.x === last!.x && point.y === last!.y;
        // A path ends on its last point clicked again; a shape on its first.
        if (path && again && rest.length >= 1) closeShape();
        else if (!path && rest.length >= 2 && first && point.x === first.x && point.y === first.y) closeShape();
        else if (!again) shape = { corners: [...shape.corners, point], cursor: point };
      }
      return;
    }
    // A path is clicked out point by point; there is no rectangle to drag.
    if (path) {
      if (event.type === 'pointerUp') shape = { corners: [point], cursor: point };
      return;
    }
    switch (event.type) {
      case 'pointerDown':
        drag = { from: point, to: point };
        break;
      case 'pointerMove':
        if (drag && (drag.to.x !== point.x || drag.to.y !== point.y)) drag = { ...drag, to: point };
        break;
      case 'pointerUp': {
        if (!drag) return;
        const { from } = drag;
        drag = null;
        if (from.x === point.x && from.y === point.y) {
          shape = { corners: [point], cursor: point };
          return;
        }
        const outline = rectangleOutline(from, point);
        const material = picked.surface;
        if (outline && material) run({ type: 'addSurface', geometry: { kind: 'shape', outline }, material });
        break;
      }
    }
  };

  /** Adds the fence the draft's points make, open or closed, and ends the draft. Does nothing, keeping the draft, when there are too few points. */
  const finishFence = (closed: boolean) => {
    if (!fenceDraft || fenceDraft.points.length < (closed ? 3 : 2)) return;
    const { points } = fenceDraft;
    fenceDraft = null;
    run({ type: 'addFence', points, closed, style: fenceStyle });
  };

  /**
   * The Fence tool: each click places a point, so a fence runs around
   * corners. Clicking the first point again closes it into a loop; clicking
   * the last point again (a double click) or Enter ends it open. Clicking on
   * another fence's point starts or ends on it, and both keep their styles.
   */
  const fenceEvent = (event: Exclude<ToolEvent, { type: 'click' }>) => {
    const draft = fenceDraft;
    const point = outdoorPoint(event, draft?.points.at(-1) ?? null, draft?.points ?? []);
    if (!draft) {
      if (event.type === 'pointerUp') fenceDraft = { points: [point], cursor: point };
      return;
    }
    if (event.type === 'pointerMove') {
      fenceDraft = { ...draft, cursor: point };
    } else if (event.type === 'pointerUp') {
      const first = draft.points[0]!;
      const last = draft.points[draft.points.length - 1]!;
      if (point.x === last.x && point.y === last.y) finishFence(false);
      else if (point.x === first.x && point.y === first.y) {
        if (draft.points.length >= 3) finishFence(true);
      } else fenceDraft = { points: [...draft.points, point], cursor: point };
    }
  };

  /** The run a click on the post at a fence point selects: the one that starts there (the last one for the last point of an open fence). */
  const selectionAtFencePoint = (fence: Fence, index: number): Selection => ({
    kind: 'fence',
    id: fence.id,
    segment: Math.min(index, fenceSegments(fence).length - 1),
  });

  /** Dragging a fence point with the Select tool: it lands on the outdoor grid or a nearby point, and takes fence points shared with it along. */
  const moveFencePointEvent = (event: Exclude<ToolEvent, { type: 'click' }>) => {
    if (event.type === 'pointerDown') {
      const target = event.target;
      if (target?.kind !== 'fencePoint' || !yardSelectable()) return;
      const fence = activePlan().yard.fences.find((f) => f.id === target.fenceId);
      const at = fence?.points[target.index];
      if (!fence || !at) return;
      movingFencePoint = { at, to: at };
      commit({ ...state, selection: selectionAtFencePoint(fence, target.index) });
      return;
    }
    if (!movingFencePoint) return;
    const { at } = movingFencePoint;
    const anchors = outdoorAnchors(activePlan().levels, activePlan().yard).filter((a) => a.x !== at.x || a.y !== at.y);
    const to = snapOutdoorPoint(event.point, { anchors });
    if (event.type === 'pointerMove') {
      movingFencePoint = { at, to };
      return;
    }
    movingFencePoint = null;
    run({ type: 'moveFencePoint', from: at, to });
  };

  const toolEvent = (event: ToolEvent) => {
    // Only the click that ends the dropping press is swallowed; the next press clears it.
    const swallowClick = dropClickPending;
    if (event.type === 'click' || event.type === 'pointerDown') dropClickPending = false;
    if (event.type === 'click') {
      if (swallowClick) return;
      if (activeTool === 'select') {
        if (commit({ ...state, selection: selectionOf(event.target, yardSelectable(), activePlan().yard) })) notify();
        return;
      }
      const target = event.target;
      if (activeTool === 'paint' && picked.paint && target.kind === 'wall') {
        const face = { wallId: target.wallId, side: target.face };
        const accent = justThisWall || event.modifier === true;
        // Siding covers an outside face, so painting it would change nothing you can see.
        const level = activeLevels(state.project).find((l) => l.walls.some((w) => w.id === face.wallId));
        if (level && isOutsideFace(level, face)) return;
        if (run({ type: accent ? 'paintWall' : 'paintRoom', face, paint: picked.paint })) notify();
      }
      if (activeTool === 'siding' && picked.siding && target.kind === 'wall') {
        const face = { wallId: target.wallId, side: target.face };
        const level = activeLevels(state.project).find((l) => l.walls.some((w) => w.id === face.wallId));
        const one = justThisWall || event.modifier === true;
        const command: Command | null = !level
          ? null
          : one
            ? { type: 'sideWall', face, siding: picked.siding }
            : isOutsideFace(level, face)
              ? { type: 'sideLevel', levelId: level.id, siding: picked.siding }
              : null;
        if (command && run(command)) notify();
      }
      if (activeTool === 'backsplash' && picked.backsplash && target.kind === 'wall') {
        const face = { wallId: target.wallId, side: target.face };
        const level = activeLevels(state.project).find((l) => l.walls.some((w) => w.id === face.wallId));
        const one = justThisWall || event.modifier === true;
        const command: Command | null = !level
          ? null
          : one
            ? { type: 'backsplashWall', face, backsplash: picked.backsplash }
            : { type: 'backsplashLevel', levelId: level.id, backsplash: picked.backsplash };
        if (command && run(command)) notify();
      }
      if (activeTool === 'floor' && picked.floor && target.kind === 'room') {
        if (run({ type: 'setFloor', roomId: target.roomId, floor: picked.floor })) notify();
      }
      // Decking goes on decks only: on the boards, or, on the railing, as the railing's own color.
      if (activeTool === 'floor' && picked.floor && target.kind === 'deck') {
        if (run({ type: 'setDeckDecking', deckId: target.deckId, decking: picked.floor })) notify();
      }
      if (activeTool === 'floor' && picked.floor && target.kind === 'deckEdge') {
        if (run({ type: 'setDeckRailing', deckId: target.deckId, railing: picked.floor })) notify();
      }
      return;
    }
    // The swatch tools act only on clicks; the Surface tool also draws.
    if (activeTool in SWATCH_TOOLS && activeTool !== 'surface') return;
    if (activeTool === 'place') {
      placeEvent(event);
      notify();
      return;
    }
    if (activeTool === 'select') {
      // A press on an item or opening drags it; a press on the selected wall drags the wall.
      if (moving || (event.type === 'pointerDown' && event.target?.kind === 'item')) {
        selectEvent(event);
        notify();
      } else if (movingOpening || (event.type === 'pointerDown' && event.target?.kind === 'opening')) {
        moveOpeningEvent(event);
        notify();
      } else if (movingDeck || (event.type === 'pointerDown' && event.target?.kind === 'deck')) {
        moveDeckEvent(event);
        notify();
      } else if (movingSteps || (event.type === 'pointerDown' && event.target?.kind === 'deckSteps')) {
        moveStepsEvent(event);
        notify();
      } else if (movingSurface || (event.type === 'pointerDown' && event.target?.kind === 'surface')) {
        moveSurfaceEvent(event);
        notify();
      } else if (movingYardItem || (event.type === 'pointerDown' && event.target?.kind === 'yardItem')) {
        moveYardItemEvent(event);
        notify();
      } else if (movingGate || (event.type === 'pointerDown' && event.target?.kind === 'fenceOpening')) {
        moveGateEvent(event);
        notify();
      } else if (movingFencePoint || (event.type === 'pointerDown' && event.target?.kind === 'fencePoint')) {
        moveFencePointEvent(event);
        notify();
      } else {
        dragSelectedWall(event);
      }
      return;
    }
    if (activeTool === 'steps') {
      stepsEvent(event);
      notify();
      return;
    }
    if (activeTool === 'terrain') {
      terrainEvent(event);
      notify();
      return;
    }
    if (activeTool === 'surface' && !query.yardShown()) {
      shape = null;
      return;
    }
    if (activeTool === 'surface') {
      surfaceEvent(event);
      notify();
      return;
    }
    if (activeTool === 'fence' && !query.yardShown()) {
      fenceDraft = null;
      return;
    }
    if (activeTool === 'fence') {
      fenceEvent(event);
      notify();
      return;
    }
    const point =
      activeTool === 'wall'
        ? snapWallPoint(query.currentLevel(), drag?.from ?? null, event.point)
        : snapToGrid(event.point);
    switch (event.type) {
      case 'pointerDown':
        drag = { from: point, to: point };
        break;
      case 'pointerMove':
        if (!drag) return;
        if (drag.to.x === point.x && drag.to.y === point.y) return;
        drag = { ...drag, to: point };
        break;
      case 'pointerUp': {
        if (!drag) return;
        const { from } = drag;
        drag = null;
        const levelId = query.currentLevel().id;
        run(
          activeTool === 'room'
            ? { type: 'addRoom', levelId, from, to: point }
            : activeTool === 'deck'
              ? { type: 'addDeck', levelId, from, to: point }
              : { type: 'addWall', levelId, from, to: point },
        );
        break;
      }
    }
    notify();
  };

  /**
   * Sculpting with the Terrain tool: the stroke shows as the pointer drags
   * and is one undo step, committed when it is released.
   */
  const terrainEvent = (event: Exclude<ToolEvent, { type: 'click' }>) => {
    if (!query.yardShown()) return;
    const extent = terrainExtent(state.project.site);
    switch (event.type) {
      case 'pointerDown':
        brushHover = event.point;
        stroke = { path: [event.point], state: startStroke(activePlan().yard.terrain, terrainBrush, brushSize, extent, event.point) };
        break;
      case 'pointerMove':
        brushHover = event.point;
        if (stroke) stroke = { path: [...stroke.path, event.point], state: extendStroke(stroke.state, event.point) };
        break;
      case 'pointerUp': {
        if (!stroke) return;
        const path = [...stroke.path, event.point];
        const brush = stroke.state.brush;
        stroke = null;
        run({ type: 'brushTerrain', brush, size: brushSize, path });
        break;
      }
    }
  };

  /** Slides the selected wall sideways with the pointer, in grid steps, previewing until release. */
  const dragSelectedWall = (event: Exclude<ToolEvent, { type: 'click' }>) => {
    if (event.type === 'pointerDown') {
      const selection = state.selection;
      const target = event.target;
      if (target?.kind !== 'wall' || selection?.kind !== 'wall' || selection.id !== target.wallId) return;
      wallDrag = { wallId: target.wallId, from: event.point };
      sizeEdit = null;
      preview = null;
      notify();
      return;
    }
    if (!wallDrag) return;
    if (event.type === 'pointerUp') {
      const project = preview?.project;
      wallDrag = null;
      preview = null;
      if (project) commit({ ...state, project });
      notify();
      return;
    }
    // Measured against the wall as it was when the drag began.
    const level = currentLevelOf(state.project, state.currentLevelId);
    const wall = level.walls.find((w) => w.id === wallDrag?.wallId);
    if (!wall) return;
    const normal = wallNormal(level, wall.id);
    const along = snapLength((event.point.x - wallDrag.from.x) * normal.x + (event.point.y - wallDrag.from.y) * normal.y);
    if (along === 0) {
      if (!preview) return;
      preview = null;
    } else {
      const move = moveWalls(level, [wall.id], { x: normal.x * along + 0, y: normal.y * along + 0 }, newId);
      if (!move) return; // Stay at the last place the wall fit.
      preview = { project: editWalls(state.project, level.id, newId, () => move.level), movingWalls: move.moved };
    }
    notify();
  };

  const typeCeilingHeight = (text: string) => {
    sizeEdit = { field: 'ceilingHeight', text, error: null };
    preview = null;
    const feet = parseLength(text);
    const levelId = currentLevelOf(state.project, state.currentLevelId).id;
    const next = feet === null ? null : applyCommand(state, { type: 'setCeilingHeight', levelId, height: feet }, newId);
    if (feet === null) sizeEdit.error = NOT_A_SIZE;
    else if (next === state) sizeEdit.error = SIZE_DOES_NOT_FIT;
    else if (next) preview = { project: next.project, movingWalls: [] };
    notify();
  };

  const typeStairWidth = (text: string) => {
    const selection = state.selection;
    if (selection?.kind !== 'item') return;
    sizeEdit = { field: 'stairWidth', text, error: null };
    preview = null;
    const feet = parseLength(text);
    const next = feet === null ? null : applyCommand(state, { type: 'setStairWidth', itemId: selection.id, width: feet }, newId);
    if (feet === null) sizeEdit.error = NOT_A_SIZE;
    else if (next === state && !(feet >= MIN_STAIR_WIDTH && feet <= MAX_STAIR_WIDTH)) sizeEdit.error = SIZE_DOES_NOT_FIT;
    else if (next && next !== state) preview = { project: next.project, movingWalls: [] };
    notify();
  };

  const typeItemWidth = (text: string) => {
    const selection = state.selection;
    if (selection?.kind !== 'item' || !catalogEntry(levelItem(selection.id)?.catalogId ?? '')?.widths) return;
    sizeEdit = { field: 'itemWidth', text, error: null };
    preview = null;
    const feet = parseLength(text);
    const next = feet === null ? null : applyCommand(state, { type: 'setItemSize', itemId: selection.id, width: feet }, newId);
    if (feet === null) sizeEdit.error = NOT_A_SIZE;
    else if (next && next !== state) preview = { project: next.project, movingWalls: [] };
    notify();
  };

  /** Typing a fence's height, or the length of its selected run. */
  const typeFenceSize = (field: 'fenceLength' | 'fenceHeight', text: string) => {
    const selection = state.selection;
    if (selection?.kind !== 'fence') return;
    const fence = activePlan().yard.fences.find((f) => f.id === selection.id);
    const segment = fence && fenceSegments(fence)[selection.segment];
    if (!fence || !segment) return;
    sizeEdit = { field, text, error: null };
    preview = null;
    const feet = parseLength(text);
    const current = field === 'fenceLength' ? segment.length : fence.height;
    if (feet === null) {
      sizeEdit.error = NOT_A_SIZE;
    } else if (Math.abs(feet - current) > 1e-6) {
      const next = applyCommand(
        state,
        field === 'fenceLength'
          ? { type: 'setFenceSegmentLength', fenceId: fence.id, segment: selection.segment, length: feet }
          : { type: 'setFenceHeight', fenceId: fence.id, height: feet },
        newId,
      );
      if (next === state) sizeEdit.error = SIZE_DOES_NOT_FIT;
      else preview = { project: next.project, movingWalls: [] };
    }
    notify();
  };

  /** Typing the width of the selected gate or gap. */
  const typeGateWidth = (text: string) => {
    const selection = state.selection;
    if (selection?.kind !== 'fenceOpening') return;
    const opening = fenceOfOpening(activePlan().yard, selection.id)?.openings?.find((o) => o.id === selection.id);
    if (!opening) return;
    sizeEdit = { field: 'fenceOpeningWidth', text, error: null };
    preview = null;
    const feet = parseLength(text);
    if (feet === null) {
      sizeEdit.error = NOT_A_SIZE;
    } else if (Math.abs(feet - opening.width) > 1e-6) {
      const next = resizeFenceOpening(activePlan().yard, opening.id, feet);
      if (next) preview = { project: editYard(state.project, () => next), movingWalls: [] };
      else sizeEdit.error = SIZE_DOES_NOT_FIT;
    }
    notify();
  };

  const typePathWidth = (text: string) => {
    const selection = state.selection;
    if (selection?.kind !== 'surface' || !isPath(activePlan().yard, selection.id)) return;
    sizeEdit = { field: 'pathWidth', text, error: null };
    preview = null;
    const feet = parseLength(text);
    const next = feet === null ? null : applyCommand(state, { type: 'setPathWidth', surfaceId: selection.id, width: feet }, newId);
    if (feet === null) sizeEdit.error = NOT_A_SIZE;
    else if (next === state && !(feet >= MIN_PATH_WIDTH && feet <= MAX_PATH_WIDTH)) sizeEdit.error = SIZE_DOES_NOT_FIT;
    else if (next && next !== state) preview = { project: next.project, movingWalls: [] };
    notify();
  };

  /** A tree's canopy width or height, or a raised bed's width or length. */
  const typeYardItemSize = (field: keyof typeof YARD_SIZE_FIELDS, text: string) => {
    const selection = state.selection;
    if (selection?.kind !== 'yardItem') return;
    const item = activePlan().yard.items.find((i) => i.id === selection.id);
    const { size, kind, max } = YARD_SIZE_FIELDS[field];
    if (!item || catalogEntry(item.catalogId)?.yardKind !== kind) return;
    sizeEdit = { field, text, error: null };
    preview = null;
    const feet = parseLength(text);
    if (feet === null) sizeEdit.error = NOT_A_SIZE;
    else if (!fitsYardItem(feet, max)) sizeEdit.error = SIZE_DOES_NOT_FIT;
    else {
      const next = applyCommand(state, { type: 'setYardItemSize', itemId: item.id, [size]: feet }, newId);
      if (next !== state) preview = { project: next.project, movingWalls: [] };
    }
    notify();
  };

  /** A selected deck rectangle's width (along x) or length (along y). */
  const typeDeckSize = (field: 'deckWidth' | 'deckLength', text: string) => {
    const selection = state.selection;
    if (selection?.kind !== 'deck') return;
    sizeEdit = { field, text, error: null };
    preview = null;
    const feet = parseLength(text);
    if (feet === null) sizeEdit.error = NOT_A_SIZE;
    else if (!fitsDeckSide(feet)) sizeEdit.error = SIZE_DOES_NOT_FIT;
    else {
      const command: Command = { type: 'setDeckRectSize', rectId: selection.rectId, [field === 'deckWidth' ? 'width' : 'length']: feet };
      const next = applyCommand(state, command, newId);
      if (next !== state) preview = { project: next.project, movingWalls: [] };
    }
    notify();
  };

  /** A selected deck's steps' width. */
  const typeStepsWidth = (text: string) => {
    const selection = state.selection;
    if (selection?.kind !== 'deckSteps') return;
    sizeEdit = { field: 'deckStepsWidth', text, error: null };
    preview = null;
    const feet = parseLength(text);
    if (feet === null) sizeEdit.error = NOT_A_SIZE;
    else {
      const next = applyCommand(state, { type: 'setDeckStepsWidth', stepsId: selection.id, width: feet }, newId);
      if (next === state) sizeEdit.error = SIZE_DOES_NOT_FIT;
      else preview = { project: next.project, movingWalls: [] };
    }
    notify();
  };

  const typeSize = (field: SizeField, text: string) => {
    if (field === 'deckStepsWidth') return typeStepsWidth(text);
    if (field === 'deckWidth' || field === 'deckLength') return typeDeckSize(field, text);
    if (field === 'fenceLength' || field === 'fenceHeight') return typeFenceSize(field, text);
    if (field === 'fenceOpeningWidth') return typeGateWidth(text);
    if (field === 'pathWidth') return typePathWidth(text);
    if (field === 'ceilingHeight') return typeCeilingHeight(text);
    if (isYardSizeField(field)) return typeYardItemSize(field, text);
    if (field === 'stairWidth') return typeStairWidth(text);
    if (field === 'itemWidth') return typeItemWidth(text);
    const selection = state.selection;
    if (!selection || SIZE_FIELD_KIND[field] !== selection.kind) return;
    sizeEdit = { field, text, error: null };
    preview = null;
    const feet = parseLength(text);
    if (feet === null) {
      sizeEdit.error = NOT_A_SIZE;
    } else {
      const level = currentLevelOf(state.project, state.currentLevelId);
      const change = resize(level, selection.id, field, feet, newId);
      if (change && field.startsWith('opening')) {
        preview = { project: editLevel(state.project, level.id, () => change.level), movingWalls: [] };
      } else if (change) {
        preview = {
          project: editWalls(state.project, level.id, newId, () => change.level),
          movingWalls: change.moved,
        };
      } else {
        sizeEdit.error = SIZE_DOES_NOT_FIT;
      }
    }
    notify();
  };

  const restore = (snapshot: Project) => {
    sizeEdit = null;
    preview = null;
    wallDrag = null;
    // The export time belongs to the file on disk, not to the edit history.
    const { lastExportedAt } = state.project;
    const { lastExportedAt: _, ...rest } = snapshot;
    const project: Project = lastExportedAt === undefined ? rest : { ...rest, lastExportedAt };
    state = { ...state, project };
    // Drop a selection that the undo or redo took away.
    if (state.selection && !query.selection()) state = { ...state, selection: null };
    drag = null;
    shape = null;
    fenceDraft = null;
    movingFencePoint = null;
    placingGate = null;
    movingGate = null;
    moving = null;
    movingOpening = null;
    movingSurface = null;
    movingDeck = null;
    movingSteps = null;
    stroke = null;
    movingYardItem = null;
    notify();
  };

  /** Whether the current mode has this tool. */
  const inMode = (tool: ToolName): boolean => MODE_TOOLS[mode].includes(tool);

  /** Switches tools, dropping anything half done. Returns whether the tool changed. */
  const switchTool = (tool: ToolName): boolean => {
    if (tool === activeTool) return false;
    // Leaving the Fence tool keeps a fence that has at least two points.
    finishFence(false);
    activeTool = tool;
    drag = null;
    shape = null;
    fenceDraft = null;
    movingFencePoint = null;
    placingGate = null;
    movingGate = null;
    placing = null;
    moving = null;
    placingOpening = null;
    movingOpening = null;
    movingSurface = null;
    movingDeck = null;
    movingSteps = null;
    stroke = null;
    movingYardItem = null;
    wallDrag = null;
    sizeEdit = null;
    preview = null;
    if (tool !== 'select') state = { ...state, selection: null };
    return true;
  };

  return {
    query,
    dispatch(command) {
      if (run(command)) notify();
    },
    setMode(next) {
      // Choosing a tab always starts from Select, even the tab the user is already in.
      const changed = switchTool('select') || next !== mode;
      mode = next;
      // Yard things can't stay selected once the Yard tab is left.
      if (next !== 'yard' && (state.selection?.kind === 'surface' || state.selection?.kind === 'yardItem' || state.selection?.kind === 'fence' || state.selection?.kind === 'fenceOpening')) {
        state = { ...state, selection: null };
      }
      if (changed) notify();
    },
    selectTool(tool) {
      if (!inMode(tool)) return;
      if (switchTool(tool)) notify();
    },
    pickSwatch(swatchId) {
      const set = swatchSetOf(swatchId);
      const tool = set && set.id in SWATCH_TOOLS ? SWATCH_TOOLS[set.id as keyof typeof SWATCH_TOOLS] : null;
      if (!tool || !inMode(tool)) return;
      picked = { ...picked, [tool]: swatchId };
      switchTool(tool);
      notify();
    },
    setSurfaceKind(kind) {
      if (kind === surfaceKind) return;
      surfaceKind = kind;
      drag = null;
      shape = null;
      notify();
    },
    setPathWidth(feet) {
      if (!(feet >= MIN_PATH_WIDTH && feet <= MAX_PATH_WIDTH) || feet === pathWidth) return;
      pathWidth = feet;
      notify();
    },
    setJustThisWall(on) {
      if (on === justThisWall) return;
      justThisWall = on;
      notify();
    },
    setTerrainBrush(brush) {
      if (!BRUSH_KINDS.includes(brush) || brush === terrainBrush) return;
      terrainBrush = brush;
      notify();
    },
    setBrushSize(feet) {
      const size = clampBrushSize(feet);
      if (!Number.isFinite(size) || size === brushSize) return;
      brushSize = size;
      notify();
    },
    setSatelliteShown(on) {
      if (on === satelliteShown || query.groundImage() === null) return;
      satelliteShown = on;
      notify();
    },
    pickFenceStyle(style) {
      if (!inMode('fence') || !(style in FENCE_STYLES)) return;
      const last = fenceDraft?.points.at(-1);
      if (activeTool === 'fence' && style !== fenceStyle && last && fenceDraft!.points.length >= 2) {
        // A change of style partway along: the fence so far ends here, and the next one starts on its end point.
        finishFence(false);
        fenceDraft = { points: [last], cursor: last };
      }
      fenceStyle = style;
      switchTool('fence');
      notify();
    },
    pickItem(catalogId) {
      const isOpening = openingEntry(catalogId) !== undefined;
      const isGate = fenceOpeningEntry(catalogId) !== undefined;
      if (!isOpening && !isGate && !catalogEntry(catalogId)) return;
      if (modeOfItem(catalogId) !== mode) return;
      if (catalogId === STAIRS_ID && !query.canPlaceStairs()) return;
      activeTool = 'place';
      drag = null;
      shape = null;
      fenceDraft = null;
      movingFencePoint = null;
      placingGate = null;
      movingGate = null;
      moving = null;
      movingOpening = null;
      movingSurface = null;
      movingDeck = null;
      movingSteps = null;
    movingSteps = null;
      stroke = null;
      movingYardItem = null;
      wallDrag = null;
      sizeEdit = null;
      preview = null;
      placing = isOpening || isGate ? null : { catalogId, rotationDeg: 0, point: null, landing: null };
      placingGate = isGate ? { style: catalogId as FenceOpeningStyle, spot: null } : null;
      placingOpening = isOpening ? { style: catalogId, spot: null } : null;
      state = { ...state, selection: null };
      notify();
    },
    rotate(byDeg) {
      if (placing && isSink(placing.catalogId)) return; // A sink turns with its sink base.
      if (placing) {
        const turn = placing.catalogId === STAIRS_ID ? quarterTurns(byDeg) : byDeg;
        const rotationDeg = normalizeRotation(placing.rotationDeg + turn);
        const landed = placing.point && landing(placing.catalogId, null, rotationDeg, placing.point);
        placing = { ...placing, rotationDeg, landing: landed };
        notify();
        return;
      }
      if (moving || movingYardItem) return;
      const selection = state.selection;
      if (selection?.kind === 'yardItem') {
        if (run({ type: 'rotateYardItem', itemId: selection.id, byDeg })) notify();
        return;
      }
      if (selection?.kind !== 'item') return;
      if (run({ type: 'rotateItem', itemId: selection.id, byDeg })) notify();
    },
    toolEvent,
    typeValue(text) {
      if (commit(applyTypedValue(state, text))) notify();
    },
    typeSize,
    commitSize() {
      // With no size being typed, Enter ends the fence being drawn, open.
      if (!sizeEdit && fenceDraft) {
        finishFence(false);
        notify();
        return;
      }
      // With no size being typed, Enter closes the shape being drawn.
      if (!sizeEdit && shape) {
        closeShape();
        notify();
        return;
      }
      if (!sizeEdit) return;
      if (!preview) return; // Leave the message up until the text is fixed.
      const project = preview.project;
      preview = null;
      sizeEdit = null;
      commit({ ...state, project });
      notify();
    },
    cancelSize() {
      // With no size being typed, Escape drops the fence being drawn.
      if (!sizeEdit && !preview && fenceDraft) {
        fenceDraft = null;
        notify();
        return;
      }
      // With no size being typed, Escape drops the shape being drawn.
      if (!sizeEdit && !preview && shape) {
        shape = null;
        notify();
        return;
      }
      if (!sizeEdit && !preview) return;
      sizeEdit = null;
      preview = null;
      notify();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    undo() {
      const previous = past.at(-1);
      if (!previous) return;
      past = past.slice(0, -1);
      future = [state.project, ...future];
      restore(previous);
    },
    redo() {
      const next = future[0];
      if (!next) return;
      future = future.slice(1);
      past = [...past, state.project];
      restore(next);
    },
    markExported(at) {
      if (state.project.lastExportedAt === at) return;
      state = { ...state, project: { ...state.project, lastExportedAt: at } };
      if (preview) preview = { ...preview, project: { ...preview.project, lastExportedAt: at } };
      notify();
    },
    replaceProject(project) {
      state = { project, setup: null, selection: null, currentLevelId: null };
      activeTool = 'select';
      placing = null;
      placingOpening = null;
      moving = null;
      movingOpening = null;
      movingSurface = null;
      movingDeck = null;
      movingSteps = null;
    movingSteps = null;
      movingFencePoint = null;
      placingGate = null;
      movingGate = null;
      fenceDraft = null;
      stroke = null;
      movingYardItem = null;
      sinkTarget = null;
      dropClickPending = false;
      sizeEdit = null;
      preview = null;
      wallDrag = null;
      past = [];
      future = [];
      drag = null;
      shape = null;
      satelliteShown = true;
      notify();
    },
  };
}

/**
 * Switching plans only changes what is shown, so undo skips it. Undo and
 * redo restore the plan that was showing when the change was made.
 */
function isRecorded(command: Command): boolean {
  return command.type !== 'switchPlan' && command.type !== 'switchToNextPlan';
}

/** Returns the next state, or the same object when nothing changes. */
function applyCommand(state: State, command: Command, newId: IdGenerator): State {
  const { project, setup } = state;
  const withProject = (next: Project): State => (next === project ? state : { ...state, project: next });
  switch (command.type) {
    case 'renamePlan': {
      const name = command.name.trim();
      if (!name) return state;
      return withProject({
        ...project,
        plans: project.plans.map((p) => (p.id === command.planId ? { ...p, name } : p)),
      });
    }
    case 'renameRoom': {
      const name = command.name.trim();
      if (!name) return state;
      return withProject(
        mapLevels(project, (level) =>
          level.rooms.some((r) => r.id === command.roomId)
            ? { ...level, rooms: level.rooms.map((r) => (r.id === command.roomId ? { ...r, name } : r)) }
            : level,
        ),
      );
    }
    case 'addDeck': {
      const rect = newDeckRect(command.rectId ?? newId(), command.from, command.to);
      if (!rect) return state;
      return withProject(editLevel(project, command.levelId, (level) => ({ ...level, decks: addDeckRect(level.decks, rect, newId) })));
    }
    case 'moveDeck':
      return withProject(editDecks(project, (decks) => moveDeck(decks, command.deckId, command.by, newId), command.deckId));
    case 'setDeckRectSize': {
      const { rectId, width, length } = command;
      return withProject(editDecks(project, (decks) => resizeDeckRect(decks, rectId, { width, length }, newId), rectId));
    }
    case 'deleteDeck':
      return withProject(editDecks(project, (decks) => removeDeck(decks, command.deckId), command.deckId));
    case 'addDeckSteps': {
      const level = levelWith(project, (l) => l.decks.some((d) => d.id === command.deckId));
      const deck = level?.decks.find((d) => d.id === command.deckId);
      if (!level || !deck) return state;
      const edge = deckEdgesOf(level, deck).find((e) => e.id === command.edgeId);
      const width = command.width ?? DEFAULT_STEPS_WIDTH;
      const offset = edge && !edge.againstWall && fitsStepsWidth(width) ? fitOffset(edge, command.offset, width) : null;
      if (!edge || offset === null || crowds(edge, deck.steps ?? [], offset - width / 2, offset + width / 2)) return state;
      const steps = stepsAtOffset(edge, offset, width, command.stepsId ?? newId());
      return withProject(editSteps(project, deck.id, () => [...(deck.steps ?? []), steps]));
    }
    case 'moveDeckSteps': {
      const found = findSteps(project, command.stepsId);
      const offset = found && fitOffset(found.edge, command.offset, found.steps.width);
      if (!found || offset === null || offset === found.offset) return state;
      const { edge, steps, deck } = found;
      if (crowds(edge, others(deck, steps), offset - steps.width / 2, offset + steps.width / 2)) return state;
      return withProject(editSteps(project, deck.id, (all) => all.map((s) => (s === steps ? stepsAtOffset(edge, offset, steps.width, steps.id) : s))));
    }
    case 'setDeckStepsWidth': {
      const found = findSteps(project, command.stepsId);
      if (!found || !fitsStepsWidth(command.width) || command.width === found.steps.width) return state;
      const { edge, steps, deck } = found;
      const offset = keepOnEdge(edge, found.offset, command.width);
      if (offset === null || crowds(edge, others(deck, steps), offset - command.width / 2, offset + command.width / 2)) return state;
      return withProject(editSteps(project, deck.id, (all) => all.map((s) => (s === steps ? stepsAtOffset(edge, offset, command.width, steps.id) : s))));
    }
    case 'deleteDeckSteps': {
      const found = findSteps(project, command.stepsId);
      if (!found) return state;
      return withProject(editSteps(project, found.deck.id, (all) => all.filter((s) => s !== found.steps)));
    }
    case 'deleteDeckRect':
      return withProject(editDecks(project, (decks) => removeDeckRect(decks, command.rectId, newId), command.rectId));
    case 'setDeckDecking':
      return withProject(editDecks(project, (decks) => setDecking(decks, command.deckId, command.decking), command.deckId));
    case 'setDeckRailing':
      return withProject(editDecks(project, (decks) => setRailing(decks, command.deckId, command.railing), command.deckId));
    case 'setDeckEdgeRailing': {
      const level = levelWith(project, (l) => l.decks.some((d) => d.id === command.deckId));
      if (!level) return state;
      return withProject(
        editLevel(project, level.id, (l) => {
          const decks = setEdgeRailing(l, command.deckId, command.edgeId, command.on);
          return decks === l.decks ? l : { ...l, decks };
        }),
      );
    }
    case 'deleteWall': {
      const level = levelWith(project, (l) => l.walls.some((w) => w.id === command.wallId));
      if (!level) return state;
      return withProject(
        editWalls(project, level.id, newId, (l) => removeWalls(l, new Set([command.wallId]))),
      );
    }
    case 'deleteRoom': {
      const level = levelWith(project, (l) => l.rooms.some((r) => r.id === command.roomId));
      const room = level?.rooms.find((r) => r.id === command.roomId);
      if (!level || !room) return state;
      const shared = new Set(level.rooms.filter((r) => r !== room).flatMap((r) => r.wallIds));
      const own = new Set(room.wallIds.filter((id) => !shared.has(id)));
      return withProject(editWalls(project, level.id, newId, (l) => removeWalls(l, own)));
    }
    case 'deleteSelection': {
      const selection = state.selection;
      if (!selection || selection.kind === 'deckEdge') return state;
      const next = applyCommand(
        state,
        selection.kind === 'wall'
          ? { type: 'deleteWall', wallId: selection.id }
          : selection.kind === 'room'
            ? { type: 'deleteRoom', roomId: selection.id }
            : selection.kind === 'opening'
              ? { type: 'deleteOpening', openingId: selection.id }
              : selection.kind === 'deck'
                ? { type: 'deleteDeckRect', rectId: selection.rectId }
                : selection.kind === 'deckSteps'
                ? { type: 'deleteDeckSteps', stepsId: selection.id }
                : selection.kind === 'surface'
                ? { type: 'deleteSurface', surfaceId: selection.id }
                : selection.kind === 'fenceOpening'
                  ? { type: 'deleteFenceOpening', openingId: selection.id }
                : selection.kind === 'fence'
                  ? { type: 'deleteFence', fenceId: selection.id }
                  : selection.kind === 'yardItem'
                    ? { type: 'deleteYardItem', itemId: selection.id }
                  : { type: 'deleteItem', itemId: selection.id },
        newId,
      );
      return next === state ? state : { ...next, selection: null };
    }
    case 'placeItem': {
      const entry = catalogEntry(command.catalogId);
      // Sinks don't stand on their own: they drop into a sink base (setSink).
      if (!entry || entry.sink) return state;
      const item: Item = {
        id: command.itemId ?? newId(),
        catalogId: entry.id,
        position: { ...command.position },
        rotationDeg: normalizeRotation(command.rotationDeg),
        options: defaultOptions(entry),
      };
      return withProject(editItems(project, command.levelId, (items) => [...items, item]));
    }
    case 'moveItem':
      return withProject(
        editItem(project, command.itemId, (item) => ({
          ...item,
          position: { ...command.position },
          ...(command.rotationDeg === undefined ? {} : { rotationDeg: normalizeRotation(command.rotationDeg) }),
        })),
      );
    case 'rotateItem':
      return withProject(
        editItem(project, command.itemId, (item) => ({
          ...item,
          rotationDeg: normalizeRotation(item.rotationDeg + (isStairs(item) ? quarterTurns(command.byDeg) : command.byDeg)),
        })),
      );
    case 'setStairDirection': {
      const rotationDeg = stairRotation(command.direction);
      return withProject(
        editItem(project, command.itemId, (item) =>
          isStairs(item) && item.rotationDeg !== rotationDeg ? { ...item, rotationDeg } : item,
        ),
      );
    }
    case 'setStairWidth': {
      const { width } = command;
      if (!(width >= MIN_STAIR_WIDTH && width <= MAX_STAIR_WIDTH)) return state;
      return withProject(
        editItem(project, command.itemId, (item) =>
          isStairs(item) && item.size?.width !== width ? { ...item, size: { ...item.size, width } } : item,
        ),
      );
    }
    case 'setItemSize': {
      const { itemId, width, height } = command;
      return withProject(
        editItem(project, itemId, (item) => {
          const entry = catalogEntry(item.catalogId);
          return entry ? resizeItem(item, entry, { width, height }) : item;
        }),
      );
    }
    case 'setRunCountertop': {
      if (swatchSetOf(command.countertop)?.id !== 'countertop') return state;
      return withProject(setRunOption(project, command.itemId, RUN_OPTIONS.countertop, command.countertop));
    }
    case 'setCabinetLook': {
      const { itemId, look } = command;
      const level = activeLevels(project).find((l) => l.items.some((i) => i.id === itemId && isCabinet(i.catalogId)));
      if (!level) return state;
      if (command.justThisCabinet) return withProject(editItemIfChanged(project, itemId, (item) => withOwnLook(item, look)));
      return withProject(
        editLevel(project, level.id, (l) => {
          const kitchen = withKitchenLook(l.kitchen, look);
          return kitchen === l.kitchen ? l : { ...l, kitchen };
        }),
      );
    }
    case 'setItemOption': {
      const { option, choice } = command;
      return withProject(
        editItemIfChanged(project, command.itemId, (item) => {
          const offered = catalogEntry(item.catalogId)?.options.find((o) => o.id === option)?.choices.some((c) => c.id === choice);
          return offered && item.options[option] !== choice ? { ...item, options: { ...item.options, [option]: choice } } : item;
        }),
      );
    }
    case 'setSink': {
      const { itemId, sink } = command;
      if (sink !== null && !isSink(sink)) return state;
      return withProject(editItemIfChanged(project, itemId, (item) => withSink(item, sink)));
    }
    case 'matchKitchen':
      return withProject(editItemIfChanged(project, command.itemId, matchingKitchen));
    case 'setRunSeating': {
      const inches = Math.round(command.inches);
      if (!Number.isFinite(inches) || inches < 0) return state;
      return withProject(setRunOption(project, command.itemId, RUN_OPTIONS.seating, String(inches)));
    }
    case 'deleteItem': {
      const level = activeLevels(project).find((l) => l.items.some((i) => i.id === command.itemId));
      if (!level) return state;
      return withProject(editItems(project, level.id, (items) => items.filter((i) => i.id !== command.itemId)));
    }
    case 'placeOpening': {
      const entry = openingEntry(command.style);
      if (!entry) return state;
      const opening = newOpening(entry, command, command.openingId ?? newId());
      return withProject(editLevel(project, command.levelId, (level) => addOpening(level, opening)));
    }
    case 'moveOpening': {
      const { openingId, wallId, offset } = command;
      return withProject(editOpeningLevel(project, openingId, (level) => moveOpening(level, openingId, { wallId, offset })));
    }
    case 'flipOpening':
      return withProject(
        editOpeningLevel(project, command.openingId, (level) =>
          editOpening(level, command.openingId, (o) => {
            if (!openingEntry(o.style)?.swings) return o;
            const { flip, ...rest } = o;
            return flip ? rest : { ...rest, flip: true };
          }),
        ),
      );
    case 'restyleOpening': {
      const entry = openingEntry(command.style);
      if (!entry) return state;
      return withProject(editOpeningLevel(project, command.openingId, (level) => restyleOpening(level, command.openingId, entry)));
    }
    case 'deleteOpening':
      return withProject(editOpeningLevel(project, command.openingId, (level) => removeOpening(level, command.openingId)));
    case 'addSurface': {
      const { geometry, material } = command;
      if (swatchSetOf(material)?.id !== 'surface' || !validGeometry(geometry)) return state;
      const surface: Surface = { id: command.surfaceId ?? newId(), material, geometry };
      return withProject(editYard(project, (yard) => addSurface(yard, surface)));
    }
    case 'renameSurface':
      return withProject(editYard(project, (yard) => renameSurface(yard, command.surfaceId, command.name)));
    case 'setSurfaceMaterial': {
      if (swatchSetOf(command.material)?.id !== 'surface') return state;
      return withProject(editYard(project, (yard) => setSurfaceMaterial(yard, command.surfaceId, command.material)));
    }
    case 'setPathWidth':
      return withProject(editYard(project, (yard) => setPathWidth(yard, command.surfaceId, command.width)));
    case 'moveSurface':
      return withProject(editYard(project, (yard) => moveSurface(yard, command.surfaceId, command.by)));
    case 'sendSurfaceToBack':
      return withProject(editYard(project, (yard) => sendSurfaceToBack(yard, command.surfaceId)));
    case 'deleteSurface':
      return withProject(editYard(project, (yard) => removeSurface(yard, command.surfaceId)));
    case 'addFence': {
      const { style, height = FENCE_STYLES[style]?.defaultHeight } = command;
      if (!FENCE_STYLES[style] || height === undefined || !(height >= MIN_FENCE_HEIGHT && height <= MAX_FENCE_HEIGHT)) return state;
      const fence: Fence = { id: command.fenceId ?? newId(), style, height, points: command.points.map(({ x, y }) => ({ x, y })), closed: command.closed };
      return withProject(editYard(project, (yard) => addFence(yard, fence)));
    }
    case 'setFenceStyle': {
      if (!FENCE_STYLES[command.style]) return state;
      return withProject(editYard(project, (yard) => setFenceStyle(yard, command.fenceId, command.style)));
    }
    case 'setFenceHeight':
      return withProject(editYard(project, (yard) => setFenceHeight(yard, command.fenceId, command.height)));
    case 'setFenceSegmentLength':
      return withProject(editYard(project, (yard) => setFenceSegmentLength(yard, command.fenceId, command.segment, command.length)));
    case 'moveFencePoint':
      return withProject(editYard(project, (yard) => moveFencePoint(yard, command.from, command.to)));
    case 'deleteFence':
      return withProject(editYard(project, (yard) => removeFence(yard, command.fenceId)));
    case 'placeFenceOpening': {
      const entry = fenceOpeningEntry(command.style);
      if (!entry) return state;
      const opening = newFenceOpening(entry, command, command.openingId ?? newId());
      return withProject(editYard(project, (yard) => addFenceOpening(yard, command.fenceId, opening)));
    }
    case 'moveFenceOpening':
      return withProject(editYard(project, (yard) => moveFenceOpening(yard, command.openingId, { fenceId: command.fenceId, offset: command.offset })));
    case 'deleteFenceOpening':
      return withProject(editYard(project, (yard) => removeFenceOpening(yard, command.openingId)));
    case 'brushTerrain': {
      const extent = terrainExtent(project.site);
      return withProject(
        editYard(project, (yard) => {
          const terrain = brushTerrain(yard.terrain, command.brush, command.size, extent, command.path);
          return terrain === yard.terrain ? yard : { ...yard, terrain };
        }),
      );
    }
    case 'placeYardItem': {
      const entry = catalogEntry(command.catalogId);
      const item = entry && newYardItem(entry, command.itemId ?? newId(), command.position, command.rotationDeg);
      return item ? withProject(editYard(project, (yard) => addYardItem(yard, item))) : state;
    }
    case 'moveYardItem':
      return withProject(editYard(project, (yard) => moveYardItem(yard, command.itemId, command.position)));
    case 'rotateYardItem':
      return withProject(editYard(project, (yard) => rotateYardItem(yard, command.itemId, command.byDeg)));
    case 'setYardItemSize': {
      const { type: _, itemId, ...change } = command;
      return withProject(editYard(project, (yard) => resizeYardItemIn(yard, itemId, change)));
    }
    case 'deleteYardItem':
      return withProject(editYard(project, (yard) => removeYardItem(yard, command.itemId)));
    case 'duplicatePlan':
      return withProject(duplicatePlan(project, command.planId, newId));
    case 'deletePlan':
      return withProject(deletePlan(project, command.planId));
    case 'switchPlan':
      return withProject(switchPlan(project, command.planId));
    case 'switchToNextPlan':
      return withProject(switchPlan(project, nextPlanId(project)));
    case 'renameLevel':
      return withProject(editPlan(project, (plan) => renameLevel(plan, command.levelId, command.name)));
    case 'deleteLevel': {
      const plan = activePlanOf(project);
      const next = editPlan(project, (p) => deleteLevel(p, command.levelId));
      if (next === project) return state;
      const current = currentLevelOf(project, state.currentLevelId).id;
      if (current !== command.levelId) return withProject(next);
      return { ...state, project: next, currentLevelId: levelAfterDelete(plan, current), selection: null };
    }
    case 'setCeilingHeight': {
      let fits = true;
      const next = editPlan(project, (plan) => {
        const changed = setCeilingHeight(plan, command.levelId, command.height);
        if (!changed) fits = false;
        return changed ?? plan;
      });
      return fits ? withProject(next) : state;
    }
    case 'switchLevel': {
      const plan = activePlanOf(project);
      if (!plan.levels.some((l) => l.id === command.levelId)) return state;
      if (currentLevelOf(project, state.currentLevelId).id === command.levelId) return state;
      return { ...state, currentLevelId: command.levelId, selection: null };
    }
    case 'levelUp':
    case 'levelDown': {
      const levels = activePlanOf(project).levels;
      const index = levels.indexOf(currentLevelOf(project, state.currentLevelId));
      const next = levels[index + (command.type === 'levelUp' ? 1 : -1)];
      return next ? applyCommand(state, { type: 'switchLevel', levelId: next.id }, newId) : state;
    }
    case 'addLevel': {
      let levelId: Id = '';
      const next = editPlan(project, (plan) => {
        const added = addLevel(plan, command.where, newId);
        levelId = added.levelId;
        return added.plan;
      });
      return { ...state, project: next, currentLevelId: levelId, selection: null };
    }
    case 'addRoom': {
      const { from, to } = command;
      const tooSmall = (a: number, b: number) => Math.abs(b - a) <= DEFAULT_WALL_THICKNESS;
      if (tooSmall(from.x, to.x) || tooSmall(from.y, to.y)) return state;
      return withProject(
        editWalls(project, command.levelId, newId, (level) => addRectangleWalls(level, from, to, newId)),
      );
    }
    case 'addWall': {
      const { from, to } = command;
      if (Math.hypot(to.x - from.x, to.y - from.y) < MIN_WALL_LENGTH) return state;
      return withProject(editWalls(project, command.levelId, newId, (level) => addWall(level, from, to, newId)));
    }
    case 'paintRoom':
    case 'paintWall': {
      if (swatchSetOf(command.paint)?.id !== 'paint') return state;
      const { face } = command;
      return withProject(
        editActiveLevel(project, (l) => l.walls.some((w) => w.id === face.wallId), (level) => {
          const faces = command.type === 'paintRoom' ? (roomWallFaces(level, face) ?? [face]) : [face];
          return finishWallFaces(level, faces, 'paint', command.paint);
        }),
      );
    }
    case 'sideLevel':
    case 'sideWall': {
      if (swatchSetOf(command.siding)?.id !== 'siding') return state;
      const test =
        command.type === 'sideLevel'
          ? (l: Level) => l.id === command.levelId
          : (l: Level) => l.walls.some((w) => w.id === command.face.wallId);
      return withProject(
        editActiveLevel(project, test, (level) => {
          const { face } = command.type === 'sideWall' ? command : { face: null };
          // A face already showing the siding (perhaps by default) is left as it is.
          const faces = outsideWallFaces(level).filter(
            (f) => f.siding !== command.siding && (!face || (f.wallId === face.wallId && f.side === face.side)),
          );
          return finishWallFaces(level, faces, 'siding', command.siding);
        }),
      );
    }
    case 'backsplashLevel':
    case 'backsplashWall': {
      if (swatchSetOf(command.backsplash)?.id !== 'backsplash') return state;
      const test =
        command.type === 'backsplashLevel'
          ? (l: Level) => l.id === command.levelId
          : (l: Level) => l.walls.some((w) => w.id === command.face.wallId);
      return withProject(
        editActiveLevel(project, test, (level) =>
          finishWallFaces(level, command.type === 'backsplashWall' ? [command.face] : backsplashFaces(level), 'backsplash', command.backsplash),
        ),
      );
    }
    case 'setFloor': {
      const { roomId, floor } = command;
      if (swatchSetOf(floor)?.id !== 'floor') return state;
      return withProject(
        editActiveLevel(project, (l) => l.rooms.some((r) => r.id === roomId), (level) => {
          const room = level.rooms.find((r) => r.id === roomId);
          if (!room || room.floor === floor) return level;
          return { ...level, rooms: level.rooms.map((r) => (r === room ? { ...r, floor } : r)) };
        }),
      );
    }
    case 'openSetup': {
      if (setup) return state;
      return { ...state, setup: startSetup(project.site) };
    }
    case 'cancelSetup': {
      if (!setup) return state;
      return { ...state, setup: null };
    }
    case 'setupImage': {
      if (!setup) return state;
      const size = { width: command.width, height: command.height };
      return { ...state, setup: chooseImage(setup, command.imageId, size) };
    }
    case 'placeScalePoint': {
      if (!setup) return state;
      return { ...state, setup: placeScalePoint(setup, command.point) };
    }
    case 'setupNext': {
      if (!setup || !stepIsDone(setup)) return state;
      if (setup.stepIndex === setup.steps.length - 1) {
        return { ...state, project: finishSetup(project, setup), setup: null };
      }
      return { ...state, setup: { ...setup, stepIndex: setup.stepIndex + 1 } };
    }
    case 'setSetupRotation': {
      if (!setup) return state;
      return { ...state, setup: { ...setup, rotationDeg: normalizeDegrees(command.rotationDeg) } };
    }
    case 'setSetupPlanName': {
      if (!setup) return state;
      return { ...state, setup: { ...setup, planName: command.name } };
    }
    case 'setupBack': {
      if (!setup || setup.stepIndex === 0) return state;
      return { ...state, setup: { ...setup, stepIndex: setup.stepIndex - 1 } };
    }
  }
}

function applyTypedValue(state: State, text: string): State {
  const setup = state.setup;
  if (setup && setup.steps[setup.stepIndex] === 'scale') {
    return { ...state, setup: { ...setup, distanceFeet: parsePlainFeet(text) } };
  }
  return state;
}

/**
 * Sets a size of a wall or room, moving the walls the rule picks: the east
 * wall for a room's width, the south wall for its length, and the east (or
 * south) end of a wall. Null when the size doesn't fit.
 */
function resize(
  level: Level,
  id: Id,
  field: SizeField,
  feet: number,
  newId: IdGenerator,
): WallMove | null {
  if (field === 'wallLength') return setWallLength(level, id, feet, newId);
  if (field === 'openingWidth' || field === 'openingHeight' || field === 'openingSill') {
    const key = field === 'openingWidth' ? 'width' : field === 'openingHeight' ? 'height' : 'sillHeight';
    const next = resizeOpening(level, id, { [key]: feet });
    return next && { level: next, moved: [] };
  }
  const size = roomSize(level, id);
  const room = level.rooms.find((r) => r.id === id);
  if (!size || !room) return null;
  const east = field === 'roomWidth';
  const change = east ? feet - size.width : feet - size.length;
  const side = roomSide(level, room.wallIds, east ? 'east' : 'south');
  return moveWalls(level, side, east ? { x: change, y: 0 } : { x: 0, y: -change }, newId);
}

/** What a click selects. A surface counts only where the yard can be selected, and is otherwise like the ground. */
function selectionOf(target: HitTarget, yardSelectable: boolean, yard: Yard): Selection | null {
  switch (target.kind) {
    case 'wall':
      return { kind: 'wall', id: target.wallId };
    case 'room':
      return { kind: 'room', id: target.roomId };
    case 'item':
      return { kind: 'item', id: target.itemId };
    case 'opening':
      return { kind: 'opening', id: target.openingId };
    case 'deck':
      return { kind: 'deck', id: target.deckId, rectId: target.rectId };
    case 'deckSteps':
      return { kind: 'deckSteps', id: target.stepsId };
    case 'deckEdge':
      return { kind: 'deckEdge', id: target.deckId, edgeId: target.edgeId };
    case 'surface':
      return yardSelectable ? { kind: 'surface', id: target.surfaceId } : null;
    case 'fence':
      return yardSelectable ? { kind: 'fence', id: target.fenceId, segment: target.segment } : null;
    case 'fenceOpening':
      return yardSelectable && yard.fences.some((f) => f.id === target.fenceId) ? { kind: 'fenceOpening', id: target.openingId, fenceId: target.fenceId } : null;
    case 'fencePoint': {
      const fence = yardSelectable ? yard.fences.find((f) => f.id === target.fenceId) : undefined;
      return fence ? { kind: 'fence', id: fence.id, segment: Math.min(target.index, fenceSegments(fence).length - 1) } : null;
    }
    case 'yardItem':
      return yardSelectable ? { kind: 'yardItem', id: target.itemId } : null;
    case 'ground':
      return null;
  }
}

/** The selection as the side panel shows it, or null if it is no longer on the level. */
function selectionView(level: Level, selection: Selection, rise: number, yard: Yard): SelectionView | null {
  if (selection.kind === 'yardItem') {
    const item = yard.items.find((i) => i.id === selection.id);
    const view = item && itemView(item);
    const kind = item && catalogEntry(item.catalogId)?.yardKind;
    if (!view || !kind) return null;
    return {
      kind: 'yardItem',
      id: view.itemId,
      name: view.name,
      shape: kind,
      size: `${formatLength(view.width)} × ${formatLength(view.depth)}`,
      width: formatLength(view.width),
      length: kind === 'bed' ? formatLength(view.depth) : null,
      height: formatLength(view.height),
    };
  }
  if (selection.kind === 'surface') {
    const view = surfaceViews(yard).find((v) => v.surfaceId === selection.id);
    if (!view) return null;
    return {
      kind: 'surface',
      id: view.surfaceId,
      name: view.name,
      material: view.material,
      materialName: view.materialName,
      area: formatArea(view.area),
      label: view.label,
      pathWidth: view.pathWidth === null ? null : formatLength(view.pathWidth),
    };
  }
  if (selection.kind === 'fenceOpening') {
    const fence = fenceOfOpening(yard, selection.id);
    const view = fence && fenceOpeningView(fence, fence.openings!.find((o) => o.id === selection.id)!, yard.terrain);
    if (!view) return null;
    return {
      kind: 'fenceOpening',
      id: view.openingId,
      fenceId: view.fenceId,
      style: view.style,
      name: view.name,
      openingKind: view.kind,
      width: formatLength(view.width),
      height: formatLength(view.height),
    };
  }
  if (selection.kind === 'fence') {
    const fence = yard.fences.find((f) => f.id === selection.id);
    const segment = fence && fenceSegments(fence)[selection.segment];
    if (!fence || !segment) return null;
    return {
      kind: 'fence',
      id: fence.id,
      style: fence.style,
      styleName: FENCE_STYLES[fence.style].name,
      height: formatLength(fence.height),
      closed: fence.closed,
      length: formatLength(fenceLength(fence)),
      segment: { index: segment.index, count: fenceSegments(fence).length, length: formatLength(segment.length) },
    };
  }
  if (selection.kind === 'deck') {
    const deck = level.decks.find((d) => d.id === selection.id);
    const rect = deck?.rects.find((r) => r.id === selection.rectId);
    if (!deck || !rect) return null;
    const [width, length] = [rect.x1 - rect.x0, rect.y1 - rect.y0];
    const [view] = deckViews({ ...level, decks: [deck] }, 0, () => 0);
    return {
      kind: 'deck',
      id: deck.id,
      rectId: rect.id,
      width: formatLength(width),
      length: formatLength(length),
      size: `${formatLength(width)} × ${formatLength(length)}`,
      area: formatArea(view!.area),
      label: view!.label,
      rects: deck.rects.length,
      decking: view!.decking,
      railing: view!.railing,
      railingMatchesDeck: view!.railingMatchesDeck,
    };
  }
  if (selection.kind === 'deckEdge') {
    const deck = level.decks.find((d) => d.id === selection.id);
    const [view] = deck ? deckViews({ ...level, decks: [deck] }, 0, () => 0) : [];
    const edge = view?.edges.find((e) => e.id === selection.edgeId);
    if (!edge) return null;
    return { kind: 'deckEdge', id: selection.id, edgeId: edge.id, length: formatLength(edge.length), railing: edge.railing, againstWall: edge.againstWall };
  }
  if (selection.kind === 'wall') {
    const length = wallLength(level, selection.id);
    return length === null ? null : { kind: 'wall', id: selection.id, size: formatLength(length) };
  }
  if (selection.kind === 'opening') {
    const opening = level.openings.find((o) => o.id === selection.id);
    const view = opening && openingView(level, opening);
    if (!opening || !view) return null;
    return {
      kind: 'opening',
      id: opening.id,
      name: view.name,
      style: opening.style,
      openingKind: view.kind,
      width: formatLength(opening.width),
      height: formatLength(opening.height),
      sillHeight: view.kind === 'window' ? formatLength(opening.sillHeight) : null,
      canFlip: view.swings,
      flip: view.flip,
    };
  }
  if (selection.kind === 'item') {
    const item = level.items.find((i) => i.id === selection.id);
    const view = item && itemView(item, rise);
    const entry = item && catalogEntry(item.catalogId);
    if (!view || !entry) return null;
    const size = `${formatLength(view.width)} × ${formatLength(view.depth)}`;
    const sizes = {
      width: entry.widths ? formatLength(view.width) : null,
      height: view.height,
      heights: entry.heights ?? null,
    };
    if (!view.stairs) return { kind: 'item', id: view.itemId, name: view.name, size, ...sizes };
    const stairs: StairsView = {
      width: formatLength(view.width),
      direction: stairDirection(view.rotationDeg),
      rise: formatLength(view.stairs.rise),
      run: formatLength(view.stairs.run),
      steps: view.stairs.risers,
    };
    return { kind: 'item', id: view.itemId, name: view.name, size, ...sizes, stairs };
  }
  const label = roomLabels(level).find((r) => r.roomId === selection.id);
  if (!label) return null;
  const size = roomSize(level, selection.id);
  return {
    kind: 'room',
    id: label.roomId,
    name: label.name,
    area: formatArea(label.area),
    size: size && { width: formatLength(size.width), length: formatLength(size.length) },
  };
}

function roomPreview(from: Vec2, to: Vec2): RoomToolPreview {
  const inside = (a: number, b: number) => Math.max(0, Math.abs(b - a) - DEFAULT_WALL_THICKNESS);
  const width = inside(from.x, to.x);
  const length = inside(from.y, to.y);
  return { from, to, width, length, label: `${formatLength(width)} × ${formatLength(length)}` };
}

function wallPreview(from: Vec2, to: Vec2): WallToolPreview {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  return { from, to, length, label: formatLength(length) };
}

/** A turn rounded to whole quarter turns, at least one: stairs turn only in 90° steps. */
function quarterTurns(byDeg: number): number {
  if (byDeg === 0) return 0;
  return Math.sign(byDeg) * Math.max(1, Math.round(Math.abs(byDeg) / 90)) * 90;
}

function activePlanOf(project: Project): Plan {
  const plan = project.plans.find((p) => p.id === project.activePlanId);
  if (!plan) throw new Error(`Active plan ${project.activePlanId} not found`);
  return plan;
}

/** The current level of the active plan, or its ground level when the current one isn't there. */
function currentLevelOf(project: Project, currentLevelId: Id | null): Level {
  const plan = activePlanOf(project);
  const level = plan.levels.find((l) => l.id === currentLevelId) ?? plan.levels.find((l) => l.id === plan.groundLevelId);
  if (!level) throw new Error('Ground level of the active plan not found');
  return level;
}

/** The level of the active plan that passes `test`. Plans share ids with the plans they were copied from. */
function levelWith(project: Project, test: (level: Level) => boolean): Level | undefined {
  return project.plans.find((p) => p.id === project.activePlanId)?.levels.find(test);
}

/** Applies `edit` to every level of the active plan; returns the same project if no level changed. */
function mapLevels(project: Project, edit: (level: Level) => Level): Project {
  let changed = false;
  const plans = project.plans.map((plan) => {
    if (plan.id !== project.activePlanId) return plan;
    const levels = plan.levels.map((level) => {
      const next = edit(level);
      if (next !== level) changed = true;
      return next;
    });
    return changed ? { ...plan, levels } : plan;
  });
  return changed ? { ...project, plans } : project;
}

function isOutsideFace(level: Level, face: WallFace): boolean {
  return outsideWallFaces(level).some((f) => f.wallId === face.wallId && f.side === face.side);
}

/**
 * Edits the first level of the active plan that passes `test`. Other plans
 * share level ids, so they are left alone. Returns the same project if
 * nothing changed.
 */
function editActiveLevel(project: Project, test: (level: Level) => boolean, edit: (level: Level) => Level): Project {
  const plan = project.plans.find((p) => p.id === project.activePlanId);
  const level = plan?.levels.find(test);
  if (!plan || !level) return project;
  const next = edit(level);
  if (next === level) return project;
  const levels = plan.levels.map((l) => (l === level ? next : l));
  return { ...project, plans: project.plans.map((p) => (p === plan ? { ...plan, levels } : p)) };
}

/**
 * Changes a level of the active plan, then finds its rooms again. Plans
 * share level ids with the plans they were copied from, so only the active
 * plan is touched.
 */
function editWalls(project: Project, levelId: Id, newId: IdGenerator, edit: (level: Level) => Level): Project {
  const plan = activePlanOf(project);
  const level = plan.levels.find((l) => l.id === levelId);
  if (!level) return project;
  const otherRoomNames = plan.levels.filter((l) => l.id !== levelId).flatMap((l) => l.rooms.map((r) => r.name));
  const edited = edit(level);
  // A command that leaves the walls as they were changes nothing at all.
  if (edited === level || (sameJson(edited.corners, level.corners) && sameJson(edited.walls, level.walls))) return project;
  const next = syncRooms(level, refitOpenings(level, edited), newId, otherRoomNames);
  return {
    ...project,
    plans: project.plans.map((p) =>
      p === plan ? { ...plan, levels: plan.levels.map((l) => (l === level ? next : l)) } : p,
    ),
  };
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Changes the active plan; returns the same project if the plan didn't change. */
function editPlan(project: Project, edit: (plan: Plan) => Plan): Project {
  const plan = activePlanOf(project);
  const next = edit(plan);
  return next === plan ? project : { ...project, plans: project.plans.map((p) => (p === plan ? next : p)) };
}

/**
 * Changes the decks of the level of the active plan that has the deck or
 * deck rectangle `id`; returns the same project if there is no such level.
 */
function editDecks(project: Project, edit: (decks: Deck[]) => Deck[], id: Id): Project {
  const level = levelWith(project, (l) => l.decks.some((d) => d.id === id || d.rects.some((r) => r.id === id)));
  if (!level) return project;
  return editLevel(project, level.id, (l) => {
    const decks = edit(l.decks);
    return decks === l.decks ? l : { ...l, decks };
  });
}

/** The steps with this id on the active plan's decks, with their deck, the edge they stand on and how far along it they are. */
function findSteps(project: Project, stepsId: Id) {
  for (const level of activeLevels(project)) {
    for (const deck of level.decks) {
      const steps = deck.steps?.find((s) => s.id === stepsId);
      const edge = steps && edgeOfSteps(deckEdgesOf(level, deck), steps);
      if (steps && edge) return { level, deck, steps, edge, offset: stepsOffset(edge, steps)! };
    }
  }
  return null;
}

/** A deck's other steps. */
const others = (deck: Deck, steps: DeckSteps): DeckSteps[] => (deck.steps ?? []).filter((s) => s !== steps);

/** Changes one deck's steps; the deck has none left at all once they are all gone. */
function editSteps(project: Project, deckId: Id, edit: (steps: DeckSteps[]) => DeckSteps[]): Project {
  return editDecks(
    project,
    (decks) =>
      decks.map((d) => {
        if (d.id !== deckId) return d;
        const steps = edit(d.steps ?? []);
        const { steps: _, ...rest } = d;
        return steps.length > 0 ? { ...d, steps } : rest;
      }),
    deckId,
  );
}

/** What the side panel shows for the selected steps, or null when there are none with this id. */
function deckStepsSelection(decks: readonly DeckView[], stepsId: Id): SelectionView | null {
  const view = decks.flatMap((d) => d.steps).find((s) => s.stepsId === stepsId);
  if (!view) return null;
  return {
    kind: 'deckSteps',
    id: view.stepsId,
    deckId: view.deckId,
    width: formatLength(view.width),
    steps: view.risers,
    rise: formatLength(view.rise),
    run: formatLength(view.run),
  };
}

/** Changes the active plan's yard; returns the same project if the yard didn't change. */
function editYard(project: Project, edit: (yard: Yard) => Yard): Project {
  return editPlan(project, (plan) => {
    const yard = edit(plan.yard);
    return yard === plan.yard ? plan : { ...plan, yard };
  });
}

/** The active plan's levels. Plan copies share ids, so item edits look only here. */
function activeLevels(project: Project): Level[] {
  return project.plans.find((p) => p.id === project.activePlanId)?.levels ?? [];
}

/** Changes the items of one level of the active plan. */
function editItems(project: Project, levelId: Id, edit: (items: Item[]) => Item[]): Project {
  return {
    ...project,
    plans: project.plans.map((plan) =>
      plan.id !== project.activePlanId
        ? plan
        : { ...plan, levels: plan.levels.map((l) => (l.id === levelId ? { ...l, items: edit(l.items) } : l)) },
    ),
  };
}

/** Changes one item of the active plan; returns the same project if there is no such item. */
function editItem(project: Project, itemId: Id, edit: (item: Item) => Item): Project {
  const level = activeLevels(project).find((l) => l.items.some((i) => i.id === itemId));
  if (!level) return project;
  return editItems(project, level.id, (items) => items.map((i) => (i.id === itemId ? edit(i) : i)));
}

/** Like editItem, but returns the same project when the edit leaves the item as it was. */
function editItemIfChanged(project: Project, itemId: Id, edit: (item: Item) => Item): Project {
  const item = activeLevels(project).flatMap((l) => l.items).find((i) => i.id === itemId);
  if (!item || edit(item) === item) return project;
  return editItem(project, itemId, edit);
}

/**
 * Changes one level of the active plan without touching its walls; returns
 * the same project if the level didn't change.
 */
function editLevel(project: Project, levelId: Id, edit: (level: Level) => Level): Project {
  const plan = project.plans.find((p) => p.id === project.activePlanId);
  const level = plan?.levels.find((l) => l.id === levelId);
  if (!plan || !level) return project;
  const next = edit(level);
  if (next === level) return project;
  return {
    ...project,
    plans: project.plans.map((p) => (p === plan ? { ...p, levels: p.levels.map((l) => (l === level ? next : l)) } : p)),
  };
}

/** Changes the level of the active plan that holds an opening; the same project if there is none. */
function editOpeningLevel(project: Project, openingId: Id, edit: (level: Level) => Level): Project {
  const level = activeLevels(project).find((l) => l.openings.some((o) => o.id === openingId));
  return level ? editLevel(project, level.id, edit) : project;
}

/** Sets an option on every item in the run of `itemId`, on the active plan. Returns the same project if nothing changes. */
function setRunOption(project: Project, itemId: Id, key: string, value: string): Project {
  const level = activeLevels(project).find((l) => l.items.some((i) => i.id === itemId));
  const run = level && runOf(level, itemId);
  if (!level || !run || run.itemIds.every((id) => level.items.find((i) => i.id === id)?.options[key] === value)) return project;
  const inRun = new Set(run.itemIds);
  return editItems(project, level.id, (items) =>
    items.map((i) => (inRun.has(i.id) ? { ...i, options: { ...i.options, [key]: value } } : i)),
  );
}
