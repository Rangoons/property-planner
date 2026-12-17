// Backsplash (SPEC.md §4.6): the wall behind each countertop run gets a
// band from the countertop up, 18" high, or up to the upper cabinets, range
// hood or microwave hanging over it. Worked out from the items each time
// it's drawn; only its material is stored, on the wall face.

import { catalogEntry, COUNTERTOP_THICKNESS } from './catalog';
import { frameAxes, TOUCH_EPSILON } from './footprints';
import { itemViews, type ItemView } from './items';
import type { Id, Level, SwatchId, Vec2, WallFace, WallSide } from './model';
import { cabinetRuns } from './runs';
import { DEFAULT_BACKSPLASH } from './swatches';

export const BACKSPLASH_HEIGHT = 1.5;

const EPSILON = 1e-6;

/** One rectangle of backsplash on a wall face. */
export interface Backsplash extends WallFace {
  /** Its ends along the wall, on the face. */
  start: Vec2;
  end: Vec2;
  /** Out of the face, toward the room: the way the tile faces. */
  normal: Vec2;
  /** Feet above the floor: the top of the countertop. */
  bottom: number;
  top: number;
  material: SwatchId;
}

/** Where an item's back meets a wall face: the face and the stretch along the wall, from its start. */
interface OnFace {
  wallId: Id;
  side: WallSide;
  from: number;
  to: number;
}

const dot = (a: Vec2, b: Vec2) => a.x * b.x + a.y * b.y;

interface WallLine {
  wallId: Id;
  start: Vec2;
  along: Vec2;
  /** Toward the wall's left side. */
  left: Vec2;
  length: number;
  thickness: number;
}

function wallLines(level: Level): WallLine[] {
  return level.walls.flatMap((wall) => {
    const a = level.corners.find((c) => c.id === wall.start)?.position;
    const b = level.corners.find((c) => c.id === wall.end)?.position;
    if (!a || !b) return [];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length < EPSILON) return [];
    const along = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
    return [{ wallId: wall.id, start: a, along, left: { x: -along.y, y: along.x }, length, thickness: wall.thickness }];
  });
}

/** The wall face an item stands with its back flush against, if any. */
function faceBehind(lines: readonly WallLine[], view: ItemView): OnFace | null {
  const { back } = frameAxes(view.rotationDeg);
  for (const line of lines) {
    const facing = dot(back, line.left);
    if (Math.abs(Math.abs(facing) - 1) > EPSILON) continue;
    const offset = { x: view.position.x - line.start.x, y: view.position.y - line.start.y };
    const s = dot(offset, line.left);
    // The back must point at the wall, and touch its face.
    if (Math.sign(facing) === Math.sign(s)) continue;
    if (Math.abs(Math.abs(s) - view.depth / 2 - line.thickness / 2) > TOUCH_EPSILON) continue;
    const t = dot(offset, line.along);
    const from = Math.max(0, t - view.width / 2);
    const to = Math.min(line.length, t + view.width / 2);
    if (to - from <= EPSILON) continue;
    return { wallId: line.wallId, side: s > 0 ? 'left' : 'right', from, to };
  }
  return null;
}

/** A rectangle on a wall face: along the wall from its start, and up from the floor. */
interface Rect {
  from: number;
  to: number;
  bottom: number;
  top: number;
}

/** The parts of `rect` outside `hole`. */
function subtract(rect: Rect, hole: Rect): Rect[] {
  const from = Math.max(rect.from, hole.from);
  const to = Math.min(rect.to, hole.to);
  const bottom = Math.max(rect.bottom, hole.bottom);
  const top = Math.min(rect.top, hole.top);
  if (to - from <= EPSILON || top - bottom <= EPSILON) return [rect];
  const parts: Rect[] = [
    { ...rect, to: from },
    { ...rect, from: to },
    { from, to, bottom: rect.bottom, top: bottom },
    { from, to, bottom: top, top: rect.top },
  ];
  return parts.filter((r) => r.to - r.from > EPSILON && r.top - r.bottom > EPSILON);
}

/** Joins overlapping or touching stretches. */
function mergeStretches(stretches: readonly { from: number; to: number }[]): { from: number; to: number }[] {
  const sorted = [...stretches].sort((a, b) => a.from - b.from);
  const merged: { from: number; to: number }[] = [];
  for (const s of sorted) {
    const last = merged.at(-1);
    if (last && s.from <= last.to + TOUCH_EPSILON) last.to = Math.max(last.to, s.to);
    else merged.push({ ...s });
  }
  return merged;
}

const tidy = (n: number) => Math.round(n * 1e6) / 1e6 + 0;

