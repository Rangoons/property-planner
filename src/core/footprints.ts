// Footprints: the rectangles items cover on the floor, compared in a frame
// turned with one of them. Shared by item snapping, runs and countertops.

import type { Vec2 } from './model';

/** Lengths closer than this (in feet) count as touching. */
export const TOUCH_EPSILON = 1e-3;

/** A rectangle on the plan: centered at `center`, `width` across and `depth` front to back. */
export interface Footprint {
  center: Vec2;
  /** Counterclockwise from above, in degrees. */
  rotationDeg: number;
  width: number;
  depth: number;
}

/**
 * A frame on the plan: `x` runs across an item turned `rotationDeg`, from
 * its left to its right seen from the front, and `y` from its front to its back.
 */
export interface Frame {
  origin: Vec2;
  rotationDeg: number;
}

/** An axis-aligned box in a frame. */
export interface Box {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

const rad = (deg: number) => (deg * Math.PI) / 180;

/** The frame's x (across) and y (back) directions on the plan. */
export function frameAxes(rotationDeg: number): { across: Vec2; back: Vec2 } {
  const r = rad(rotationDeg);
  return { across: { x: Math.cos(r), y: Math.sin(r) }, back: { x: -Math.sin(r), y: Math.cos(r) } };
}

export function toFrame(frame: Frame, point: Vec2): Vec2 {
  const { across, back } = frameAxes(frame.rotationDeg);
  const d = { x: point.x - frame.origin.x, y: point.y - frame.origin.y };
  return { x: d.x * across.x + d.y * across.y, y: d.x * back.x + d.y * back.y };
}

export function fromFrame(frame: Frame, point: Vec2): Vec2 {
  const { across, back } = frameAxes(frame.rotationDeg);
  return {
    x: frame.origin.x + across.x * point.x + back.x * point.y,
    y: frame.origin.y + across.y * point.x + back.y * point.y,
  };
}

/** How many quarter turns `rotationDeg` is from the frame's, or null when it isn't square to it. */
export function quarterTurns(frame: Frame, rotationDeg: number): number | null {
  const turns = (rotationDeg - frame.rotationDeg) / 90;
  const whole = Math.round(turns);
  if (Math.abs(turns - whole) * 90 > 1e-6) return null;
  return ((whole % 4) + 4) % 4;
}

/** A footprint as a box in the frame, or null when it isn't square to the frame. */
export function boxIn(frame: Frame, footprint: Footprint): Box | null {
  const turns = quarterTurns(frame, footprint.rotationDeg);
  if (turns === null) return null;
  const c = toFrame(frame, footprint.center);
  const [hx, hy] = turns % 2 === 0 ? [footprint.width / 2, footprint.depth / 2] : [footprint.depth / 2, footprint.width / 2];
  return { x0: c.x - hx, x1: c.x + hx, y0: c.y - hy, y1: c.y + hy };
}

/** How far two ranges overlap; negative for the gap between them. */
export const overlap = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0);

/**
 * Whether two footprints touch along a stretch of edge (or overlap). Corners
 * meeting at a point don't count, nor do footprints at an angle to each other.
 */
export function footprintsTouch(a: Footprint, b: Footprint): boolean {
  const frame = { origin: a.center, rotationDeg: a.rotationDeg };
  const boxA = boxIn(frame, a);
  const boxB = boxIn(frame, b);
  if (!boxA || !boxB) return false;
  const x = overlap(boxA.x0, boxA.x1, boxB.x0, boxB.x1);
  const y = overlap(boxA.y0, boxA.y1, boxB.y0, boxB.y1);
  return x >= -TOUCH_EPSILON && y >= -TOUCH_EPSILON && (x > TOUCH_EPSILON || y > TOUCH_EPSILON);
}

/**
 * Splits the area covered by boxes, less any holes, into boxes that don't
 * overlap, merging neighbors where they line up, so coplanar tops don't flicker.
 */
export function unionBoxes(boxes: readonly Box[], holes: readonly Box[] = []): Box[] {
  const edges = [...boxes, ...holes];
  const xs = [...new Set(edges.flatMap((b) => [b.x0, b.x1]).map(round))].sort((a, b) => a - b);
  const ys = [...new Set(edges.flatMap((b) => [b.y0, b.y1]).map(round))].sort((a, b) => a - b);
  const inside = (b: Box, cx: number, cy: number) => b.x0 < cx && cx < b.x1 && b.y0 < cy && cy < b.y1;
  const covered = (i: number, j: number) => {
    const cx = (xs[i]! + xs[i + 1]!) / 2;
    const cy = (ys[j]! + ys[j + 1]!) / 2;
    return boxes.some((b) => inside(b, cx, cy)) && !holes.some((b) => inside(b, cx, cy));
  };
  // Strips along x within each row of the grid, then strips stacked across rows.
  let open: Box[] = [];
  const done: Box[] = [];
  for (let j = 0; j + 1 < ys.length; j++) {
    const strips: Box[] = [];
    for (let i = 0; i + 1 < xs.length; i++) {
      if (!covered(i, j)) continue;
      const last = strips.at(-1);
      if (last && last.x1 === xs[i]) last.x1 = xs[i + 1]!;
      else strips.push({ x0: xs[i]!, x1: xs[i + 1]!, y0: ys[j]!, y1: ys[j + 1]! });
    }
    const next: Box[] = [];
    for (const strip of strips) {
      const above = open.find((b) => b.x0 === strip.x0 && b.x1 === strip.x1 && b.y1 === strip.y0);
      if (above) {
        above.y1 = strip.y1;
        next.push(above);
        open = open.filter((b) => b !== above);
      } else {
        next.push(strip);
      }
    }
    done.push(...open);
    open = next;
  }
  return [...done, ...open];
}

/** Rounds away floating-point noise so shared edges match. */
const round = (n: number) => Math.round(n * 1e6) / 1e6 + 0;
