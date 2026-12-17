// The level's wall graph: corners joined by walls. Adding a wall merges it
// into the graph so walls never overlap or cross: they meet at shared corners.

import type { Corner, Id, Level, SwatchId, Vec2, Wall, WallFace, WallFinish, WallSide } from './model';
import type { IdGenerator } from './project';
import { DEFAULT_WALL_THICKNESS } from './project';
import { GRID_SIZE, snapToGrid } from './units';

const EPSILON = 1e-6;

const samePoint = (a: Vec2, b: Vec2) => Math.abs(a.x - b.x) < EPSILON && Math.abs(a.y - b.y) < EPSILON;
const cross = (a: Vec2, b: Vec2) => a.x * b.y - a.y * b.x;
const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });
const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** Where `p` lies along a→b, as a fraction, if it lies on the segment. */
function paramOnSegment(p: Vec2, a: Vec2, b: Vec2): number | null {
  const d = sub(b, a);
  const len2 = d.x * d.x + d.y * d.y;
  if (len2 < EPSILON) return null;
  const ap = sub(p, a);
  if (Math.abs(cross(d, ap)) / Math.sqrt(len2) > EPSILON) return null;
  const t = (ap.x * d.x + ap.y * d.y) / len2;
  return t >= -EPSILON && t <= 1 + EPSILON ? Math.min(1, Math.max(0, t)) : null;
}

/** The points where segment a→b meets segment c→d, including overlap ends. */
function meetingPoints(a: Vec2, b: Vec2, c: Vec2, d: Vec2): Vec2[] {
  const r = sub(b, a);
  const s = sub(d, c);
  const denom = cross(r, s);
  if (Math.abs(denom) < EPSILON) {
    // Parallel: they meet only where an end of one lies on the other.
    return [a, b].filter((p) => paramOnSegment(p, c, d) !== null)
      .concat([c, d].filter((p) => paramOnSegment(p, a, b) !== null));
  }
  const ca = sub(c, a);
  const t = cross(ca, s) / denom;
  const u = cross(ca, r) / denom;
  if (t < -EPSILON || t > 1 + EPSILON || u < -EPSILON || u > 1 + EPSILON) return [];
  return [lerp(a, b, t)];
}

function cornerPosition(level: Level, id: Id): Vec2 {
  const corner = level.corners.find((c) => c.id === id);
  if (!corner) throw new Error(`Corner ${id} not found`);
  return corner.position;
}