/**
 * The backsplash on a level: on each wall face behind a countertop run,
 * behind the run's low items (cabinets under the countertop, and appliances
 * such as a range that stand at counter height; not tall units such as a
 * refrigerator). It runs from the countertop up 18", or to the bottom of
 * whatever hangs on the same face above it, and leaves room for windows
 * and doors. In the order of the runs.
 */
export function backsplashes(level: Level): Backsplash[] {
  const lines = wallLines(level);
  const views = new Map(itemViews(level).map((v) => [v.itemId, v]));
  const runs = cabinetRuns(level);

  /** What hangs on each face: its stretch and bottom. */
  const hanging = runs
    .filter((r) => r.band === 'wall')
    .flatMap((r) => r.itemIds)
    .flatMap((id) => {
      const view = views.get(id);
      const face = view && faceBehind(lines, view);
      return face ? [{ ...face, bottom: view.elevation }] : [];
    });

  const byFace = new Map<string, { face: WallFace; bottom: number; stretches: { from: number; to: number }[] }>();
  for (const run of runs) {
    if (run.band !== 'floor' || run.island) continue;
    const items = run.itemIds.map((id) => views.get(id)!).filter(Boolean);
    const topped = items.filter((v) => catalogEntry(v.catalogId)?.run?.countertop);
    if (topped.length === 0) continue;
    const bottom = Math.max(...topped.map((v) => v.elevation + v.height)) + COUNTERTOP_THICKNESS;
    for (const view of items) {
      if (view.elevation + view.height > bottom + TOUCH_EPSILON) continue;
      const face = faceBehind(lines, view);
      if (!face) continue;
      const key = `${face.wallId}:${face.side}`;
      const entry = byFace.get(key) ?? { face: { wallId: face.wallId, side: face.side }, bottom, stretches: [] };
      entry.bottom = Math.max(entry.bottom, bottom);
      entry.stretches.push(face);
      byFace.set(key, entry);
    }
  }

  return [...byFace.values()].flatMap(({ face, bottom, stretches }) => {
    const line = lines.find((l) => l.wallId === face.wallId)!;
    const wall = level.walls.find((w) => w.id === face.wallId)!;
    const above = hanging.filter((h) => h.wallId === face.wallId && h.side === face.side && h.bottom > bottom + EPSILON);
    const rects = mergeStretches(stretches).flatMap((stretch) => {
      // Split where something hanging above starts or ends; each piece reaches the lowest thing over it.
      const cuts = [
        ...new Set([stretch.from, stretch.to, ...above.flatMap((h) => [h.from, h.to])].filter((t) => t >= stretch.from && t <= stretch.to)),
      ].sort((a, b) => a - b);
      const pieces: Rect[] = [];
      for (let i = 0; i + 1 < cuts.length; i++) {
        const [from, to] = [cuts[i]!, cuts[i + 1]!];
        if (to - from <= EPSILON) continue;
        const mid = (from + to) / 2;
        const over = above.filter((h) => h.from < mid && mid < h.to).map((h) => h.bottom);
        const top = over.length > 0 ? Math.min(...over) : bottom + BACKSPLASH_HEIGHT;
        const last = pieces.at(-1);
        if (last && Math.abs(last.top - top) < EPSILON && Math.abs(last.to - from) < EPSILON) last.to = to;
        else pieces.push({ from, to, bottom, top });
      }
      return pieces;
    });
    const holes: Rect[] = level.openings
      .filter((o) => o.wallId === face.wallId)
      .map((o) => ({ from: o.offset - o.width / 2, to: o.offset + o.width / 2, bottom: o.sillHeight, top: o.sillHeight + o.height }));
    const cut = holes.reduce((acc, hole) => acc.flatMap((r) => subtract(r, hole)), rects);

    const sign = face.side === 'left' ? 1 : -1;
    const normal = { x: tidy(sign * line.left.x), y: tidy(sign * line.left.y) };
    const at = (t: number): Vec2 => ({
      x: tidy(line.start.x + line.along.x * t + normal.x * (line.thickness / 2)),
      y: tidy(line.start.y + line.along.y * t + normal.y * (line.thickness / 2)),
    });
    const material = wall[face.side].backsplash ?? DEFAULT_BACKSPLASH;
    return cut
      .sort((a, b) => a.from - b.from || a.bottom - b.bottom)
      .map((r) => ({ ...face, start: at(r.from), end: at(r.to), normal, bottom: tidy(r.bottom), top: tidy(r.top), material }));
  });
}

/** The wall faces of a level that show a backsplash. */
export function backsplashFaces(level: Level): WallFace[] {
  const seen = new Map<string, WallFace>();
  for (const b of backsplashes(level)) seen.set(`${b.wallId}:${b.side}`, { wallId: b.wallId, side: b.side });
  return [...seen.values()];
}
