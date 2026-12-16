// How doors, windows and doorless openings are drawn: simple boxes for the
// frame, panels and glass, built in code like the furniture.

import type { OpeningView } from '../core/openings';

export type OpeningMaterial = 'frame' | 'panel' | 'glass' | 'metal';

/**
 * One box in the opening's own frame, in feet: x along the wall from the
 * opening's center (toward the wall's end), y up from the floor, z across
 * the wall (toward its right face, seen from start to end). A box may be
 * turned about a vertical hinge line at `hinge` (x, z) by `swingRad`.
 */
export interface OpeningPart {
  center: [number, number, number];
  size: [number, number, number];
  material: OpeningMaterial;
  hinge?: { x: number; z: number; swingRad: number };
}

/** How wide the frame's jambs and head are. */
const FRAME = 0.15;
/** How thick a door panel is. */
const PANEL = 0.15;
/** How far a swinging door is drawn open, so its swing shows. */
const AJAR = Math.PI / 6;

const box = (center: [number, number, number], size: [number, number, number], material: OpeningMaterial): OpeningPart => ({
  center,
  size,
  material,
});

/** The jambs and head around the hole, a little deeper than the wall; plus a sill for a window. */
function frame(o: OpeningView, sill: boolean): OpeningPart[] {
  const depth = o.thickness + 0.06;
  const top = o.sillHeight + o.height;
  const parts = [
    box([-o.width / 2 + FRAME / 2, o.sillHeight + o.height / 2, 0], [FRAME, o.height, depth], 'frame'),
    box([o.width / 2 - FRAME / 2, o.sillHeight + o.height / 2, 0], [FRAME, o.height, depth], 'frame'),
    box([0, top - FRAME / 2, 0], [o.width, FRAME, depth], 'frame'),
  ];
  if (sill) parts.push(box([0, o.sillHeight + FRAME / 2, 0.05], [o.width + 0.2, FRAME, depth + 0.1], 'frame'));
  return parts;
}

/**
 * A door leaf `width` wide hinged at `hingeX` (its other edge toward
 * `toward`: 1 for +x, -1 for -x), swung open toward the right face, or the
 * left one when flipped. Glass doors get a glass light in the middle.
 */
function leaf(o: OpeningView, hingeX: number, width: number, toward: 1 | -1, glass: boolean): OpeningPart[] {
  const height = o.height - FRAME;
  const side = o.flip ? -1 : 1;
  const hinge = { x: hingeX, z: side * (o.thickness / 2 - PANEL / 2), swingRad: -toward * side * AJAR };
  const cx = hingeX + (toward * width) / 2;
  const parts: OpeningPart[] = [{ ...box([cx, height / 2, hinge.z], [width, height, PANEL], 'panel'), hinge }];
  if (glass) {
    parts.push({ ...box([cx, height / 2 + 0.3, hinge.z], [width * 0.7, height * 0.75, PANEL + 0.02], 'glass'), hinge });
  }
  return parts;
}

/** The boxes that draw an opening, in its own frame. */
export function openingParts(o: OpeningView): OpeningPart[] {
  const inner = o.width - FRAME * 2;
  const doorHeight = o.height - FRAME;
  switch (o.look) {
    case 'none':
      return frame(o, false);
    case 'panel':
      return [...frame(o, false), ...leaf(o, -inner / 2, inner, 1, o.glass)];
    case 'double-panel':
      return [...frame(o, false), ...leaf(o, -inner / 2, inner / 2, 1, o.glass), ...leaf(o, inner / 2, inner / 2, -1, o.glass)];
    case 'sliding-glass': {
      const half = inner / 2 + 0.05;
      return [
        ...frame(o, false),
        box([-inner / 4, doorHeight / 2, -0.06], [half, doorHeight, 0.08], 'glass'),
        box([inner / 4, doorHeight / 2, 0.06], [half, doorHeight, 0.08], 'glass'),
        box([0, doorHeight / 2, 0.06], [0.08, doorHeight, 0.1], 'frame'),
      ];
    }
    case 'pocket':
      // Drawn half slid into the wall.
      return [...frame(o, false), box([-inner / 4, doorHeight / 2, 0], [inner / 2, doorHeight, PANEL / 2], 'panel')];
    case 'barn': {
      // A slab on a track over the wall's face, slid half open.
      const z = (o.flip ? -1 : 1) * (o.thickness / 2 + PANEL);
      const width = o.width + 0.4;
      return [
        ...frame(o, false),
        box([-o.width / 3, o.height / 2, z], [width, o.height + 0.2, PANEL], 'panel'),
        box([-o.width / 3, o.height + 0.25, z], [width * 2, 0.08, 0.08], 'metal'),
      ];
    }
    case 'window': {
      const glassHeight = o.height - FRAME * 2;
      const pane = inner / o.panes;
      const parts = [...frame(o, true), box([0, o.sillHeight + o.height / 2, 0], [inner, glassHeight, 0.05], 'glass')];
      for (let i = 1; i < o.panes; i++) {
        parts.push(box([-inner / 2 + pane * i, o.sillHeight + o.height / 2, 0], [0.1, glassHeight, 0.12], 'frame'));
      }
      return parts;
    }
  }
}

export const OPENING_COLORS: Record<OpeningMaterial, string> = {
  frame: '#f7f5f0',
  panel: '#e9e4da',
  glass: '#a9cbe0',
  metal: '#3a3a3a',
};