/** A wall's length along its centerline, corner to corner, or null if the level has no such wall. */
export function wallLength(level: Level, wallId: Id): number | null {
  const wall = level.walls.find((w) => w.id === wallId);
  if (!wall) return null;
  const a = cornerPosition(level, wall.start);
  const b = cornerPosition(level, wall.end);
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** A mutable working copy of a level's graph, for one edit. */
class WallGraph {
  corners: Corner[];
  walls: Wall[];

  constructor(level: Level, private newId: IdGenerator) {
    this.corners = [...level.corners];
    this.walls = [...level.walls];
  }

  position(id: Id): Vec2 {
    const corner = this.corners.find((c) => c.id === id);
    if (!corner) throw new Error(`Corner ${id} not found`);
    return corner.position;
  }

  cornerAt(point: Vec2): Id {
    const existing = this.corners.find((c) => samePoint(c.position, point));
    if (existing) return existing.id;
    const corner = { id: this.newId(), position: { ...point } };
    this.corners.push(corner);
    return corner.id;
  }

  /** Splits a wall at a point strictly inside it. The first piece keeps the wall's id. */
  splitWall(wallId: Id, point: Vec2): void {
    const wall = this.walls.find((w) => w.id === wallId);
    if (!wall) throw new Error(`Wall ${wallId} not found`);
    const corner = this.cornerAt(point);
    const first: Wall = { ...wall, end: corner };
    const second: Wall = { ...wall, id: this.newId(), start: corner, left: { ...wall.left }, right: { ...wall.right } };
    this.walls.splice(this.walls.indexOf(wall), 1, first, second);
  }

  /** Moves corners to new positions, merging any that land on another corner. */
  moveCorners(moves: ReadonlyMap<Id, Vec2>): void {
    this.corners = this.corners.map((c) => {
      const to = moves.get(c.id);
      return to ? { ...c, position: { ...to } } : c;
    });
    for (const id of moves.keys()) {
      const position = this.position(id);
      const other = this.corners.find((c) => c.id !== id && samePoint(c.position, position));
      if (!other) continue;
      this.corners = this.corners.filter((c) => c.id !== id);
      const renamed = this.walls.map((w) => ({
        ...w,
        start: w.start === id ? other.id : w.start,
        end: w.end === id ? other.id : w.end,
      }));
      this.walls = renamed.filter(
        (w, i) =>
          w.start !== w.end &&
          !renamed.slice(0, i).some((u) => (u.start === w.start && u.end === w.end) || (u.start === w.end && u.end === w.start)),
      );
    }
  }

  /** Drops corners no wall uses. */
  dropLooseCorners(): void {
    const used = new Set(this.walls.flatMap((w) => [w.start, w.end]));
    this.corners = this.corners.filter((c) => used.has(c.id));
  }

  /**
   * Adds walls from a to b, split wherever they meet other walls. With a
   * `template`, the first piece keeps its id and every piece its finishes.
   */
  addSegment(a: Vec2, b: Vec2, thickness: number, template?: Wall): void {
    if (samePoint(a, b)) return;
    const stops: Vec2[] = [a, b];

    for (const wall of [...this.walls]) {
      const c = this.position(wall.start);
      const d = this.position(wall.end);
      const inside: Vec2[] = [];
      for (const point of meetingPoints(a, b, c, d)) {
        stops.push(point);
        if (!samePoint(point, c) && !samePoint(point, d) && !inside.some((q) => samePoint(q, point))) inside.push(point);
      }
      // Split from the far end back, so the wall keeps its id on the piece
      // that still holds the remaining split points.
      inside.sort((x, y) => (paramOnSegment(y, c, d) ?? 0) - (paramOnSegment(x, c, d) ?? 0));
      for (const point of inside) this.splitWall(wall.id, point);
    }
    // Existing corners lying on the new segment, such as ends of split walls.
    for (const corner of this.corners) {
      if (paramOnSegment(corner.position, a, b) !== null) stops.push(corner.position);
    }

    const ordered = stops
      .map((point) => ({ point, t: paramOnSegment(point, a, b) ?? 0 }))
      .sort((x, y) => x.t - y.t)
      .filter((stop, i, all) => i === 0 || !samePoint(stop.point, all[i - 1]!.point));

    let keepId = template?.id;
    for (let i = 0; i + 1 < ordered.length; i++) {
      const start = this.cornerAt(ordered[i]!.point);
      const end = this.cornerAt(ordered[i + 1]!.point);
      const exists = this.walls.some(
        (w) => (w.start === start && w.end === end) || (w.start === end && w.end === start),
      );
      if (exists) continue;
      const finishes = template
        ? { ...template, left: { ...template.left }, right: { ...template.right } }
        : { left: {}, right: {} };
      this.walls.push({ ...finishes, id: keepId ?? this.newId(), start, end, thickness });
      keepId = undefined;
    }
  }
}

/**
 * Adds walls around the rectangle with opposite corners `from` and `to`,
 * sharing any walls that already run along it.
 */
export function addRectangleWalls(level: Level, from: Vec2, to: Vec2, newId: IdGenerator): Level {
  const loop: Vec2[] = [
    { x: from.x, y: from.y },
    { x: to.x, y: from.y },
    { x: to.x, y: to.y },
    { x: from.x, y: to.y },
  ];
  const graph = new WallGraph(level, newId);
  loop.forEach((point, i) => graph.addSegment(point, loop[(i + 1) % loop.length]!, DEFAULT_WALL_THICKNESS));
  return { ...level, corners: graph.corners, walls: graph.walls };
}

/** Shorter walls than this are not made, by drawing or by stretching. */
export const MIN_WALL_LENGTH = 0.5;

const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x + 0, y: a.y + b.y + 0 });
const dot = (a: Vec2, b: Vec2) => a.x * b.x + a.y * b.y;
const unit = (d: Vec2): Vec2 => {
  const len = Math.hypot(d.x, d.y);
  return { x: d.x / len, y: d.y / len };
};

function wallDirection(level: Level, wall: Wall): Vec2 {
  return unit(sub(cornerPosition(level, wall.end), cornerPosition(level, wall.start)));
}

