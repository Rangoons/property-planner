// The yard (ADR-0001): everything a plan has outside its buildings. It
// belongs to the plan, not to a level, and stores only 2D positions, so the
// height of everything in it can come from the terrain.
//
// Every function here takes a yard and returns the next one, or the same
// object when nothing changes, so the editor can tell a no-op from an edit.

import { drapePolygon, type DrapedMesh } from './draping';
import { centroid, signedArea, withoutRepeats } from './geometry';
import type { DeckRect, Id, Level, Surface, SurfaceGeometry, SwatchId, Terrain, Vec2, Yard } from './model';
import { swatchName } from './swatches';
import { flatTerrain, terrainHeight } from './terrain';
import { formatArea, formatLength } from './units';

/** Outdoor points snap to a 1 ft grid, at any angle. */
export const OUTDOOR_GRID = 1;

/** A plan's yard before anything is drawn in it. */
export const emptyYard = (): Yard => ({ surfaces: [], fences: [], items: [], terrain: flatTerrain() });

/** How close, in feet, the pointer must be to a yard point or house or deck corner to snap onto it. */
export const OUTDOOR_SNAP_DISTANCE = 0.75;

/** Snaps a point to the outdoor grid. */
export function snapOutdoor(point: Vec2): Vec2 {
  const snap = (n: number) => Math.round(n / OUTDOOR_GRID) * OUTDOOR_GRID + 0; // + 0 turns -0 into 0
  return { x: snap(point.x), y: snap(point.y) };
}

/** What the outdoor snapping rule snaps to and measures from. */
export interface OutdoorSnap {
  /** Points to snap onto when the pointer is near one: yard points and house and deck corners (see `outdoorAnchors`). */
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

/** The points the user placed to draw a surface: its outline's corners, or a path's centerline points. */
export const surfaceAnchors = (surface: Surface): Vec2[] => (surface.geometry.kind === 'path' ? surface.geometry.centerline : surface.geometry.outline);

/** The points a new outdoor point can snap onto: the corners of the plan's houses (walls and decks, on every level) and the points of its surfaces and fences. */
export function outdoorAnchors(levels: readonly Level[], yard: Yard): Vec2[] {
  const deckCorners = (rect: DeckRect): Vec2[] => [
    { x: rect.x0, y: rect.y0 },
    { x: rect.x1, y: rect.y0 },
    { x: rect.x1, y: rect.y1 },
    { x: rect.x0, y: rect.y1 },
  ];
  return [
    ...levels.flatMap((level) => level.corners.map((corner) => corner.position)),
    ...levels.flatMap((level) => level.decks.flatMap((deck) => deck.rects.flatMap(deckCorners))),
    ...yard.surfaces.flatMap(surfaceAnchors),
    ...yard.fences.flatMap((fence) => fence.points),
  ];
}

/** What the Surface tool draws: a shape corner by corner (or a dragged rectangle), or a path along a centerline. */
export type SurfaceKind = 'shape' | 'path';

/** The width a path is drawn with until another is set, in feet. */
export const DEFAULT_PATH_WIDTH = 6;

/** A path can't be narrower than this, in feet. */
export const MIN_PATH_WIDTH = 0.5;
/** A path can't be wider than this, in feet. */
export const MAX_PATH_WIDTH = 100;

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
  const geometry = surface.geometry;
  return geometry.kind === 'path' ? pathOutline(geometry.centerline, geometry.width) : geometry.outline;
}

/** Corners of a path are rounded with arcs this many times as wide as the path (the inside of the bend then has a radius of half the width). */
const PATH_CORNER_RADIUS_PER_WIDTH = 1;
/** Arcs are drawn in steps of this many radians. */
const ARC_STEP = Math.PI / 36;

/**
 * The ground a path covers, counterclockwise; empty when the centerline goes
 * nowhere.
 *
 * Corners round off automatically: the centerline turns along an arc, and the
 * outline runs a half width either side of that. The outline is one simple
 * polygon, so its area counts every bit of ground once, with no overlap at the
 * inside of a turn and no gap at the outside. When two stretches are too short
 * for the arc, it tightens, and an inside that would fold over itself comes to
 * a point instead.
 */
