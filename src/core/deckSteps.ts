// Deck steps (ADR-0001): a stair from a deck's edge down to the ground. Only
// where the steps stand and how wide they are is stored (`DeckSteps`). How
// many steps there are comes from the deck's height over the ground where
// the steps land, so it follows the terrain when it is sculpted, using the
// same riser and tread rules as the house stairs (stairs.ts).
//
// Everything here works on a deck's outline edges, which decks.ts finds;
// nothing here imports it.

import { EPSILON } from './geometry';
import type { DeckSteps, Id, Vec2 } from './model';
import { MAX_STAIR_WIDTH, MIN_STAIR_WIDTH, stairSteps, TREAD_DEPTH, type StairSteps } from './stairs';
import { GRID_SIZE } from './units';

/** How wide new steps are, in feet. */
export const DEFAULT_STEPS_WIDTH = 4;
/** Steps narrower or wider than this are refused, as with the house stairs. */
export const MIN_STEPS_WIDTH = MIN_STAIR_WIDTH;
export const MAX_STEPS_WIDTH = MAX_STAIR_WIDTH;
/** How far from a deck edge a click still puts steps on it, in feet. */
export const STEPS_REACH = 2;
/** A drop smaller than this needs no steps: the deck is on the ground. */
const MIN_RISE = 0.05;

const tidy = (n: number) => Math.round(n * 1e6) / 1e6 + 0;

export const fitsStepsWidth = (feet: number) => feet >= MIN_STEPS_WIDTH && feet <= MAX_STEPS_WIDTH;

/** What steps need to know about the deck edge they stand on. */
export interface StepsEdge {
  id: string;
  from: Vec2;
  to: Vec2;
  length: number;
  /** Whether a house wall runs along it: nothing can go down there. */
  againstWall: boolean;
}

const direction = (edge: StepsEdge): Vec2 => ({
  x: (edge.to.x - edge.from.x) / edge.length,
  y: (edge.to.y - edge.from.y) / edge.length,
});

/** The way steps on an edge face, away from the deck: the deck is on the left of its edges, so this is the right-hand side. */
export function outwardOf(edge: StepsEdge): Vec2 {
  const d = direction(edge);
  return { x: tidy(d.y), y: tidy(-d.x) };
}

/** Where along an edge (feet from its start) a point on it lies, or null when it isn't on the edge. */
function offsetAlong(edge: StepsEdge, point: Vec2): number | null {
  const d = direction(edge);
  const [dx, dy] = [point.x - edge.from.x, point.y - edge.from.y];
  const across = dx * d.y - dy * d.x;
  const along = dx * d.x + dy * d.y;
  return Math.abs(across) <= EPSILON && along >= -EPSILON && along <= edge.length + EPSILON ? tidy(along) : null;
}

/** Where along the edge the middle of some steps is, or null when they don't lie wholly on it. */
export function stepsOffset(edge: StepsEdge, steps: DeckSteps): number | null {
  const offset = offsetAlong(edge, steps.at);
  if (offset === null) return null;
  return offset - steps.width / 2 >= -EPSILON && offset + steps.width / 2 <= edge.length + EPSILON ? offset : null;
}

/** The edge some steps stand on. */
export function edgeOfSteps<E extends StepsEdge>(edges: readonly E[], steps: DeckSteps): E | undefined {
  return edges.find((e) => stepsOffset(e, steps) !== null);
}

/** Keeps the steps whose edge is still in `edges`. The same array when none goes. */
export function keepSteps(steps: readonly DeckSteps[], edges: readonly StepsEdge[]): DeckSteps[] {
  const kept = steps.filter((s) => edgeOfSteps(edges, s));
  return kept.length === steps.length ? (steps as DeckSteps[]) : kept;
}

/** Slides steps by a distance (when their deck is moved). */
export const shiftSteps = (steps: readonly DeckSteps[], by: Vec2): DeckSteps[] =>
  steps.map((s) => ({ ...s, at: { x: tidy(s.at.x + by.x), y: tidy(s.at.y + by.y) } }));

/** An offset kept far enough from the ends that steps this wide stay on the edge. Null when they are wider than the edge. */
export function keepOnEdge(edge: StepsEdge, offset: number, width: number): number | null {
  if (width > edge.length + EPSILON) return null;
  return tidy(Math.min(Math.max(offset, width / 2), edge.length - width / 2));
}

/** An offset snapped to the 6" grid, and kept on the edge. */
export function fitOffset(edge: StepsEdge, offset: number, width: number): number | null {
  return keepOnEdge(edge, Math.round(offset / GRID_SIZE) * GRID_SIZE, width);
}

/** How far along an edge (feet from its start) the nearest point to `point` is, not limited to the edge. */
export function alongEdge(edge: StepsEdge, point: Vec2): number {
  const d = direction(edge);
  return (point.x - edge.from.x) * d.x + (point.y - edge.from.y) * d.y;
}

/** Steps of `width` with their middle `offset` feet along the edge. */
export function stepsAtOffset(edge: StepsEdge, offset: number, width: number, id: Id): DeckSteps {
  const d = direction(edge);
  return { id, at: { x: tidy(edge.from.x + d.x * offset), y: tidy(edge.from.y + d.y * offset) }, width };
}

/** Whether steps from `lo` to `hi` along an edge would overlap any of the steps already on it. */
export function crowds(edge: StepsEdge, others: readonly DeckSteps[], lo: number, hi: number): boolean {
  return others.some((o) => {
    const offset = stepsOffset(edge, o);
    return offset !== null && offset - o.width / 2 < hi - EPSILON && offset + o.width / 2 > lo + EPSILON;
  });
}

