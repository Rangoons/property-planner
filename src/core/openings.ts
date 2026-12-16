// Doors, windows and doorless openings (SPEC.md §4.4): they sit in a wall,
// slide along it, and never overlap each other or run past its ends.

import { openingEntry, type OpeningEntry, type OpeningKind, type OpeningLook, type OpeningSize } from './catalog';
import type { Id, Level, Opening, Vec2, Wall } from './model';
import { GRID_SIZE } from './units';

const EPSILON = 1e-6;

/** How close a dropped opening must come to a wall's centerline to snap into it, in feet. */
export const OPENING_SNAP_DISTANCE = 2;

/** Openings narrower than this are not kept, in feet. */
export const MIN_OPENING_WIDTH = 1;

/** The least height of an opening, in feet. */
export const MIN_OPENING_HEIGHT = 1;

/** An opening as the shell draws it: catalog data merged with the opening's own. */
export interface OpeningView {
  openingId: Id;
  wallId: Id;
  style: string;
  name: string;
  kind: OpeningKind;
  look: OpeningLook;
  glass: boolean;
  panes: number;
  /** Whether a door swings, so it can be flipped. */
  swings: boolean;
  /** The opening's center on the wall's centerline, on the plan. */
  center: Vec2;
  /** Direction of the wall's start→end, in radians from plan +x toward +y. */
  angle: number;
  /** The wall's thickness. */
  thickness: number;
  width: number;
  /** Cut down to fit under the wall's top. */
  height: number;
  sillHeight: number;
  flip: boolean;
}

/** Where a wall runs. */
interface WallLine {
  wall: Wall;
  start: Vec2;
  /** Unit vector from start to end. */
  dir: Vec2;
  length: number;
  height: number;
}

function wallLine(level: Level, wallId: Id): WallLine | null {
  const wall = level.walls.find((w) => w.id === wallId);
  if (!wall) return null;
  const start = level.corners.find((c) => c.id === wall.start)?.position;
  const end = level.corners.find((c) => c.id === wall.end)?.position;
  if (!start || !end) return null;
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  if (length < EPSILON) return null;
  return {
    wall,
    start,
    dir: { x: (end.x - start.x) / length, y: (end.y - start.y) / length },
    length,
    height: wall.height ?? level.ceilingHeight,
  };
}

const tidy = (n: number) => Math.round(n * 1e6) / 1e6 + 0;
const at = (line: WallLine, offset: number): Vec2 => ({
  x: tidy(line.start.x + line.dir.x * offset),
  y: tidy(line.start.y + line.dir.y * offset),
});

/**
 * The stretch of a wall that openings may use, from its start: the wall's
 * length less half its thickness at each end, so openings stay clear of corners.
 */
function usableSpan(line: WallLine): [number, number] {
  const half = line.wall.thickness / 2;
  return [half, line.length - half];
}

/** The ranges along a wall that other openings take up. */
function takenRanges(level: Level, wallId: Id, ignoreId?: Id): [number, number][] {
  return level.openings
    .filter((o) => o.wallId === wallId && o.id !== ignoreId)
    .map((o): [number, number] => [o.offset - o.width / 2, o.offset + o.width / 2]);
}

/** The free stretches of a wall, between the ends of its usable span and other openings. */
function freeRanges(line: WallLine, taken: [number, number][]): [number, number][] {
  const [from, to] = usableSpan(line);
  const sorted = [...taken].sort((a, b) => a[0] - b[0]);
  const free: [number, number][] = [];
  let cursor = from;
  for (const [a, b] of sorted) {
    if (a > cursor + EPSILON) free.push([cursor, Math.min(a, to)]);
    cursor = Math.max(cursor, b);
  }
  if (to > cursor + EPSILON) free.push([cursor, to]);
  return free.filter(([a, b]) => b - a > EPSILON);
}

/**
 * The center nearest to `desired` where an opening `width` wide fits on the
 * wall without overlapping another, or null if it fits nowhere.
 */
function nearestFreeCenter(line: WallLine, taken: [number, number][], width: number, desired: number): number | null {
  let best: number | null = null;
  for (const [a, b] of freeRanges(line, taken)) {
    const lo = a + width / 2;
    const hi = b - width / 2;
    if (hi < lo - EPSILON) continue;
    const center = Math.min(Math.max(desired, lo), Math.max(lo, hi));
    if (best === null || Math.abs(center - desired) < Math.abs(best - desired)) best = center;
  }
  return best === null ? null : tidy(best);
}

const snapOffset = (n: number) => Math.round(n / GRID_SIZE) * GRID_SIZE + 0;

/** Where an opening goes on a wall: the wall and its center's distance from the wall's start. */
export interface OpeningSpot {
  wallId: Id;
  offset: number;
}

/**
 * Where an opening `width` wide, dropped at `point`, lands: on the nearest
 * wall within reach, its center on the grid, slid along the wall to stay
 * within it and clear of other openings. Null if no wall is close enough
 * or there is no room on it. `ignoreId` is an opening being moved.
 */