/** A wall edit's result, with the walls that moved, to highlight in a preview. */
export interface WallMove {
  level: Level;
  moved: Id[];
}

/** The unit vector square to a wall, to the left of its start→end direction. */
export function wallNormal(level: Level, wallId: Id): Vec2 {
  const wall = level.walls.find((w) => w.id === wallId);
  if (!wall) throw new Error(`Wall ${wallId} not found`);
  const d = wallDirection(level, wall);
  return { x: -d.y + 0, y: d.x + 0 };
}

/**
 * Moves corners by `offset`, then lays `movedWalls` (already taken out of
 * the level) back between their moved ends, and joins each corner in
 * `stays` to where it would have moved with a new wall. Null if a wall
 * left attached to a moving corner would get too short or turn around.
 */
function shift(
  level: Level,
  movedWalls: readonly Wall[],
  moves: ReadonlySet<Id>,
  stays: ReadonlySet<Id>,
  offset: Vec2,
  thickness: number,
  newId: IdGenerator,
): Level | null {
  const movedIds = new Set(movedWalls.map((w) => w.id));
  for (const wall of level.walls) {
    if (movedIds.has(wall.id)) continue;
    const startMoves = moves.has(wall.start);
    if (startMoves === moves.has(wall.end)) continue;
    const before = sub(cornerPosition(level, wall.end), cornerPosition(level, wall.start));
    const after = startMoves ? sub(before, offset) : add(before, offset);
    if (Math.hypot(after.x, after.y) < MIN_WALL_LENGTH - EPSILON || dot(before, after) <= EPSILON) return null;
  }

  const graph = new WallGraph(level, newId);
  graph.walls = graph.walls.filter((w) => !movedIds.has(w.id));
  graph.moveCorners(new Map([...moves].map((id) => [id, add(cornerPosition(level, id), offset)])));
  for (const wall of movedWalls) {
    const a = add(cornerPosition(level, wall.start), offset);
    const b = add(cornerPosition(level, wall.end), offset);
    graph.addSegment(a, b, wall.thickness, wall);
  }
  for (const id of stays) {
    const position = cornerPosition(level, id);
    graph.addSegment(add(position, offset), position, thickness);
  }
  graph.dropLooseCorners();
  return { ...level, corners: graph.corners, walls: graph.walls };
}

const withMoved = (next: Level | null, moved: readonly Id[]): WallMove | null =>
  next && { level: next, moved: moved.filter((id) => next.walls.some((w) => w.id === id)) };

/**
 * Slides walls that lie along one straight line sideways by `offset`.
 * Walls attached at their corners stretch to follow, so a room on the
 * other side of a moved wall grows or shrinks. Where a wall carries on in
 * line past a moved end, that corner stays put and a short new wall joins
 * it to the moved end. Returns null if the move would squash or turn
 * around an attached wall.
 */
export function moveWalls(level: Level, wallIds: readonly Id[], offset: Vec2, newId: IdGenerator): WallMove | null {
  const movedWalls = level.walls.filter((w) => wallIds.includes(w.id));
  const first = movedWalls[0];
  if (!first) return null;
  if (Math.hypot(offset.x, offset.y) < EPSILON) return { level, moved: movedWalls.map((w) => w.id) };
  const line = wallDirection(level, first);
  const movedIds = new Set(movedWalls.map((w) => w.id));
  const inLine = (wall: Wall) => Math.abs(cross(wallDirection(level, wall), line)) < EPSILON;
  const corners = new Set(movedWalls.flatMap((w) => [w.start, w.end]));
  const stays = new Set(
    [...corners].filter((id) =>
      level.walls.some((w) => !movedIds.has(w.id) && (w.start === id || w.end === id) && inLine(w)),
    ),
  );
  const moves = new Set([...corners].filter((id) => !stays.has(id)));
  return withMoved(shift(level, movedWalls, moves, stays, offset, first.thickness, newId), [...movedIds]);
}

/**
 * Changes a wall's length by moving one end along it: the east end, or
 * for a wall running north–south, the south end (the right or bottom end
 * in top view). Walls square to it at that end slide along with it, as
 * `moveWalls` does; otherwise just that end moves. Returns null if the
 * length doesn't fit.
 */