export function pathOutline(centerline: readonly Vec2[], width: number): Vec2[] {
  const points = withoutRepeats(centerline);
  if (points.length < 2) return [];
  const half = width / 2;
  const unit = (from: Vec2, to: Vec2): Vec2 => {
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    return { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
  };
  const leftOf = (u: Vec2): Vec2 => ({ x: -u.y, y: u.x });
  const along = (p: Vec2, n: Vec2, distance: number): Vec2 => ({ x: p.x + n.x * distance, y: p.y + n.y * distance });
  const sides: Record<1 | -1, Vec2[]> = { 1: [], [-1]: [] };

  const first = points[0]!;
  const startNormal = leftOf(unit(first, points[1]!));
  for (const side of [1, -1] as const) sides[side].push(along(first, startNormal, side * half));

  for (let i = 1; i < points.length - 1; i++) {
    const before = points[i - 1]!;
    const corner = points[i]!;
    const after = points[i + 1]!;
    const u = unit(before, corner);
    const v = unit(corner, after);
    const turn = Math.atan2(u.x * v.y - u.y * v.x, u.x * v.x + u.y * v.y); // signed, left turns positive
    const bend = Math.abs(turn);
    if (bend < 1e-3 || bend > Math.PI - 1e-3) {
      // Straight on, or doubling back: a square end for each side, no arc.
      if (bend > 1e-3) {
        for (const side of [1, -1] as const) {
          sides[side].push(along(corner, leftOf(u), side * half), along(corner, leftOf(v), side * half));
        }
      }
      continue;
    }
    const reach = Math.tan(bend / 2);
    const room = Math.min(Math.hypot(corner.x - before.x, corner.y - before.y), Math.hypot(after.x - corner.x, after.y - corner.y)) / 2;
    const radius = Math.min(width * PATH_CORNER_RADIUS_PER_WIDTH, room / reach);
    const from = { x: corner.x - u.x * radius * reach, y: corner.y - u.y * radius * reach };
    const toward = Math.sign(turn) as 1 | -1; // the side the arc's center is on
    const center = along(from, leftOf(u), toward * radius);
    const startAngle = Math.atan2(from.y - center.y, from.x - center.x);
    const steps = Math.max(1, Math.ceil(bend / ARC_STEP));
    for (const side of [1, -1] as const) {
      const distance = side === toward ? radius - half : radius + half; // inside or outside of the bend
      if (distance <= 1e-9) {
        // The inside would fold over itself: it comes to a point where the two edges meet.
        const nu = leftOf(u);
        const nv = leftOf(v);
        const k = (side * half) / (1 + nu.x * nv.x + nu.y * nv.y);
        sides[side].push({ x: corner.x + (nu.x + nv.x) * k, y: corner.y + (nu.y + nv.y) * k });
        continue;
      }
      for (let step = 0; step <= steps; step++) {
        const angle = startAngle + (turn * step) / steps;
        sides[side].push({ x: center.x + Math.cos(angle) * distance, y: center.y + Math.sin(angle) * distance });
      }
    }
  }

  const last = points[points.length - 1]!;
  const endNormal = leftOf(unit(points[points.length - 2]!, last));
  for (const side of [1, -1] as const) sides[side].push(along(last, endNormal, side * half));
  const outline = [...sides[1], ...sides[-1].reverse()];
  return signedArea(outline) < 0 ? outline.reverse() : outline;
}

/** Where a surface's label goes: a shape's centroid; for a path the middle of its centerline, which stays on the path however it bends. */
function labelPoint(surface: Surface, outline: Vec2[]): Vec2 {
  const geometry = surface.geometry;
  if (geometry.kind !== 'path') return centroid(outline);
  const line = geometry.centerline;
  const lengths = line.slice(1).map((p, i) => Math.hypot(p.x - line[i]!.x, p.y - line[i]!.y));
  let remaining = lengths.reduce((a, b) => a + b, 0) / 2;
  for (const [i, length] of lengths.entries()) {
    if (remaining <= length || i === lengths.length - 1) {
      const t = length === 0 ? 0 : remaining / length;
      return { x: line[i]!.x + (line[i + 1]!.x - line[i]!.x) * t, y: line[i]!.y + (line[i + 1]!.y - line[i]!.y) * t };
    }
    remaining -= length;
  }
  return centroid(outline);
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
  /** The width in feet when this is a path, else null. */
  pathWidth: number | null;
  /** Where the label goes. */
  center: Vec2;
  /** 0 for the surface at the back, counting up to the one on top. */
  layer: number;
  /** The ground height at each outline point, in feet. */
  outlineHeights: number[];
  /**
   * The surface laid on the terrain: triangles no bigger than half a terrain
   * cell, each corner on the ground, covering exactly the outline. Flat ground
   * gives plain triangles at height 0. Areas and labels stay plan measurements.
   */
  mesh: DrapedMesh;
}

/** The text for a size with an area, e.g. "Vegetable garden · 800 sq ft". */
const labelOf = (name: string, area: number) => `${name} · ${formatArea(area)}`;

/** A surface being dragged: where the pointer grabbed it, and how far it has moved so far (in whole feet). */
export interface SurfaceMove {
  surfaceId: Id;
  from: Vec2;
  by: Vec2;
}

/** Each surface's draped mesh and heights, kept until the surface or the terrain changes. */
const drapedSurfaces = new WeakMap<Surface, { terrain: Terrain; outlineHeights: number[]; mesh: DrapedMesh; outline: Vec2[] }>();

/** The surfaces to draw, from the back to the top, lying on the yard's terrain. */
export function surfaceViews(yard: Yard, moving?: SurfaceMove | null): SurfaceView[] {
  return yard.surfaces.map((surface, layer) => {
    const shifted = moving?.surfaceId === surface.id ? moved(surface, moving.by) : surface;
    let cached = shifted === surface ? drapedSurfaces.get(surface) : undefined;
    if (!cached || cached.terrain !== yard.terrain) {
      const outline = surfaceOutline(shifted);
      cached = {
        terrain: yard.terrain,
        outline,
        outlineHeights: outline.map((corner) => terrainHeight(yard.terrain, corner)),
        mesh: drapePolygon(outline, yard.terrain),
      };
      if (shifted === surface) drapedSurfaces.set(surface, cached);
    }
    const { outline, outlineHeights, mesh } = cached;
    const area = Math.abs(signedArea(outline));
    const name = surface.name?.trim() ?? '';
    return {
      surfaceId: surface.id,
      name,
      material: surface.material,
      materialName: swatchName(surface.material),
      outline,
      area,
      label: labelOf(name || swatchName(surface.material), area),
      center: labelPoint(shifted, outline),
      pathWidth: shifted.geometry.kind === 'path' ? shifted.geometry.width : null,
      layer,
      outlineHeights,
      mesh,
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

/** A path being clicked out: the centerline so far, and the width it will have. */
export interface PathPreview {
  kind: 'path';
  corners: Vec2[];
  cursor: Vec2;
  width: number;
  /** The ground the path covers if it ended at the cursor; empty before there are two points. */
  outline: Vec2[];
  /** Square feet of that ground. */
  area: number;
  /** The last stretch's length, and the running area, e.g. `20' · 120 sq ft`. */
  label: string;
}

export type SurfaceToolPreview = RectanglePreview | ShapePreview | PathPreview;

export function pathPreview({ corners, cursor }: ShapeDraft, width: number): PathPreview {
  const last = corners[corners.length - 1]!;
  const geometry = pathGeometry([...corners, cursor], width);
  const outline = geometry?.kind === 'path' ? pathOutline(geometry.centerline, width) : [];
  const area = Math.abs(signedArea(outline));
  const edge = formatLength(Math.hypot(cursor.x - last.x, cursor.y - last.y));
  return { kind: 'path', corners, cursor, width, outline, area, label: outline.length ? `${edge} · ${formatArea(area)}` : edge };
}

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
  const distinct = withoutRepeats(corners);
  const first = distinct[0];
  const last = distinct[distinct.length - 1];
  if (first && last && distinct.length > 1 && first.x === last.x && first.y === last.y) distinct.pop();
  if (distinct.length < 3) return null;
  const area = signedArea(distinct);
  if (Math.abs(area) < 1e-6) return null;
  return area > 0 ? distinct : distinct.reverse();
}

/** The geometry a shape closed on these corners makes, or null when they enclose nothing. */
export function shapeGeometry(corners: readonly Vec2[]): SurfaceGeometry | null {
  const outline = shapeOutline(corners);
  return outline && { kind: 'shape', outline };
}

/** The geometry a path through these points makes, or null when they go nowhere or the width isn't one a path can have. */
export function pathGeometry(points: readonly Vec2[], width: number): SurfaceGeometry | null {
  const centerline = withoutRepeats(points);
  if (centerline.length < 2 || !(width >= MIN_PATH_WIDTH && width <= MAX_PATH_WIDTH)) return null;
  return { kind: 'path', centerline, width };
}

/** Whether a geometry has what its kind needs; the editor refuses to add a surface without. */
export function validGeometry(geometry: SurfaceGeometry): boolean {
  return geometry.kind === 'path'
    ? geometry.centerline.length >= 2 && geometry.width >= MIN_PATH_WIDTH && geometry.width <= MAX_PATH_WIDTH
    : geometry.outline.length >= 3;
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
  const shift = (p: Vec2) => ({ x: p.x + by.x, y: p.y + by.y });
  const geometry = surface.geometry;
  return { ...surface, geometry: geometry.kind === 'path' ? { ...geometry, centerline: geometry.centerline.map(shift) } : { ...geometry, outline: geometry.outline.map(shift) } };
}

/** Whether a surface is a path, which has a width. */
export const isPath = (yard: Yard, surfaceId: Id): boolean => yard.surfaces.find((s) => s.id === surfaceId)?.geometry.kind === 'path';

/** Gives a path a new width; its corners round off to match. Unchanged for a surface that isn't a path, or a width a path can't have. */
export const setPathWidth = (yard: Yard, surfaceId: Id, width: number): Yard =>
  editSurface(yard, surfaceId, (surface) => {
    const geometry = surface.geometry;
    if (geometry.kind !== 'path' || geometry.width === width || !(width >= MIN_PATH_WIDTH && width <= MAX_PATH_WIDTH)) return surface;
    return { ...surface, geometry: { ...geometry, width } };
  });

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
