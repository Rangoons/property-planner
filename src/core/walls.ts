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
  splitWall(wall: Wall, point: Vec2): void {
    const corner = this.cornerAt(point);
    const first: Wall = { ...wall, end: corner };
    const second: Wall = { ...wall, id: this.newId(), start: corner, left: { ...wall.left }, right: { ...wall.right } };
    this.walls.splice(this.walls.indexOf(wall), 1, first, second);
  }

  addSegment(a: Vec2, b: Vec2, thickness: number): void {
    if (samePoint(a, b)) return;
    const stops: Vec2[] = [a, b];

    for (const wall of [...this.walls]) {
      const c = this.position(wall.start);
      const d = this.position(wall.end);
      for (const point of meetingPoints(a, b, c, d)) {
        stops.push(point);
        if (!samePoint(point, c) && !samePoint(point, d)) this.splitWall(wall, point);
      }
    }
    // Existing corners lying on the new segment, such as ends of split walls.
    for (const corner of this.corners) {
      if (paramOnSegment(corner.position, a, b) !== null) stops.push(corner.position);
    }

    const ordered = stops
      .map((point) => ({ point, t: paramOnSegment(point, a, b) ?? 0 }))
      .sort((x, y) => x.t - y.t)
      .filter((stop, i, all) => i === 0 || !samePoint(stop.point, all[i - 1]!.point));

    for (let i = 0; i + 1 < ordered.length; i++) {
      const start = this.cornerAt(ordered[i]!.point);
      const end = this.cornerAt(ordered[i + 1]!.point);
      const exists = this.walls.some(
        (w) => (w.start === start && w.end === end) || (w.start === end && w.end === start),
      );
      if (!exists) this.walls.push({ id: this.newId(), start, end, thickness, left: {}, right: {} });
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

const snapLength = (n: number) => Math.round(n / GRID_SIZE) * GRID_SIZE + 0;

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

/** A wall as a box to draw: a footprint on the plan plus a height. */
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
  /** Finishes on each face, relative to start→end. */
  left: WallFinish;
  right: WallFinish;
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
    return {
      wallId: wall.id,
      start,
      end,
      thickness: wall.thickness,
      height,
      center: { x: (start.x + end.x) / 2 + dir.x * shift, y: (start.y + end.y) / 2 + dir.y * shift },
      length: length + back + forward,
      angle: Math.atan2(dir.y, dir.x),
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
    return stub ? { ...solid, height: Math.min(solid.height, WALL_STUB_HEIGHT) } : solid;
  });
}

/** Sets the paint on wall faces. */
export function paintWallFaces(level: Level, faces: readonly WallFace[], paint: SwatchId): Level {
  const sides = new Map<Id, Set<WallSide>>();
  for (const { wallId, side } of faces) sides.set(wallId, (sides.get(wallId) ?? new Set()).add(side));
  let changed = false;
  const walls = level.walls.map((wall) => {
    const paintSides = sides.get(wall.id);
    if (!paintSides) return wall;
    let next = wall;
    for (const side of paintSides) {
      if (next[side].paint === paint) continue;
      next = { ...next, [side]: { ...next[side], paint } };
    }
    if (next !== wall) changed = true;
    return next;
  });
  return changed ? { ...level, walls } : level;
}
