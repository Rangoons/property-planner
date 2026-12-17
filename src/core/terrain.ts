// The terrain (ADR-0001): the shape of the ground in a plan's yard, a height
// field sculpted with brushes. Everything outdoors takes its height from it.
//
// The field is a coarse grid of heights, one node every `cellSize` feet,
// anchored at the plan's origin: node (i, j) sits at (i * cellSize, j *
// cellSize). Only nodes that are not at height 0 are stored, so untouched
// ground costs nothing and a saved or exported plan holds just what was
// sculpted. The height anywhere is a bilinear blend of the four nodes around
// it, so the ground is continuous and a node that isn't stored is 0.
//
// Height 0 is the ground level's floor. Sculpting is limited to the satellite
// image's extent, and eases off towards its edge, so past the edge the ground
// is 0 and there is no cliff.
//
// Brushes are functions from a node's height to its next height (BRUSHES),
// so another brush is one more entry. Pure functions: each
// takes a terrain and returns the next one, or the same object when nothing
// changed.

import type { Site, Terrain, Vec2 } from './model';

/** Feet between height nodes. */
export const TERRAIN_CELL_SIZE = 4;

/** The tallest hill or deepest hollow the brushes make, in feet. */
export const MAX_TERRAIN_HEIGHT = 30;

/** Heights are kept to a thousandth of a foot. */
const PRECISION = 1000;

/** How far inside the image's edge sculpting is at full strength. Closer to the edge it eases off to nothing. */
export const EDGE_BLEND = 40;

/** The brush sizes (the brush's diameter, in feet). */
export const MIN_BRUSH_SIZE = 4;
export const MAX_BRUSH_SIZE = 100;
export const DEFAULT_BRUSH_SIZE = 20;

/** How much one dab changes the height at the center of the brush, in feet. */
export const BRUSH_STEP = 0.25;

/** How far one dab of the smooth brush takes a node toward its neighbours' average, at the center of the brush. */
export const SMOOTH_PULL = 0.5;

/** How far one dab of the flatten brush takes a node toward the stroke's height, at the center of the brush: all the way, so the path itself comes out level. */
export const FLATTEN_PULL = 1;

/** The ground the terrain covers: the satellite image, as it lies on the plan. Lengths in feet. */
export interface TerrainExtent {
  center: Vec2;
  widthFeet: number;
  heightFeet: number;
  /** Clockwise as seen from above. */
  rotationDeg: number;
}

/** Without a satellite image there is nothing to go by, so the terrain covers 1000 ft square around the plan's origin. */
export const DEFAULT_EXTENT: TerrainExtent = { center: { x: 0, y: 0 }, widthFeet: 1000, heightFeet: 1000, rotationDeg: 0 };

/** The terrain's extent for a site: its satellite image, or the default one before there is an image. */
export function terrainExtent(site: Site): TerrainExtent {
  if (site.imageId === null || !site.imageSize) return DEFAULT_EXTENT;
  return {
    center: site.offset,
    widthFeet: site.imageSize.width * site.feetPerPixel,
    heightFeet: site.imageSize.height * site.feetPerPixel,
    rotationDeg: site.rotationDeg,
  };
}

/** Flat ground. */
export const flatTerrain = (): Terrain => ({ cellSize: TERRAIN_CELL_SIZE, heights: {} });

export const isFlat = (terrain: Terrain): boolean => Object.keys(terrain.heights).length === 0;

const nodeKey = (i: number, j: number) => `${i},${j}`;
const tidy = (n: number) => Math.round(n * PRECISION) / PRECISION + 0; // + 0 turns -0 into 0

/** The height of the node at column `i`, row `j`. */
export const nodeHeight = (terrain: Terrain, i: number, j: number): number => terrain.heights[nodeKey(i, j)] ?? 0;

/** The ground height at a plan point, in feet: 0 on untouched ground and past the terrain's edge. */
export function terrainHeight(terrain: Terrain, point: Vec2): number {
  if (isFlat(terrain)) return 0;
  const gx = point.x / terrain.cellSize;
  const gy = point.y / terrain.cellSize;
  const i = Math.floor(gx);
  const j = Math.floor(gy);
  const fx = gx - i;
  const fy = gy - j;
  const south = nodeHeight(terrain, i, j) * (1 - fx) + nodeHeight(terrain, i + 1, j) * fx;
  const north = nodeHeight(terrain, i, j + 1) * (1 - fx) + nodeHeight(terrain, i + 1, j + 1) * fx;
  return tidy(south * (1 - fy) + north * fy);
}

/** A plan point in the image's own frame: feet from its center, x along its width and y up its height. */
export function inExtentFrame(extent: TerrainExtent, point: Vec2): Vec2 {
  const r = (extent.rotationDeg * Math.PI) / 180;
  const dx = point.x - extent.center.x;
  const dy = point.y - extent.center.y;
  // Back into the image's own frame: undo its clockwise turn.
  return { x: dx * Math.cos(r) - dy * Math.sin(r), y: dx * Math.sin(r) + dy * Math.cos(r) };
}

/**
 * How freely the ground can be sculpted at a plan point: 1 well inside the
 * extent, easing to 0 at its edge and beyond.
 */
export function sculptWeight(extent: TerrainExtent, point: Vec2): number {
  const { x, y } = inExtentFrame(extent, point);
  const inside = Math.min(extent.widthFeet / 2 - Math.abs(x), extent.heightFeet / 2 - Math.abs(y));
  return Math.min(Math.max(inside / EDGE_BLEND, 0), 1);
}

// --- Brushes ---

/** The brushes, in the order the tool shows them. */
export const BRUSH_KINDS = ['raise', 'lower', 'smooth', 'flatten'] as const;
export type BrushKind = (typeof BRUSH_KINDS)[number];

