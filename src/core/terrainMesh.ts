// Drawing the terrain: the sculpted ground as a triangle mesh, without the
// part under the house.

import { levelStack } from './levels';
import { roomFloors } from './rooms';
import type { Level, Plan, Terrain, Vec2 } from './model';
import { terrainHeight } from './terrain';

/** The box of nodes that aren't flat, one cell wider on every side so the ground eases down to 0; null for flat ground. */
export function terrainBounds(terrain: Terrain): { min: Vec2; max: Vec2 } | null {
  let min: Vec2 | null = null;
  let max: Vec2 | null = null;
  for (const key of Object.keys(terrain.heights)) {
    const [i, j] = key.split(',').map(Number) as [number, number];
    min = min ? { x: Math.min(min.x, i), y: Math.min(min.y, j) } : { x: i, y: j };
    max = max ? { x: Math.max(max.x, i), y: Math.max(max.y, j) } : { x: i, y: j };
  }
  if (!min || !max) return null;
  const cell = terrain.cellSize;
  return { min: { x: (min.x - 1) * cell, y: (min.y - 1) * cell }, max: { x: (max.x + 1) * cell, y: (max.y + 1) * cell } };
}

/**
 * The ground the house covers, as polygons: the rooms and the walls (with
 * their thickness) of the ground level and every level below it. The terrain
 * isn't drawn there. Upper levels aren't part of it, since the ground goes
 * on under an overhang.
 */
export function houseFootprint(plan: Plan): Vec2[][] {
  const polygons: Vec2[][] = [];
  const underGround = new Set(
    levelStack(plan)
      .filter((view) => view.underground || view.id === plan.groundLevelId)
      .map((view) => view.id),
  );
  for (const level of plan.levels) {
    if (!underGround.has(level.id)) continue;
    for (const floor of roomFloors(level)) polygons.push(floor.outline);
    polygons.push(...wallRectangles(level));
  }
  return polygons;
}

function wallRectangles(level: Level): Vec2[][] {
  const position = (id: string) => level.corners.find((c) => c.id === id)?.position;
  const rectangles: Vec2[][] = [];
  for (const wall of level.walls) {
    const a = position(wall.start);
    const b = position(wall.end);
    if (!a || !b) continue;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length === 0) continue;
    const half = wall.thickness / 2;
    const d = { x: ((b.x - a.x) / length) * half, y: ((b.y - a.y) / length) * half };
    const n = { x: -d.y, y: d.x };
    // Each end reaches half a thickness past the corner, so walls meeting there leave no notch.
    rectangles.push([
      { x: a.x - d.x - n.x, y: a.y - d.y - n.y },
      { x: b.x + d.x - n.x, y: b.y + d.y - n.y },
      { x: b.x + d.x + n.x, y: b.y + d.y + n.y },
      { x: a.x - d.x + n.x, y: a.y - d.y + n.y },
    ]);
  }
  return rectangles;
}

function insidePolygon(polygon: readonly Vec2[], point: Vec2): boolean {
  let inside = false;
  for (let i = 0, k = polygon.length - 1; i < polygon.length; k = i++) {
    const a = polygon[i]!;
    const b = polygon[k]!;
    if (a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** The terrain as a triangle mesh to draw. Plan coordinates in feet: x, y across the ground, h the height. */
export interface TerrainMesh {
  /** x, y, h for each vertex, one after the other. */
  positions: number[];
  /** Three vertex numbers per triangle, counterclockwise from above. */
  indices: number[];
  /** The ground the mesh covers. Outside it the ground is flat at 0. */
  min: Vec2;
  max: Vec2;
}

/** Most vertices a mesh may have; a wide sculpted area is drawn with coarser triangles. */
const MAX_VERTICES = 120_000;

/**
 * The mesh of the sculpted ground, with the triangles that lie inside the
 * `footprint` left out. Null for flat ground, which the plain ground covers.
 */
export function terrainMesh(terrain: Terrain, footprint: readonly (readonly Vec2[])[]): TerrainMesh | null {
  const bounds = terrainBounds(terrain);
  if (!bounds) return null;
  const { min, max } = bounds;
  let subdivisions = 4;
  const count = (k: number) => ((max.x - min.x) / terrain.cellSize) * k + 1;
  const countY = (k: number) => ((max.y - min.y) / terrain.cellSize) * k + 1;
  while (subdivisions > 1 && count(subdivisions) * countY(subdivisions) > MAX_VERTICES) subdivisions /= 2;
  const step = terrain.cellSize / subdivisions;
  const columns = Math.round((max.x - min.x) / step);
  const rows = Math.round((max.y - min.y) / step);
  const positions: number[] = [];
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= columns; c++) {
      const point = { x: min.x + c * step, y: min.y + r * step };
      positions.push(point.x, point.y, terrainHeight(terrain, point));
    }
  }
  const covered = (a: Vec2, b: Vec2, c: Vec2): boolean => {
    const middle = { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3 };
    return footprint.some((polygon) => insidePolygon(polygon, middle));
  };
  const at = (r: number, c: number): Vec2 => ({ x: min.x + c * step, y: min.y + r * step });
  const indices: number[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const v = r * (columns + 1) + c;
      const a = at(r, c);
      const b = at(r, c + 1);
      const d = at(r + 1, c + 1);
      const e = at(r + 1, c);
      if (!covered(a, b, d)) indices.push(v, v + 1, v + columns + 2);
      if (!covered(a, d, e)) indices.push(v, v + columns + 2, v + columns + 1);
    }
  }
  return { positions, indices, min, max };
}
