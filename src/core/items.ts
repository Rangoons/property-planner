// Items: anything placed from the catalog (furniture now; stairs and
// cabinets later). Placement snapping and what the shell draws.

import { catalogEntry, type CatalogEntry, type ItemSize } from './catalog';
import type { Id, Item, Level, Vec2 } from './model';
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
    elevation: item.elevation ?? 0,
    ...size,
    footprint: entry.footprint,
    options: item.options,
    ...(isStairs(item) && stairRise !== undefined ? { stairs: stairSteps(stairRise) } : {}),
  };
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

/**
 * Where an item dropped at `point` ends up: on the grid, then pulled flush
 * against the nearest wall it is beside (and a second, crossing wall, so
 * it fits into a corner), if the catalog entry snaps to walls.
 */
export function snapItemPosition(
  level: Level,
  entry: CatalogEntry,
  size: ItemSize,
  rotationDeg: number,
  point: Vec2,
): Vec2 {
  let position = snapToGrid(point);
  if (!entry.snapsToWalls) return position;
  let first: Vec2 | null = null;
  for (let round = 0; round < 2; round++) {
    const pull = level.walls
      .map((_, i) => wallPull(level, i, size, rotationDeg, position))
      .filter((w): w is WallPull => w !== null)
      .filter((w) => !first || Math.abs(first.x * w.normal.y - first.y * w.normal.x) > EPSILON)
      .sort((x, y) => Math.abs(x.gap) - Math.abs(y.gap))[0];
    if (!pull) break;
    position = { x: tidy(position.x + pull.normal.x * pull.shift), y: tidy(position.y + pull.normal.y * pull.shift) };
    first = pull.normal;
  }
  return position;
}

/** The level's items as the shell draws them; items with an unknown catalog id are left out. */
export function itemViews(level: Level, stairRise?: number): ItemView[] {
  return level.items.map((item) => itemView(item, stairRise)).filter((v): v is ItemView => v !== null);
}