export function setWallLength(level: Level, wallId: Id, length: number, newId: IdGenerator): WallMove | null {
  const wall = level.walls.find((w) => w.id === wallId);
  if (!wall) return null;
  const start = cornerPosition(level, wall.start);
  const end = cornerPosition(level, wall.end);
  const endMoves = Math.abs(start.x - end.x) < EPSILON ? end.y < start.y : end.x > start.x;
  const [fixed, moving] = endMoves ? [start, end] : [end, start];
  const movingId = endMoves ? wall.end : wall.start;
  const along = unit(sub(moving, fixed));
  const change = length - Math.hypot(moving.x - fixed.x, moving.y - fixed.y);
  const offset = { x: along.x * change, y: along.y * change };
  if (Math.abs(change) < EPSILON) return { level, moved: [wallId] };

  const square = level.walls.filter(
    (w) => w !== wall && (w.start === movingId || w.end === movingId) && Math.abs(dot(wallDirection(level, w), along)) < EPSILON,
  );
  if (square.length) {
    return moveWalls(level, square.map((w) => w.id), offset, newId);
  }
  return withMoved(shift(level, [], new Set([movingId]), new Set(), offset, wall.thickness, newId), [wallId]);
}

/** The walls that make up one side of a level's room: east (`+x`) or south (`-y`). */
export function roomSide(level: Level, wallIds: readonly Id[], side: 'east' | 'south'): Id[] {
  const walls = level.walls.filter((w) => wallIds.includes(w.id));
  const ends = (w: Wall) => [cornerPosition(level, w.start), cornerPosition(level, w.end)];
  const coordinate = (q: Vec2) => (side === 'east' ? q.x : -q.y);
  const edge = Math.max(...walls.flatMap(ends).map(coordinate));
  return walls.filter((w) => ends(w).every((q) => Math.abs(coordinate(q) - edge) < EPSILON)).map((w) => w.id);
}

/** Removes walls, with any corners and openings left without a wall. */
export function removeWalls(level: Level, wallIds: ReadonlySet<Id>): Level {
  const walls = level.walls.filter((w) => !wallIds.has(w.id));
  if (walls.length === level.walls.length) return level;
  const used = new Set(walls.flatMap((w) => [w.start, w.end]));
  return {
    ...level,
    walls,
    corners: level.corners.filter((c) => used.has(c.id)),
    openings: level.openings.filter((o) => !wallIds.has(o.wallId)),
  };
}

/**
 * Adds one wall from `from` to `to`. Where it crosses or ends on an existing
 * wall, both are split so they meet at a shared corner.
 */
export function addWall(level: Level, from: Vec2, to: Vec2, newId: IdGenerator): Level {
  const graph = new WallGraph(level, newId);
  graph.addSegment(from, to, DEFAULT_WALL_THICKNESS);
  return { ...level, corners: graph.corners, walls: graph.walls };
}

/** Rounds a length to the grid. */
export const snapLength = (n: number) => Math.round(n / GRID_SIZE) * GRID_SIZE + 0;

/** The eight wall directions, counterclockwise from +x, 45° apart. */
const DIRECTIONS: Vec2[] = [
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
  { x: -1, y: 1 },
  { x: -1, y: 0 },
  { x: -1, y: -1 },
  { x: 0, y: -1 },
  { x: 1, y: -1 },
];

/**
 * Where a wall drawn from `start` (on the grid) toward `point` ends: at a
 * multiple of 45° from `start`, on the grid.
 */
export function snapWallEnd(start: Vec2, point: Vec2): Vec2 {
  const d = sub(point, start);
  if (Math.hypot(d.x, d.y) < EPSILON) return snapToGrid(point);
  const step = Math.round(Math.atan2(d.y, d.x) / (Math.PI / 4));
  const dir = DIRECTIONS[(step + 8) % 8]!;
  // Along a diagonal both coordinates move by the same amount, so the end stays on the grid.
  const along = snapLength((d.x * dir.x + d.y * dir.y) / (dir.x * dir.x + dir.y * dir.y));
  return { x: start.x + dir.x * along + 0, y: start.y + dir.y * along + 0 };
}

/** How close the pointer must come to a corner or wall to snap onto it, in feet. */
export const SNAP_DISTANCE = 0.5;

/** The point on segment a→b nearest to p. */
function nearestOnSegment(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  const d = sub(b, a);
  const len2 = d.x * d.x + d.y * d.y;
  if (len2 < EPSILON) return a;
  const t = Math.min(1, Math.max(0, ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / len2));
  return lerp(a, b, t);
}

