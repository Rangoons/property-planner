// Items: anything placed from the catalog (furniture, cabinets, appliances
// and stairs). Placement snapping and what the shell draws.

import { cabinetLook, isCabinet, type CabinetLookView } from './cabinetLooks';
import { catalogEntry, type CatalogEntry, type ItemSize } from './catalog';
import { boxIn, fromFrame, overlap, quarterTurns, TOUCH_EPSILON, type Footprint, type Frame } from './footprints';
import type { Id, Item, Level, Vec2 } from './model';
import { sinkIn, type SinkView } from './sinks';
import { isStairs, stairSteps, type StairSteps } from './stairs';
import { snapToGrid } from './units';

const EPSILON = 1e-6;

/** How close an item's edge must come to a wall's face to be pulled flush, in feet. */
export const WALL_SNAP_DISTANCE = 1;

/** An item as the shell draws it: catalog data merged with the item's own. */
export interface ItemView {
  itemId: Id;
  catalogId: string;
  name: string;
  /** The footprint's center. */
  position: Vec2;
  /** Counterclockwise from above, in degrees: from plan +x toward +y. */
  rotationDeg: number;
  /** Feet above the floor. */
  elevation: number;
  width: number;
  depth: number;
  height: number;
  footprint: CatalogEntry['footprint'];
  options: Record<string, string>;
  /** For stairs: their steps. */
  stairs?: StairSteps;
  /** For cabinets: the door style, color and hardware they show. */
  cabinetLook?: CabinetLookView;
  /** For a sink base with a sink in it: the sink. */
  sink?: SinkView;
}

/** Turns degrees into [0, 360). */
export function normalizeRotation(deg: number): number {
  const d = ((deg % 360) + 360) % 360;
  return Math.abs(d - 360) < EPSILON ? 0 : d + 0;
}

/**
 * An item's size. Stairs take their depth (the run) and height from
 * `stairRise`, how far they climb; only their width is their own.
 */
export function itemSize(entry: CatalogEntry, item?: Pick<Item, 'size'>, stairRise?: number): ItemSize {
  const size = { ...entry.defaultSize, ...item?.size };
  if (!isStairs({ catalogId: entry.id }) || stairRise === undefined) return size;
  const steps = stairSteps(stairRise);
  return { width: size.width, depth: steps.run, height: steps.rise };
}

/** An item as the shell draws it. `stairRise` is how far stairs on the item's level climb. */
export function itemView(item: Item, stairRise?: number): ItemView | null {
  const entry = catalogEntry(item.catalogId);
  if (!entry) return null;
  const size = itemSize(entry, item, stairRise);
  return {
    itemId: item.id,
    catalogId: item.catalogId,
    name: entry.name,
    position: item.position,
    rotationDeg: item.rotationDeg,
    elevation: item.elevation ?? entry.elevation ?? 0,
    ...size,
    footprint: entry.footprint,
    options: item.options,
    ...(isStairs(item) && stairRise !== undefined ? { stairs: stairSteps(stairRise) } : {}),
  };
}

/** A width the entry can take: snapped to its steps and kept in its range, or null if its width is fixed. */
export function snapItemWidth(entry: CatalogEntry, feet: number): number | null {
  const widths = entry.widths;
  if (!widths) return null;
  const snapped = Math.round(feet / widths.step) * widths.step;
  return tidy(Math.min(widths.max, Math.max(widths.min, snapped)));
}

/**
 * Changes an item's width and height, as far as its catalog entry allows:
 * the width snaps to the entry's steps and the height must be one of its
 * heights. The left end, seen from the front, stays put; so does the
 * bottom. Returns the same item when nothing changes.
 */
export function resizeItem(item: Item, entry: CatalogEntry, change: { width?: number; height?: number }): Item {
  const size = itemSize(entry, item);
  const width = change.width === undefined ? size.width : (snapItemWidth(entry, change.width) ?? size.width);
  const height =
    change.height !== undefined && entry.heights?.some((h) => Math.abs(h - change.height!) < EPSILON)
      ? change.height
      : size.height;
  if (width === size.width && height === size.height) return item;
  // The left end is the item's -x side; moving the center half the growth along +x keeps it.
  const r = (item.rotationDeg * Math.PI) / 180;
  const grow = (width - size.width) / 2;
  const position = { x: tidy(item.position.x + Math.cos(r) * grow), y: tidy(item.position.y + Math.sin(r) * grow) };
  return { ...item, position, size: { ...item.size, width, height } };
}