/** What a brush sees of one node as a dab lands on it. */
export interface BrushNode {
  /** The node's height before the dab. */
  height: number;
  /** 1 at the center of the brush, easing to 0 at its rim. */
  falloff: number;
  /** The terrain before the dab, for brushes that look at the neighbours. */
  terrain: Terrain;
  /** The node's column and row. */
  i: number;
  j: number;
  /** The ground height where the stroke started, which the flatten brush levels the ground to. */
  target: number;
}

/** A brush: the height one dab leaves a node at. */
export type Brush = (node: BrushNode) => number;

export const BRUSHES: Record<BrushKind, Brush> = {
  raise: ({ height, falloff }) => height + BRUSH_STEP * falloff,
  lower: ({ height, falloff }) => height - BRUSH_STEP * falloff,
  // Each node moves toward the average of the four around it, so a bump is worn down into its
  // surroundings and the ground's total height stays about the same.
  smooth: ({ height, falloff, terrain, i, j }) => {
    const around = (nodeHeight(terrain, i - 1, j) + nodeHeight(terrain, i + 1, j) + nodeHeight(terrain, i, j - 1) + nodeHeight(terrain, i, j + 1)) / 4;
    return height + (around - height) * SMOOTH_PULL * falloff;
  },
  flatten: ({ height, falloff, target }) => height + (target - height) * FLATTEN_PULL * falloff,
};

export const BRUSH_NAMES: Record<BrushKind, string> = { raise: 'Raise', lower: 'Lower', smooth: 'Smooth', flatten: 'Flatten' };

export const clampBrushSize = (size: number): number => Math.min(Math.max(size, MIN_BRUSH_SIZE), MAX_BRUSH_SIZE);

/** Smooth from 1 at the center to 0 at the rim. */
const falloffAt = (fraction: number): number => {
  const t = 1 - fraction;
  return t * t * (3 - 2 * t);
};

/** Lands one dab of a brush: `diameter` feet across, centered on `at`. */
function dab(terrain: Terrain, brush: BrushKind, diameter: number, extent: TerrainExtent, target: number, at: Vec2): Terrain {
  const radius = diameter / 2;
  const cell = terrain.cellSize;
  const apply = BRUSHES[brush];
  let heights = terrain.heights;
  for (let i = Math.floor((at.x - radius) / cell); i <= Math.ceil((at.x + radius) / cell); i++) {
    for (let j = Math.floor((at.y - radius) / cell); j <= Math.ceil((at.y + radius) / cell); j++) {
      const distance = Math.hypot(i * cell - at.x, j * cell - at.y);
      if (distance >= radius) continue;
      const weight = sculptWeight(extent, { x: i * cell, y: j * cell });
      if (weight === 0) continue;
      const before = nodeHeight(terrain, i, j);
      const raw = apply({ height: before, falloff: falloffAt(distance / radius), terrain, i, j, target });
      const limit = MAX_TERRAIN_HEIGHT * weight;
      const after = tidy(Math.min(Math.max(raw, -limit), limit));
      if (after === before) continue;
      if (heights === terrain.heights) heights = { ...terrain.heights };
      if (after === 0) delete heights[nodeKey(i, j)];
      else heights[nodeKey(i, j)] = after;
    }
  }
  return heights === terrain.heights ? terrain : { ...terrain, heights };
}

/**
 * A brush stroke in progress: dabs land every quarter of the brush's
 * radius along the path, however fast the pointer moves, so a stroke does
 * the same whether it is replayed in one go or built up a move at a time.
 */
export interface BrushStroke {
  brush: BrushKind;
  /** Diameter, feet. */
  size: number;
  extent: TerrainExtent;
  /** The ground height where the stroke started. */
  target: number;
  /** The terrain with the stroke so far on it. */
  terrain: Terrain;
  /** Where the path has got to. */
  last: Vec2;
  /** How much further along the path the next dab lands. */
  untilNext: number;
}

const spacing = (size: number) => Math.max(size / 8, 0.5);

/** Starts a stroke: the first dab lands where the pointer went down. */
export function startStroke(terrain: Terrain, brush: BrushKind, size: number, extent: TerrainExtent, at: Vec2): BrushStroke {
  const diameter = clampBrushSize(size);
  const target = terrainHeight(terrain, at);
  return { brush, size: diameter, extent, target, terrain: dab(terrain, brush, diameter, extent, target, at), last: at, untilNext: spacing(diameter) };
}

/** Carries a stroke on to the next point of its path. */
export function extendStroke(stroke: BrushStroke, to: Vec2): BrushStroke {
  const length = Math.hypot(to.x - stroke.last.x, to.y - stroke.last.y);
  if (length === 0) return stroke;
  const step = spacing(stroke.size);
  let { terrain, untilNext } = stroke;
  for (; untilNext <= length; untilNext += step) {
    const t = untilNext / length;
    const at = { x: stroke.last.x + (to.x - stroke.last.x) * t, y: stroke.last.y + (to.y - stroke.last.y) * t };
    terrain = dab(terrain, stroke.brush, stroke.size, stroke.extent, stroke.target, at);
  }
  return { ...stroke, terrain, last: to, untilNext: untilNext - length };
}

/** The terrain after a whole stroke along `path`. The same terrain when the stroke changed nothing. */
export function brushTerrain(terrain: Terrain, brush: BrushKind, size: number, extent: TerrainExtent, path: readonly Vec2[]): Terrain {
  const [first, ...rest] = path;
  if (!first) return terrain;
  let stroke = startStroke(terrain, brush, size, extent, first);
  for (const point of rest) stroke = extendStroke(stroke, point);
  return stroke.terrain;
}