export function snapOpening(level: Level, width: number, point: Vec2, ignoreId?: Id): OpeningSpot | null {
  const candidates = level.walls
    .map((w) => wallLine(level, w.id))
    .filter((line): line is WallLine => line !== null)
    .map((line) => {
      const rel = { x: point.x - line.start.x, y: point.y - line.start.y };
      const t = rel.x * line.dir.x + rel.y * line.dir.y;
      const clamped = Math.min(Math.max(t, 0), line.length);
      const gap = Math.hypot(rel.x - line.dir.x * clamped, rel.y - line.dir.y * clamped);
      return { line, t, gap };
    })
    .filter((c) => c.gap <= OPENING_SNAP_DISTANCE)
    .sort((a, b) => a.gap - b.gap);
  for (const { line, t } of candidates) {
    const offset = nearestFreeCenter(line, takenRanges(level, line.wall.id, ignoreId), width, snapOffset(t));
    if (offset !== null) return { wallId: line.wall.id, offset };
  }
  return null;
}

/** An opening as drawn, or null if its wall or catalog entry is gone. */
export function openingView(level: Level, opening: Opening): OpeningView | null {
  const entry = openingEntry(opening.style);
  const line = wallLine(level, opening.wallId);
  if (!entry || !line) return null;
  return {
    openingId: opening.id,
    wallId: opening.wallId,
    style: opening.style,
    name: entry.name,
    kind: entry.kind,
    look: entry.look,
    glass: entry.glass,
    panes: entry.panes,
    swings: entry.swings,
    center: at(line, opening.offset),
    angle: Math.atan2(line.dir.y, line.dir.x),
    thickness: line.wall.thickness,
    width: opening.width,
    height: Math.max(0, Math.min(opening.height, line.height - opening.sillHeight)),
    sillHeight: opening.sillHeight,
    flip: opening.flip ?? false,
  };
}

export function openingViews(level: Level): OpeningView[] {
  return level.openings.map((o) => openingView(level, o)).filter((v): v is OpeningView => v !== null);
}

/** A new opening of a catalog type at a spot, at its default size. */
export function newOpening(entry: OpeningEntry, spot: OpeningSpot, id: Id): Opening {
  return { id, wallId: spot.wallId, kind: entry.kind, style: entry.id, offset: spot.offset, ...entry.defaultSize };
}

/**
 * Puts an opening onto its wall, sliding it clear of the wall's ends and
 * other openings, and narrowing it to the widest gap near it if it has to.
 * Null if it fits nowhere.
 */
function fitOnWall(level: Level, opening: Opening): Opening | null {
  const line = wallLine(level, opening.wallId);
  if (!line) return null;
  const taken = takenRanges(level, opening.wallId, opening.id);
  const offset = nearestFreeCenter(line, taken, opening.width, opening.offset);
  if (offset !== null) return offset === opening.offset ? opening : { ...opening, offset };
  // Shrink into the widest free stretch, nearest first among equals.
  const gaps = freeRanges(line, taken).sort(
    (a, b) => b[1] - b[0] - (a[1] - a[0]) || Math.abs((a[0] + a[1]) / 2 - opening.offset) - Math.abs((b[0] + b[1]) / 2 - opening.offset),
  );
  const gap = gaps[0];
  if (!gap || gap[1] - gap[0] < MIN_OPENING_WIDTH - EPSILON) return null;
  return { ...opening, width: tidy(gap[1] - gap[0]), offset: tidy((gap[0] + gap[1]) / 2) };
}

/** Adds an opening to a level, or returns the same level if it doesn't fit. */
export function addOpening(level: Level, opening: Opening): Level {
  const fitted = fitOnWall(level, opening);
  if (!fitted || fitted.width !== opening.width) return level;
  return { ...level, openings: [...level.openings, fitted] };
}

/**
 * Moves an opening to a spot (the spot is taken as given, already snapped).
 * Returns the same level if there is no such opening or it doesn't fit.
 */
export function moveOpening(level: Level, openingId: Id, spot: OpeningSpot): Level {
  const opening = level.openings.find((o) => o.id === openingId);
  if (!opening) return level;
  if (opening.wallId === spot.wallId && opening.offset === spot.offset) return level;
  const moved = { ...opening, ...spot };
  const fitted = fitOnWall(level, moved);
  if (!fitted || fitted.width !== opening.width) return level;
  return replaceOpening(level, fitted);
}

function replaceOpening(level: Level, opening: Opening): Level {
  return { ...level, openings: level.openings.map((o) => (o.id === opening.id ? opening : o)) };
}

/** Changes an opening; returns the same level if there is no such opening or nothing changed. */
export function editOpening(level: Level, openingId: Id, edit: (opening: Opening) => Opening): Level {
  const opening = level.openings.find((o) => o.id === openingId);
  if (!opening) return level;
  const next = edit(opening);
  return next === opening ? level : replaceOpening(level, next);
}