/** Where the line through `from` in direction `dir` crosses segment a→b, if it does. */
function rayHitsSegment(from: Vec2, dir: Vec2, a: Vec2, b: Vec2): Vec2 | null {
  const s = sub(b, a);
  const denom = cross(dir, s);
  if (Math.abs(denom) < EPSILON) return null;
  const u = cross(sub(a, from), dir) / denom;
  return u >= -EPSILON && u <= 1 + EPSILON ? lerp(a, b, Math.min(1, Math.max(0, u))) : null;
}

/**
 * Snaps a Wall tool point. A nearby corner wins; otherwise the point goes on
 * the grid (and, for a wall's end, on a 45° line from `start`), then onto a
 * nearby wall: where the wall's line crosses it, or else the nearest point.
 */
export function snapWallPoint(level: Level, start: Vec2 | null, point: Vec2): Vec2 {
  const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
  const corner = level.corners
    .map((c) => ({ position: c.position, gap: distance(c.position, point) }))
    .filter((c) => c.gap <= SNAP_DISTANCE)
    .sort((a, b) => a.gap - b.gap)[0];
  if (corner) return corner.position;

  const snapped = start ? snapWallEnd(start, point) : snapToGrid(point);
  const wall = level.walls
    .map((w) => {
      const a = cornerPosition(level, w.start);
      const b = cornerPosition(level, w.end);
      return { a, b, gap: distance(nearestOnSegment(point, a, b), point) };
    })
    // A wall that already holds the start would only pull the end back onto it.
    .filter((w) => w.gap <= SNAP_DISTANCE && !(start && paramOnSegment(start, w.a, w.b) !== null))
    .sort((x, y) => x.gap - y.gap)[0];
  if (!wall) return snapped;

  if (start && !samePoint(start, snapped)) {
    const hit = rayHitsSegment(start, sub(snapped, start), wall.a, wall.b);
    if (hit) return hit;
  }
  return nearestOnSegment(snapped, wall.a, wall.b);
}

/**
 * One box of a wall, along its length: the whole wall, or a piece beside,
 * below or above an opening. As thick as the wall.
 */
export interface WallBox {
  /** The box's middle on the plan. */
  center: Vec2;
  /** Along the wall. */
  length: number;
  /** Feet above the floor. */
  bottom: number;
  height: number;
}

/** A wall to draw: a footprint on the plan plus a height, split into boxes around its openings. */
export interface WallSolid {
  wallId: Id;
  /** The wall's centerline, corner to corner. */
  start: Vec2;
  end: Vec2;
  thickness: number;
  height: number;
  /**
   * The box's footprint. It runs past a corner by half the thickness where
   * another wall turns there, so corners are filled in.
   */
  center: Vec2;
  length: number;
  /** Direction of start→end, in radians from the plan's +x axis toward +y. */
  angle: number;
  /**
   * The boxes to draw: one for the whole footprint, or, around each door,
   * window or opening, boxes beside it, below its sill and above its top.
   */
  boxes: WallBox[];
  /** Finishes on each face, relative to start→end. */
  left: WallFinish;
  right: WallFinish;
}

/** A stretch along a wall, from its start, and a height range. */
interface Span {
  from: number;
  to: number;
  bottom: number;
  top: number;
}

/** The pieces of a wall between `from` and `to` (from its start) left around its openings. */
function wallSpans(level: Level, wallId: Id, from: number, to: number, height: number): Span[] {
  const holes = level.openings
    .filter((o) => o.wallId === wallId)
    .map((o) => ({ from: o.offset - o.width / 2, to: o.offset + o.width / 2, bottom: o.sillHeight, top: o.sillHeight + o.height }))
    .sort((a, b) => a.from - b.from);
  const spans: Span[] = [];
  let cursor = from;
  for (const hole of holes) {
    if (hole.from > cursor + EPSILON) spans.push({ from: cursor, to: hole.from, bottom: 0, top: height });
    if (hole.bottom > EPSILON) spans.push({ from: hole.from, to: hole.to, bottom: 0, top: Math.min(hole.bottom, height) });
    if (hole.top < height - EPSILON) spans.push({ from: hole.from, to: hole.to, bottom: hole.top, top: height });
    cursor = Math.max(cursor, hole.to);
  }
  if (to > cursor + EPSILON) spans.push({ from: cursor, to, bottom: 0, top: height });
  return spans;
}

