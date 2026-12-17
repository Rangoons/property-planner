// Laying yard things on the terrain. Everything in the yard stores only 2D
// plan positions (ADR-0001); its heights come from here, from the terrain
// as it is right now. The same functions serve surfaces, fence runs and,
// later, the openings in a fence.

import { signedArea, triangulate } from './geometry';
import type { Terrain, Vec2 } from './model';
import { clipToConvex } from './stairs';
import { isFlat, terrainHeight } from './terrain';

const EPSILON = 1e-6;

/** The distance, in feet, between the lines that draped things are cut along: half a terrain cell. */
export const drapeStep = (terrain: Terrain): number => terrain.cellSize / 2;

/** A triangle mesh over the plan with a ground height for each vertex. */
export interface DrapedMesh {
  /** x, y, h for each vertex, one after the other: plan position, then feet above the flat ground. */
  positions: number[];
  /** Three vertex numbers per triangle, counterclockwise from above. */
  indices: number[];
}

/**
 * Lays a polygon on the terrain: its outline (counterclockwise) is cut into
 * triangles, and the triangles along the lines of a grid of half a terrain
 * cell, so no triangle can reach across a hollow or a hump and float over
 * it. Every vertex is on the ground, and together the triangles cover
 * exactly the polygon. Flat ground is not cut at all.
 */
export function drapePolygon(outline: readonly Vec2[], terrain: Terrain): DrapedMesh {
  const positions: number[] = [];
  const indices: number[] = [];
  const known = new Map<string, number>();
  const vertex = (point: Vec2): number => {
    const key = `${Math.round(point.x * 1e5)},${Math.round(point.y * 1e5)}`;
    let index = known.get(key);
    if (index === undefined) {
      index = positions.length / 3;
      known.set(key, index);
      positions.push(point.x, point.y, terrainHeight(terrain, point));
    }
    return index;
  };
  const emit = (a: Vec2, b: Vec2, c: Vec2) => {
    if (Math.abs(signedArea([a, b, c])) > EPSILON) indices.push(vertex(a), vertex(b), vertex(c));
  };
  const flat = isFlat(terrain);
  const step = drapeStep(terrain);
  for (const triangle of triangulate(outline)) {
    if (flat) {
      emit(triangle[0]!, triangle[1]!, triangle[2]!);
      continue;
    }
    const xs = triangle.map((p) => p.x);
    const ys = triangle.map((p) => p.y);
    const [i0, i1] = [Math.floor(Math.min(...xs) / step), Math.ceil(Math.max(...xs) / step)];
    const [j0, j1] = [Math.floor(Math.min(...ys) / step), Math.ceil(Math.max(...ys) / step)];
    for (let i = i0; i < i1; i++) {
      for (let j = j0; j < j1; j++) {
        const cell = [
          { x: i * step, y: j * step },
          { x: (i + 1) * step, y: j * step },
          { x: (i + 1) * step, y: (j + 1) * step },
          { x: i * step, y: (j + 1) * step },
        ];
        const piece = clipToConvex(triangle, cell);
        for (let k = 1; k + 1 < piece.length; k++) emit(piece[0]!, piece[k]!, piece[k + 1]!);
      }
    }
  }
  return { positions, indices };
}

/** A point along a run laid on the ground. */
export interface GroundSample {
  /** Where it is on the plan. */
  at: Vec2;
  /** Feet from the start of the run, along the plan (never along the slope). */
  distance: number;
  /** The ground height there, in feet. */
  ground: number;
}

/**
 * The ground under a straight run from `from` to `to`: a sample at each end
 * and one wherever the run crosses a line of the half-cell grid, so the ground
 * between two neighboring samples is (very nearly) a straight slope. A rail
 * or a stone wall laid between samples follows the ground. For the span of a
 * gate or gap, use `profileBetween`.
 */
export function groundProfile(terrain: Terrain, from: Vec2, to: Vec2): GroundSample[] {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const stops = [0, 1];
  if (!isFlat(terrain) && length > EPSILON) {
    const step = drapeStep(terrain);
    for (const axis of ['x', 'y'] as const) {
      const a = from[axis];
      const d = to[axis] - a;
      if (Math.abs(d) < EPSILON) continue;
      const [lo, hi] = d > 0 ? [a, to[axis]] : [to[axis], a];
      for (let line = Math.floor(lo / step) + 1; line * step < hi - EPSILON; line++) stops.push((line * step - a) / d);
    }
  }
  stops.sort((a, b) => a - b);
  const samples: GroundSample[] = [];
  for (const t of stops) {
    const distance = t * length;
    const previous = samples[samples.length - 1];
    if (previous && distance - previous.distance < EPSILON) continue;
    const at = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
    samples.push({ at, distance, ground: terrainHeight(terrain, at) });
  }
  return samples;
}

/**
 * The part of a run's profile between two distances along it, with a sample
 * at each cut. For the opening in a fence: a gate or gap draped over the
 * ground it spans.
 */
export function profileBetween(terrain: Terrain, from: Vec2, to: Vec2, start: number, end: number): GroundSample[] {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  if (length < EPSILON || end <= start) return [];
  const point = (distance: number): Vec2 => ({ x: from.x + ((to.x - from.x) * distance) / length, y: from.y + ((to.y - from.y) * distance) / length });
  const inner = groundProfile(terrain, from, to).filter((s) => s.distance > start + EPSILON && s.distance < end - EPSILON);
  return [start, ...inner.map((s) => s.distance), end].map((distance) => {
    const at = point(distance);
    return { at, distance, ground: terrainHeight(terrain, at) };
  });
}
