// The yard (ADR-0001): everything a plan has outside its buildings. It
// belongs to the plan, not to a level, and stores only 2D positions, so the
// height of everything in it can come from the terrain.
//
// Every function here takes a yard and returns the next one, or the same
// object when nothing changes, so the editor can tell a no-op from an edit.

import { centroid, signedArea } from './geometry';
import type { Id, Level, Surface, SwatchId, Vec2, Yard } from './model';
import { swatchById } from './swatches';
import { flatTerrain } from './terrain';
import { formatArea, formatLength } from './units';

/** Outdoor points snap to a 1 ft grid, at any angle. */
export const OUTDOOR_GRID = 1;

/** A plan's yard before anything is drawn in it. */
export const emptyYard = (): Yard => ({ surfaces: [], items: [], terrain: flatTerrain() });

/** How close, in feet, the pointer must be to a yard point or house corner to snap onto it. */
export const OUTDOOR_SNAP_DISTANCE = 0.75;

/** Snaps a point to the outdoor grid. */
export function snapOutdoor(point: Vec2): Vec2 {
  const snap = (n: number) => Math.round(n / OUTDOOR_GRID) * OUTDOOR_GRID + 0; // + 0 turns -0 into 0
  return { x: snap(point.x), y: snap(point.y) };
}

/** What the outdoor snapping rule snaps to and measures from. */
export interface OutdoorSnap {
  /** Points to snap onto when the pointer is near one: yard points and house corners (see `outdoorAnchors`). */
  anchors?: readonly Vec2[];
  /** The previous point of what is being drawn. Shift locks the edge from here. */
  from?: Vec2 | null;
  /** Shift: lock the edge from `from` to the nearest 45° step. */
  lock45?: boolean;
}

/**
 * The outdoor snapping rule, shared by every yard drawing tool (surfaces,
 * fences):
 *
 * - With Shift (`lock45`) and a previous point, the edge locks to the nearest
 *   0°, 45°, 90°... step from that point, in whole feet along the axis, or
 *   whole feet in both directions on a diagonal.
 * - Otherwise a point within `OUTDOOR_SNAP_DISTANCE` of an anchor (a yard
 *   point or house corner) lands on the nearest one.
 * - Otherwise it snaps to the 1 ft grid, at any angle.
 */
export function snapOutdoorPoint(point: Vec2, { anchors = [], from = null, lock45 = false }: OutdoorSnap = {}): Vec2 {
  if (lock45 && from) return lockTo45(from, point);
  let nearest: Vec2 | null = null;
  let nearestDistance = OUTDOOR_SNAP_DISTANCE;
  for (const anchor of anchors) {
    const distance = Math.hypot(anchor.x - point.x, anchor.y - point.y);
    if (distance <= nearestDistance) {
      nearest = anchor;
      nearestDistance = distance;
    }
  }
  return nearest ?? snapOutdoor(point);
}

function lockTo45(from: Vec2, point: Vec2): Vec2 {
  const dx = point.x - from.x;
  const dy = point.y - from.y;
  const step = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
  const direction = { x: Math.round(Math.cos((step * Math.PI) / 4)), y: Math.round(Math.sin((step * Math.PI) / 4)) };
  if (direction.x !== 0 && direction.y !== 0) {
    // Along a diagonal, equal whole steps in x and y.
    const along = (dx * direction.x + dy * direction.y) / 2;
    const feet = Math.round(along / OUTDOOR_GRID) * OUTDOOR_GRID;
    return { x: from.x + direction.x * feet + 0, y: from.y + direction.y * feet + 0 };
  }
  // Along an axis, the coordinate that changes lands on the grid.
  return direction.x !== 0 ? { x: snapOutdoor(point).x, y: from.y } : { x: from.x, y: snapOutdoor(point).y };
}

/** The points a new outdoor point can snap onto: the corners of the plan's houses (every level) and the points of its surfaces. */
export function outdoorAnchors(levels: readonly Level[], yard: Yard): Vec2[] {
  return [...levels.flatMap((level) => level.corners.map((corner) => corner.position)), ...yard.surfaces.flatMap(surfaceOutline)];
}

/** The four corners of the rectangle between two opposite corners, counterclockwise; null when it has no width or no length. */
export function rectangleOutline(from: Vec2, to: Vec2): Vec2[] | null {
  const [x0, x1] = from.x < to.x ? [from.x, to.x] : [to.x, from.x];
  const [y0, y1] = from.y < to.y ? [from.y, to.y] : [to.y, from.y];
  if (x0 === x1 || y0 === y1) return null;
  return [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ];
}

/** The ground a surface covers, as a counterclockwise polygon. Every kind of surface reports one, and area and drawing use it. */
export function surfaceOutline(surface: Surface): Vec2[] {
  return surface.geometry.outline;
}

/** What to draw for one surface. */
export interface SurfaceView {
  surfaceId: Id;
  /** The name the user gave it, or '' when it has none. */
  name: string;
  material: SwatchId;
  /** e.g. "Gravel". */
  materialName: string;
  /** The covered ground, counterclockwise. */
  outline: Vec2[];
  /** Square feet. Overlaps with other surfaces aren't subtracted. */
  area: number;
  /** The name (or the material) and the area, e.g. "Gravel · 2,140 sq ft". */
  label: string;
  /** Where the label goes. */
  center: Vec2;
  /** 0 for the surface at the back, counting up to the one on top. */
  layer: number;
}

const materialName = (material: SwatchId) => swatchById(material)?.name ?? material;

/** The text for a size with an area, e.g. "Vegetable garden · 800 sq ft". */
const labelOf = (name: string, area: number) => `${name} · ${formatArea(area)}`;

