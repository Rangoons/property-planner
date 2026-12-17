// The yard (ADR-0001): everything a plan has outside its buildings. It
// belongs to the plan, not to a level, and stores only 2D positions, so the
// height of everything in it can come from the terrain.
//
// Every function here takes a yard and returns the next one, or the same
// object when nothing changes, so the editor can tell a no-op from an edit.

import { centroid, signedArea } from './geometry';
import type { Id, Surface, SwatchId, Vec2, Yard } from './model';
import { swatchById } from './swatches';
import { flatTerrain } from './terrain';
import { formatArea, formatLength } from './units';

/** Outdoor points snap to a 1 ft grid, at any angle. */
export const OUTDOOR_GRID = 1;

/** A plan's yard before anything is drawn in it. */
export const emptyYard = (): Yard => ({ surfaces: [], terrain: flatTerrain() });

/** Snaps a point to the outdoor grid. */
export function snapOutdoor(point: Vec2): Vec2 {
  const snap = (n: number) => Math.round(n / OUTDOOR_GRID) * OUTDOOR_GRID + 0; // + 0 turns -0 into 0
  return { x: snap(point.x), y: snap(point.y) };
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

/** What the Surface tool shows while a rectangle is dragged out. */
export interface SurfaceToolPreview {
  /** Opposite corners, after snapping. */
  from: Vec2;
  to: Vec2;
  area: number;
  /** e.g. `40' × 20' · 800 sq ft` */
  label: string;
}

export function surfacePreview(from: Vec2, to: Vec2): SurfaceToolPreview {
  const width = Math.abs(to.x - from.x);
  const length = Math.abs(to.y - from.y);
  const area = width * length;
  return { from, to, area, label: `${formatLength(width)} × ${formatLength(length)} · ${formatArea(area)}` };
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