/**
 * The edge a click is nearest to and how far along it, within `reach`
 * feet, leaving out edges against a house wall. The offset is not snapped.
 */
export function nearestEdge<E extends StepsEdge>(
  edges: readonly E[],
  point: Vec2,
  reach = STEPS_REACH,
): { edge: E; offset: number } | null {
  let best: { edge: E; offset: number; distance: number } | null = null;
  for (const edge of edges) {
    if (edge.againstWall || edge.length <= EPSILON) continue;
    const d = direction(edge);
    const [dx, dy] = [point.x - edge.from.x, point.y - edge.from.y];
    const along = Math.min(Math.max(dx * d.x + dy * d.y, 0), edge.length);
    const distance = Math.hypot(dx - d.x * along, dy - d.y * along);
    if (distance <= reach && (!best || distance < best.distance - EPSILON)) best = { edge, offset: along, distance };
  }
  return best && { edge: best.edge, offset: best.offset };
}

/** The steps for a drop of `rise` feet: none when there is hardly any. */
function stepsForRise(rise: number): StairSteps {
  return rise > MIN_RISE
    ? stairSteps(rise)
    : { risers: 0, riserHeight: 0, treadDepth: TREAD_DEPTH, rise: Math.max(rise, 0), run: 0 };
}

/**
 * The steps down from a deck surface at `elevation` from the edge point
 * `at`, going toward `outward`. They reach out as far as they run, so the
 * ground that counts is where their foot lands, which depends on how many
 * steps there are: settled by trying again from where the last try landed.
 */
export function settleSteps(
  elevation: number,
  at: Vec2,
  outward: Vec2,
  groundHeight: (point: Vec2) => number,
): StairSteps & { landing: Vec2; landingHeight: number } {
  const footOf = (run: number): Vec2 => ({ x: tidy(at.x + outward.x * run), y: tidy(at.y + outward.y * run) });
  let steps = stepsForRise(tidy(elevation - groundHeight(at)));
  let landing = footOf(steps.run);
  for (let attempt = 0; attempt < 6; attempt++) {
    const next = stepsForRise(tidy(elevation - groundHeight(landing)));
    if (next.risers === steps.risers) {
      steps = next;
      break;
    }
    steps = next;
    landing = footOf(steps.run);
  }
  landing = footOf(steps.run);
  return { ...steps, rise: tidy(steps.rise), landing, landingHeight: tidy(groundHeight(landing)) };
}

/** Some steps as the scene draws them. */
export interface DeckStepsView extends StairSteps {
  stepsId: Id;
  deckId: Id;
  /** The deck edge they stand on, and the middle of the steps along it from the edge's start. */
  edgeId: string;
  offset: number;
  /** Feet. */
  width: number;
  /** The middle of the steps' top, on the edge. */
  center: Vec2;
  /** The unit direction they climb down toward, away from the deck. */
  outward: Vec2;
  /** The deck surface they start from. */
  elevation: number;
  /** Where the foot of the steps lands, and how high the ground is there. */
  landing: Vec2;
  landingHeight: number;
}

/** A change to steps that are being dragged: they are shown at `offset` along their edge. */
export interface StepsMove {
  stepsId: Id;
  offset: number;
}

/** The views of a deck's steps. Steps whose edge isn't in `edges` aren't shown. */
export function stepsViews(
  deckId: Id,
  steps: readonly DeckSteps[],
  edges: readonly StepsEdge[],
  elevation: number,
  groundHeight: (point: Vec2) => number,
  moving: StepsMove | null = null,
): DeckStepsView[] {
  return steps.flatMap((s): DeckStepsView[] => {
    const edge = edgeOfSteps(edges, s);
    if (!edge) return [];
    const offset = moving?.stepsId === s.id ? moving.offset : stepsOffset(edge, s)!;
    const placed = moving?.stepsId === s.id ? stepsAtOffset(edge, offset, s.width, s.id) : s;
    const outward = outwardOf(edge);
    return [
      {
        stepsId: s.id,
        deckId,
        edgeId: edge.id,
        offset,
        width: s.width,
        center: placed.at,
        outward,
        elevation,
        ...settleSteps(elevation, placed.at, outward, groundHeight),
      },
    ];
  });
}

/** A stretch along a deck edge, in feet from its start. */
export interface Span {
  from: number;
  to: number;
}

/** The stretches of an edge that steps open, in order. */
export function gapsOn(edgeId: string, views: readonly DeckStepsView[]): Span[] {
  return views
    .filter((v) => v.edgeId === edgeId)
    .map((v) => ({ from: tidy(v.offset - v.width / 2), to: tidy(v.offset + v.width / 2) }))
    .sort((a, b) => a.from - b.from);
}

/** The stretches of an edge that still have railing once the gaps are cut out. None when it has no railing. */
export function railingRuns(edge: { length: number; railing: boolean; railingGaps: readonly Span[] }): Span[] {
  if (!edge.railing) return [];
  const runs: Span[] = [];
  let from = 0;
  for (const gap of edge.railingGaps) {
    if (gap.from - from > EPSILON) runs.push({ from, to: gap.from });
    from = Math.max(from, gap.to);
  }
  if (edge.length - from > EPSILON) runs.push({ from, to: edge.length });
  return runs;
}
