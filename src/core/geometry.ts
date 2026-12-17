// Plain 2D polygon math on the plan. Polygons are lists of points; rooms
// are counterclockwise (positive signed area) with y pointing "up".

import type { Vec2 } from './model';

export const EPSILON = 1e-6;

/** Rounds away floating-point noise (and turns -0 into 0) so computed coordinates compare cleanly. */
export const tidy = (n: number) => Math.round(n * 1e6) / 1e6 + 0;

const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });
const cross = (a: Vec2, b: Vec2) => a.x * b.y - a.y * b.x;
export const samePoint = (a: Vec2, b: Vec2) => Math.abs(a.x - b.x) < EPSILON && Math.abs(a.y - b.y) < EPSILON;
/** The points with each one that exactly repeats the one before it left out. */
export const withoutRepeats = (points: readonly Vec2[]): Vec2[] => points.filter((p, i) => i === 0 || p.x !== points[i - 1]!.x || p.y !== points[i - 1]!.y);
const at = <T>(list: readonly T[], i: number): T => list[((i % list.length) + list.length) % list.length]!;

export function signedArea(polygon: readonly Vec2[]): number {
  let sum = 0;
  polygon.forEach((p, i) => (sum += cross(p, at(polygon, i + 1))));
  return sum / 2;
}

export function centroid(polygon: readonly Vec2[]): Vec2 {
  const area = signedArea(polygon);
  if (Math.abs(area) < EPSILON) {
    const n = polygon.length || 1;
    return {
      x: polygon.reduce((s, p) => s + p.x, 0) / n,
      y: polygon.reduce((s, p) => s + p.y, 0) / n,
    };
  }
  let cx = 0;
  let cy = 0;
  polygon.forEach((p, i) => {
    const q = at(polygon, i + 1);
    const f = cross(p, q);
    cx += (p.x + q.x) * f;
    cy += (p.y + q.y) * f;
  });
  return { x: cx / (6 * area), y: cy / (6 * area) };
}

/** A polygon corner with a value carried by the edge leaving it, such as wall thickness. */
export interface TaggedPoint<T> {
  point: Vec2;
  edge: T;
}

/**
 * Removes corners that don't turn: straight-through points and the
 * there-and-back spikes left by walls that stick out into a room.
 */
export function simplify<T>(polygon: readonly TaggedPoint<T>[]): TaggedPoint<T>[] {
  let points = [...polygon];
  let changed = true;
  while (changed && points.length >= 3) {
    changed = false;
    for (let i = 0; i < points.length; i++) {
      const prev = at(points, i - 1).point;
      const cur = at(points, i).point;
      const next = at(points, i + 1).point;
      if (samePoint(prev, next)) {
        // A spike prev → cur → prev: drop cur and the first prev.
        const drop = new Set([i, (i - 1 + points.length) % points.length]);
        points = points.filter((_, j) => !drop.has(j));
        changed = true;
        break;
      }
      const din = sub(cur, prev);
      const dout = sub(next, cur);
      if (samePoint(prev, cur) || Math.abs(cross(din, dout)) < EPSILON * Math.hypot(din.x, din.y) * Math.hypot(dout.x, dout.y)) {
        // Straight through: the edge into cur now runs on to next.
        points.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return points.length >= 3 ? points : [];
}

/** Moves each edge of a counterclockwise polygon inward by its own distance. */
export function inset(polygon: readonly TaggedPoint<number>[]): Vec2[] {
  const lines = polygon.map(({ point, edge }, i) => {
    const d = sub(at(polygon, i + 1).point, point);
    const len = Math.hypot(d.x, d.y);
    const dir = { x: d.x / len, y: d.y / len };
    const normal = { x: -dir.y, y: dir.x };
    return { origin: { x: point.x + normal.x * edge, y: point.y + normal.y * edge }, dir };
  });
  return lines.map((line, i) => {
    const prev = at(lines, i - 1);
    const denom = cross(prev.dir, line.dir);
    if (Math.abs(denom) < EPSILON) return line.origin;
    const t = cross(sub(line.origin, prev.origin), line.dir) / denom;
    return { x: prev.origin.x + prev.dir.x * t, y: prev.origin.y + prev.dir.y * t };
  });
}

/** Splits a simple counterclockwise polygon into triangles. */
export function triangulate(polygon: readonly Vec2[]): Vec2[][] {
  const points = [...polygon];
  const triangles: Vec2[][] = [];
  let guard = points.length * points.length;
  while (points.length > 3 && guard-- > 0) {
    for (let i = 0; i < points.length; i++) {
      const a = at(points, i - 1);
      const b = at(points, i);
      const c = at(points, i + 1);
      const turn = cross(sub(b, a), sub(c, b));
      if (Math.abs(turn) <= EPSILON) {
        // A corner in a straight line adds no area; drop it so it can't stall the rest.
        points.splice(i, 1);
        break;
      }
      if (turn < 0) continue;
      const blocked = points.some(
        (p) => p !== a && p !== b && p !== c && !samePoint(p, a) && !samePoint(p, b) && !samePoint(p, c) && pointInTriangle(p, a, b, c),
      );
      if (blocked) continue;
      triangles.push([a, b, c]);
      points.splice(i, 1);
      break;
    }
  }
  if (points.length === 3) triangles.push(points);
  return triangles;
}

function pointInTriangle(p: Vec2, a: Vec2, b: Vec2, c: Vec2): boolean {
  return (
    // On an edge counts as inside: an ear with another corner on its edge would cut across it.
    cross(sub(b, a), sub(p, a)) >= -EPSILON &&
    cross(sub(c, b), sub(p, b)) >= -EPSILON &&
    cross(sub(a, c), sub(p, c)) >= -EPSILON
  );
}

/** Clips any polygon to a convex counterclockwise one (Sutherland–Hodgman). */
function clipToConvex(subject: readonly Vec2[], clip: readonly Vec2[]): Vec2[] {
  let output = [...subject];
  clip.forEach((c1, i) => {
    const c2 = at(clip, i + 1);
    const edge = sub(c2, c1);
    const inside = (p: Vec2) => cross(edge, sub(p, c1)) >= -EPSILON;
    const input = output;
    output = [];
    input.forEach((p, j) => {
      const q = at(input, j + 1);
      if (inside(p)) output.push(p);
      if (inside(p) !== inside(q)) {
        const d = sub(q, p);
        const t = cross(edge, sub(c1, p)) / cross(edge, d);
        output.push({ x: p.x + d.x * t, y: p.y + d.y * t });
      }
    });
  });
  return output;
}

/** The area two simple counterclockwise polygons have in common. */
export function overlapArea(a: readonly Vec2[], b: readonly Vec2[]): number {
  return triangulate(a).reduce((sum, triangle) => {
    const piece = clipToConvex(b, triangle);
    return sum + (piece.length >= 3 ? Math.abs(signedArea(piece)) : 0);
  }, 0);
}