/** Rounds away floating-point noise from turning by sines and cosines. */
const tidy = (n: number) => Math.round(n * 1e6) / 1e6 + 0;

const dot = (a: Vec2, b: Vec2) => a.x * b.x + a.y * b.y;

/** Half the footprint's extent along a unit direction, for a footprint turned by `rotationDeg`. */
function halfExtent(size: ItemSize, rotationDeg: number, along: Vec2): number {
  const r = (rotationDeg * Math.PI) / 180;
  const across = { x: Math.cos(r), y: Math.sin(r) };
  const back = { x: -Math.sin(r), y: Math.cos(r) };
  return Math.abs((size.width / 2) * dot(across, along)) + Math.abs((size.depth / 2) * dot(back, along));
}

interface WallPull {
  normal: Vec2;
  /** How far to move along `normal`. */
  shift: number;
  gap: number;
}

/** How a wall would pull an item centered at `center` flush against its nearer face, if it is close enough. */
function wallPull(level: Level, wallIndex: number, size: ItemSize, rotationDeg: number, center: Vec2): WallPull | null {
  const wall = level.walls[wallIndex]!;
  const a = level.corners.find((c) => c.id === wall.start)?.position;
  const b = level.corners.find((c) => c.id === wall.end)?.position;
  if (!a || !b) return null;
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (length < EPSILON) return null;
  const along = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
  const normal = { x: -along.y, y: along.x };
  const offset = { x: center.x - a.x, y: center.y - a.y };

  // The item must be beside the wall, not past its ends.
  const t = dot(offset, along);
  const halfAlong = halfExtent(size, rotationDeg, along);
  if (t + halfAlong <= EPSILON || t - halfAlong >= length - EPSILON) return null;

  const s = dot(offset, normal);
  const face = wall.thickness / 2;
  // A center inside the wall can't tell which side it belongs on.
  if (Math.abs(s) <= face) return null;
  const halfAcross = halfExtent(size, rotationDeg, normal);
  const gap = Math.abs(s) - halfAcross - face;
  if (gap > WALL_SNAP_DISTANCE) return null;
  const flush = Math.sign(s) * (halfAcross + face);
  return { normal, shift: flush - s, gap };
}

/** Where an item lands and which way it faces. */
export interface ItemPlacement {
  position: Vec2;
  rotationDeg: number;
}

/** The turn that puts an item's back (its +y side) toward `back`, a unit vector. */
const facingAway = (back: Vec2) => normalizeRotation(tidy((Math.atan2(-back.x, back.y) * 180) / Math.PI));

/**
 * Where an item dropped at `point` ends up: on the grid, then pulled flush
 * against the nearest wall it is beside, if the catalog entry snaps to
 * walls. An entry that sits back to the wall is turned to face away from
 * it. An item in a run (a cabinet) is then pulled flush against the side
 * of a neighbor in its run; any other item, or a cabinet with no neighbor
 * near, is pulled against a second, crossing wall, so it fits into a corner.
 * `ignoreItemId` is the item being moved, which can't be its own neighbor.
 */
export function snapItem(
  level: Level,
  entry: CatalogEntry,
  size: ItemSize,
  rotationDeg: number,
  point: Vec2,
  ignoreItemId?: Id,
): ItemPlacement {
  let position = snapToGrid(point);
  if (!entry.snapsToWalls) return { position, rotationDeg };
  const pullToWall = (first: Vec2 | null) => {
    const pull = level.walls
      .map((_, i) => {
        // Turned to face away from this wall, if the entry sits back to it.
        const turn = entry.backToWall && !first ? wallFacing(level, i, position) : rotationDeg;
        const w = turn === null ? null : wallPull(level, i, size, turn, position);
        return w && { ...w, turn: turn! };
      })
      .filter((w): w is WallPull & { turn: number } => w !== null)
      .filter((w) => !first || Math.abs(first.x * w.normal.y - first.y * w.normal.x) > EPSILON)
      .sort((x, y) => Math.abs(x.gap) - Math.abs(y.gap))[0];
    if (!pull) return null;
    rotationDeg = pull.turn;
    position = { x: tidy(position.x + pull.normal.x * pull.shift), y: tidy(position.y + pull.normal.y * pull.shift) };
    return pull.normal;
  };
  const back = pullToWall(null);
  if (entry.run) {
    const neighbors = itemViews(level).filter((v) => v.itemId !== ignoreItemId);
    const elevation = entry.elevation ?? 0;
    const beside = pullToNeighbor(neighbors, { center: position, rotationDeg, ...size }, elevation, !back);
    if (beside) return { position: beside, rotationDeg };
  }
  if (back) pullToWall(back);
  return { position, rotationDeg };
}