export function wallSolids(level: Level): WallSolid[] {
  const direction = (wall: Wall, from: Id) => {
    const a = cornerPosition(level, from);
    const b = cornerPosition(level, from === wall.start ? wall.end : wall.start);
    const d = sub(b, a);
    const len = Math.hypot(d.x, d.y);
    return { x: d.x / len, y: d.y / len };
  };
  // A wall end is extended when some other wall at that corner turns away from it.
  const extendsAt = (wall: Wall, cornerId: Id) => {
    const own = direction(wall, cornerId);
    return level.walls.some(
      (other) =>
        other !== wall &&
        (other.start === cornerId || other.end === cornerId) &&
        Math.abs(cross(own, direction(other, cornerId))) > EPSILON,
    );
  };

  return level.walls.map((wall) => {
    const start = cornerPosition(level, wall.start);
    const end = cornerPosition(level, wall.end);
    const height = wall.height ?? level.ceilingHeight;
    const length = Math.hypot(end.x - start.x, end.y - start.y);
    const dir = { x: (end.x - start.x) / length, y: (end.y - start.y) / length };
    const half = wall.thickness / 2;
    const back = extendsAt(wall, wall.start) ? half : 0;
    const forward = extendsAt(wall, wall.end) ? half : 0;
    const shift = (forward - back) / 2;
    const boxes = wallSpans(level, wall.id, -back, length + forward, height).map((span) => {
      const middle = (span.from + span.to) / 2;
      return {
        center: { x: start.x + dir.x * middle + 0, y: start.y + dir.y * middle + 0 },
        length: span.to - span.from,
        bottom: span.bottom,
        height: span.top - span.bottom,
      };
    });
    return {
      wallId: wall.id,
      start,
      end,
      thickness: wall.thickness,
      height,
      center: { x: (start.x + end.x) / 2 + dir.x * shift, y: (start.y + end.y) / 2 + dir.y * shift },
      length: length + back + forward,
      angle: Math.atan2(dir.y, dir.x),
      boxes,
      left: wall.left,
      right: wall.right,
    };
  });
}

/**
 * How walls are shown (SPEC.md §4.3): `up` at full height, `cutaway` with
 * the walls on the camera's side of each room dropped to stubs, `down` all
 * as stubs.
 */
export type WallMode = 'up' | 'cutaway' | 'down';

export const DEFAULT_WALL_MODE: WallMode = 'cutaway';

/** The height of a wall dropped to a stub, in feet. */
export const WALL_STUB_HEIGHT = 1;

/** The wall solids as the wall mode shows them; `cutaway` lists the walls cut away. */
export function shownWalls(solids: readonly WallSolid[], mode: WallMode, cutaway: readonly Id[]): WallSolid[] {
  const cut = new Set(cutaway);
  return solids.map((solid) => {
    const stub = mode === 'down' || (mode === 'cutaway' && cut.has(solid.wallId));
    if (!stub) return solid;
    const boxes = solid.boxes
      .filter((box) => box.bottom < WALL_STUB_HEIGHT - EPSILON)
      .map((box) => ({ ...box, height: Math.min(box.height, WALL_STUB_HEIGHT - box.bottom) }));
    return { ...solid, height: Math.min(solid.height, WALL_STUB_HEIGHT), boxes };
  });
}

/** Sets one kind of finish (paint, siding or backsplash) on wall faces. */
export function finishWallFaces(
  level: Level,
  faces: readonly WallFace[],
  finish: keyof WallFinish,
  swatch: SwatchId,
): Level {
  const sides = new Map<Id, Set<WallSide>>();
  for (const { wallId, side } of faces) sides.set(wallId, (sides.get(wallId) ?? new Set()).add(side));
  let changed = false;
  const walls = level.walls.map((wall) => {
    const faceSides = sides.get(wall.id);
    if (!faceSides) return wall;
    let next = wall;
    for (const side of faceSides) {
      if (next[side][finish] === swatch) continue;
      next = { ...next, [side]: { ...next[side], [finish]: swatch } };
    }
    if (next !== wall) changed = true;
    return next;
  });
  return changed ? { ...level, walls } : level;
}