/** A surface being dragged: where the pointer grabbed it, and how far it has moved so far (in whole feet). */
export interface SurfaceMove {
  surfaceId: Id;
  from: Vec2;
  by: Vec2;
}

/** The surfaces to draw, from the back to the top. */
export function surfaceViews(yard: Yard, moving?: SurfaceMove | null): SurfaceView[] {
  return yard.surfaces.map((surface, layer) => {
    const shifted = moving?.surfaceId === surface.id ? moved(surface, moving.by) : surface;
    const outline = surfaceOutline(shifted);
    const area = Math.abs(signedArea(outline));
    const name = surface.name?.trim() ?? '';
    return {
      surfaceId: surface.id,
      name,
      material: surface.material,
      materialName: materialName(surface.material),
      outline,
      area,
      label: labelOf(name || materialName(surface.material), area),
      center: centroid(outline),
      layer,
    };
  });
}

/** What the Surface tool shows while a rectangle is dragged out, or a shape is clicked out corner by corner. */
export interface RectanglePreview {
  kind: 'rectangle';
  /** Opposite corners, after snapping. */
  from: Vec2;
  to: Vec2;
  area: number;
  /** e.g. `40' × 20' · 800 sq ft` */
  label: string;
}

export function surfacePreview(from: Vec2, to: Vec2): RectanglePreview {
  const width = Math.abs(to.x - from.x);
  const length = Math.abs(to.y - from.y);
  const area = width * length;
  return { kind: 'rectangle', from, to, area, label: `${formatLength(width)} × ${formatLength(length)} · ${formatArea(area)}` };
}

/** A shape being clicked out corner by corner: the corners placed so far, and where the next one would go. */
export interface ShapeDraft {
  corners: Vec2[];
  cursor: Vec2;
}

export interface ShapePreview {
  kind: 'shape';
  corners: Vec2[];
  /** Where the next corner would land; the last corner until the pointer moves. */
  cursor: Vec2;
  /** The area of the shape if it were closed now. */
  area: number;
  /** The last edge's length, and the running area once there is one, e.g. `20' · 300 sq ft`. */
  label: string;
}

export type SurfaceToolPreview = RectanglePreview | ShapePreview;

export function shapePreview({ corners, cursor }: ShapeDraft): ShapePreview {
  const points = [...corners, cursor];
  const last = corners[corners.length - 1]!;
  const edge = formatLength(Math.hypot(cursor.x - last.x, cursor.y - last.y));
  const area = points.length >= 3 ? Math.abs(signedArea(points)) : 0;
  return { kind: 'shape', corners, cursor, area, label: points.length >= 3 ? `${edge} · ${formatArea(area)}` : edge };
}

/**
 * The outline for a shape closed on these corners: counterclockwise, without
 * repeated points. Null when the corners enclose nothing.
 */
export function shapeOutline(corners: readonly Vec2[]): Vec2[] | null {
  const distinct = corners.filter((c, i) => i === 0 || c.x !== corners[i - 1]!.x || c.y !== corners[i - 1]!.y);
  const first = distinct[0];
  const last = distinct[distinct.length - 1];
  if (first && last && distinct.length > 1 && first.x === last.x && first.y === last.y) distinct.pop();
  if (distinct.length < 3) return null;
  const area = signedArea(distinct);
  if (Math.abs(area) < 1e-6) return null;
  return area > 0 ? distinct : distinct.reverse();
}

export const hasSurface = (yard: Yard, surfaceId: Id) => yard.surfaces.some((s) => s.id === surfaceId);

/** Puts a surface on top of the others. */
export const addSurface = (yard: Yard, surface: Surface): Yard => ({ ...yard, surfaces: [...yard.surfaces, surface] });

export const removeSurface = (yard: Yard, surfaceId: Id): Yard =>
  hasSurface(yard, surfaceId) ? { ...yard, surfaces: yard.surfaces.filter((s) => s.id !== surfaceId) } : yard;

function editSurface(yard: Yard, surfaceId: Id, edit: (surface: Surface) => Surface): Yard {
  const surface = yard.surfaces.find((s) => s.id === surfaceId);
  if (!surface) return yard;
  const next = edit(surface);
  return next === surface ? yard : { ...yard, surfaces: yard.surfaces.map((s) => (s === surface ? next : s)) };
}

/** Gives a surface a name; an empty name takes it away, so the label shows the material again. */
export function renameSurface(yard: Yard, surfaceId: Id, name: string): Yard {
  const trimmed = name.trim();
  return editSurface(yard, surfaceId, (surface) => {
    if ((surface.name ?? '') === trimmed) return surface;
    const { name: _, ...rest } = surface;
    return trimmed ? { ...rest, name: trimmed } : rest;
  });
}

export const setSurfaceMaterial = (yard: Yard, surfaceId: Id, material: SwatchId): Yard =>
  editSurface(yard, surfaceId, (surface) => (surface.material === material ? surface : { ...surface, material }));

function moved(surface: Surface, by: Vec2): Surface {
  const outline = surface.geometry.outline.map((p) => ({ x: p.x + by.x, y: p.y + by.y }));
  return { ...surface, geometry: { ...surface.geometry, outline } };
}

/** Slides a surface across the ground. */
export const moveSurface = (yard: Yard, surfaceId: Id, by: Vec2): Yard =>
  by.x === 0 && by.y === 0 ? yard : editSurface(yard, surfaceId, (surface) => moved(surface, by));

/** Moves a surface under all the others. */
export function sendSurfaceToBack(yard: Yard, surfaceId: Id): Yard {
  const index = yard.surfaces.findIndex((s) => s.id === surfaceId);
  if (index <= 0) return yard;
  const surface = yard.surfaces[index]!;
  return { ...yard, surfaces: [surface, ...yard.surfaces.filter((s) => s !== surface)] };
}