export function removeOpening(level: Level, openingId: Id): Level {
  if (!level.openings.some((o) => o.id === openingId)) return level;
  return { ...level, openings: level.openings.filter((o) => o.id !== openingId) };
}

/** A typed change to an opening's size. */
export type OpeningSizeChange = Partial<OpeningSize>;

/**
 * Sets an opening's width, height or sill height. A wider opening grows
 * about its center, sliding along the wall if it must. Null if the size
 * doesn't fit the wall.
 */
export function resizeOpening(level: Level, openingId: Id, change: OpeningSizeChange): Level | null {
  const opening = level.openings.find((o) => o.id === openingId);
  const line = opening && wallLine(level, opening.wallId);
  if (!opening || !line) return null;
  const next: Opening = { ...opening, ...change };
  // Doors and doorless openings stand on the floor.
  if (next.kind !== 'window') next.sillHeight = 0;
  if (next.width < MIN_OPENING_WIDTH - EPSILON || next.height < MIN_OPENING_HEIGHT - EPSILON || next.sillHeight < -EPSILON) {
    return null;
  }
  if (next.sillHeight + next.height > line.height + EPSILON) return null;
  const fitted = fitOnWall(level, next);
  if (!fitted || fitted.width !== next.width) return null;
  return replaceOpening(level, fitted);
}

/**
 * Changes an opening to another catalog type of the same kind or any
 * other: it takes the type's default size, made to fit its wall.
 */
export function restyleOpening(level: Level, openingId: Id, entry: OpeningEntry): Level {
  const opening = level.openings.find((o) => o.id === openingId);
  if (!opening || opening.style === entry.id) return level;
  const line = wallLine(level, opening.wallId);
  if (!line) return level;
  const size = { ...entry.defaultSize };
  size.height = Math.min(size.height, line.height - size.sillHeight);
  const fitted = fitOnWall(level, { ...opening, kind: entry.kind, style: entry.id, ...size, flip: entry.swings ? opening.flip : undefined });
  if (!fitted) return level;
  const { flip, ...rest } = fitted;
  return replaceOpening(level, flip === undefined ? rest : fitted);
}

/**
 * Keeps openings on their walls after the walls were edited (`before` to
 * `after`): each stays where it was on the plan, on its own wall or on the
 * piece of it that now holds that spot, slides or narrows to fit, and is
 * dropped if its wall is gone or there's no room left.
 */
export function refitOpenings(before: Level, after: Level): Level {
  if (after.openings.length === 0) return after;
  const placed: Opening[] = [];
  const working = (): Level => ({ ...after, openings: placed });
  const spots = after.openings
    .map((opening) => ({ opening, spot: carryOver(before, after, opening) }))
    .filter((s): s is { opening: Opening; spot: OpeningSpot } => s.spot !== null)
    .sort((a, b) => a.spot.offset - b.spot.offset);
  let changed = spots.length !== after.openings.length;
  for (const { opening, spot } of spots) {
    const moved = spot.wallId === opening.wallId && spot.offset === opening.offset ? opening : { ...opening, ...spot };
    const fitted = fitOnWall(working(), moved);
    if (fitted !== opening) changed = true;
    if (fitted) placed.push(fitted);
  }
  if (!changed) return after;
  // Keep the level's order.
  const order = new Map(after.openings.map((o, i) => [o.id, i]));
  placed.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
  return { ...after, openings: placed };
}

/** Where an opening's center belongs on the edited level. */
function carryOver(before: Level, after: Level, opening: Opening): OpeningSpot | null {
  const old = wallLine(before, opening.wallId);
  const own = wallLine(after, opening.wallId);
  if (!old) return own && { wallId: opening.wallId, offset: opening.offset };
  const center = at(old, opening.offset);
  const along = (line: WallLine) => {
    const rel = { x: center.x - line.start.x, y: center.y - line.start.y };
    return { t: rel.x * line.dir.x + rel.y * line.dir.y, s: rel.x * -line.dir.y + rel.y * line.dir.x };
  };
  const parallel = (line: WallLine) => Math.abs(line.dir.x * old.dir.y - line.dir.y * old.dir.x) < EPSILON;
  // Its own wall, if that wall still holds the spot (it may have slid sideways).
  if (own && parallel(own)) {
    const { t } = along(own);
    if (t >= -EPSILON && t <= own.length + EPSILON) return { wallId: own.wall.id, offset: tidy(t) };
  }
  // A piece split off its wall that holds the spot now.
  for (const wall of after.walls) {
    const line = wallLine(after, wall.id);
    if (!line || line.wall.id === opening.wallId || !parallel(line)) continue;
    const { t, s } = along(line);
    if (Math.abs(s) < EPSILON && t >= -EPSILON && t <= line.length + EPSILON) return { wallId: wall.id, offset: tidy(t) };
  }
  if (!own) return null;
  const { t } = along(own);
  return { wallId: own.wall.id, offset: tidy(Math.min(Math.max(t, 0), own.length)) };
}