/** How close a cabinet's side must come to a neighbor's to be pulled flush, in feet. */
export const NEIGHBOR_SNAP_DISTANCE = 1;

/**
 * Where an item in a run lands when pulled flush against the side of the
 * nearest neighbor that is also in a run and at the same height: one within
 * the snap distance, or one it overlaps. When `alignFronts` is set (the
 * item isn't against a wall), its front also lines up with that neighbor's
 * if they face the same way. Null when no neighbor is near.
 */
function pullToNeighbor(
  neighbors: readonly ItemView[],
  me: Footprint & { height: number },
  elevation: number,
  alignFronts: boolean,
): Vec2 | null {
  const frame: Frame = { origin: me.center, rotationDeg: me.rotationDeg };
  const [x0, x1, y0] = [-me.width / 2, me.width / 2, -me.depth / 2];
  let best: { shift: number; front: number | null } | null = null;
  for (const n of neighbors) {
    if (!catalogEntry(n.catalogId)?.run) continue;
    if (overlap(elevation, elevation + me.height, n.elevation, n.elevation + n.height) <= TOUCH_EPSILON) continue;
    const box = boxIn(frame, footprintOf(n));
    if (!box || overlap(y0, -y0, box.y0, box.y1) <= TOUCH_EPSILON) continue;
    const overlapping = overlap(x0, x1, box.x0, box.x1) > TOUCH_EPSILON;
    const sameWay = quarterTurns(frame, n.rotationDeg) === 0;
    for (const shift of [box.x1 - x0, box.x0 - x1]) {
      if (!overlapping && Math.abs(shift) > NEIGHBOR_SNAP_DISTANCE) continue;
      if (best && Math.abs(best.shift) <= Math.abs(shift)) continue;
      best = { shift, front: sameWay ? box.y0 - y0 : null };
    }
  }
  if (!best) return null;
  const front = alignFronts && best.front !== null ? best.front : 0;
  const landed = fromFrame(frame, { x: best.shift, y: front });
  return { x: tidy(landed.x), y: tidy(landed.y) };
}

/** The floor rectangle an item covers. */
export function footprintOf(view: Pick<ItemView, 'position' | 'rotationDeg' | 'width' | 'depth'>): Footprint {
  return { center: view.position, rotationDeg: view.rotationDeg, width: view.width, depth: view.depth };
}

/** Whether an item stands flush against a face of any wall on the level. */
export function againstWall(level: Level, view: ItemView): boolean {
  return level.walls.some((_, i) => {
    const pull = wallPull(level, i, view, view.rotationDeg, view.position);
    return pull !== null && Math.abs(pull.gap) <= TOUCH_EPSILON;
  });
}

/** The turn that puts an item centered at `center` back to a wall, or null if the center is on the wall's line. */
function wallFacing(level: Level, wallIndex: number, center: Vec2): number | null {
  const wall = level.walls[wallIndex]!;
  const a = level.corners.find((c) => c.id === wall.start)?.position;
  const b = level.corners.find((c) => c.id === wall.end)?.position;
  if (!a || !b) return null;
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (length < EPSILON) return null;
  const normal = { x: -(b.y - a.y) / length, y: (b.x - a.x) / length };
  const s = dot({ x: center.x - a.x, y: center.y - a.y }, normal);
  if (Math.abs(s) < EPSILON) return null;
  // The back points from the item toward the wall.
  return facingAway({ x: -Math.sign(s) * normal.x, y: -Math.sign(s) * normal.y });
}

/** An item's view with what it takes from its level: a cabinet's look, and the sink in a sink base. */
export function levelItemView(level: Level, item: Item, stairRise?: number): ItemView | null {
  const view = itemView(item, stairRise);
  if (!view || !isCabinet(item.catalogId)) return view;
  const look = cabinetLook(level, item);
  const sink = sinkIn(item, view, look.hardwareFinish);
  return { ...view, cabinetLook: look, ...(sink ? { sink } : {}) };
}

/** The level's items as the shell draws them; items with an unknown catalog id are left out. */
export function itemViews(level: Level, stairRise?: number): ItemView[] {
  return level.items.flatMap((item) => {
    const view = levelItemView(level, item, stairRise);
    return view ? [view] : [];
  });
}
