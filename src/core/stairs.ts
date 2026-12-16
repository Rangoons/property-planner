// Stairs (SPEC.md §4, §6): a straight run of steps placed as an item on one
// level, climbing to the level above. Their height and length come from the
// level heights, and the hole they need in the floor above is worked out
// from them, never stored.

import type { Id, Item, Plan, Vec2 } from './model';

export const STAIRS_ID = 'stairs.straight';

/** The tallest a riser may be, in feet (7¾"). */
export const MAX_RISER = 7.75 / 12;
/** How deep each tread is, in feet (10"). */
export const TREAD_DEPTH = 10 / 12;
/** Stairs narrower or wider than this are refused, in feet. */
export const MIN_STAIR_WIDTH = 2;
export const MAX_STAIR_WIDTH = 12;

/** Which way the stairs climb, from the bottom step to the top. */
export type StairDirection = 'north' | 'east' | 'south' | 'west';

/** Item rotations (counterclockwise from above) for each direction: unturned stairs climb north. */
const ROTATIONS: Record<StairDirection, number> = { north: 0, west: 90, south: 180, east: 270 };

export function isStairs(item: Pick<Item, 'catalogId'>): boolean {
  return item.catalogId === STAIRS_ID;
}

export function stairRotation(direction: StairDirection): number {
  return ROTATIONS[direction];
}

/** The direction stairs turned by `rotationDeg` climb, to the nearest quarter turn. */
export function stairDirection(rotationDeg: number): StairDirection {
  const quarter = ((Math.round(rotationDeg / 90) % 4) + 4) % 4;
  return (['north', 'west', 'south', 'east'] as const)[quarter]!;
}

/** The steps of a straight stair: the run has one tread fewer than there are risers. */
export interface StairSteps {
  risers: number;
  /** Feet. */
  riserHeight: number;
  /** Feet. */
  treadDepth: number;
  /** The whole climb, floor to floor, in feet. */
  rise: number;
  /** The length on the floor, in feet. */
  run: number;
}

export function stairSteps(rise: number): StairSteps {
  // Rounded so a rise that is a whole number of risers doesn't gain one from float noise.
  const risers = Math.max(1, Math.ceil(Math.round((rise / MAX_RISER) * 1e6) / 1e6));
  return { risers, riserHeight: rise / risers, treadDepth: TREAD_DEPTH, rise, run: (risers - 1) * TREAD_DEPTH };
}

/**
 * How far stairs on a level climb: up the level's ceiling height and
 * through the floor of the level above. Without a level above, the level's
 * own floor thickness stands in for it.
 */
export function stairRise(plan: Plan, levelId: Id): number {
  const index = plan.levels.findIndex((l) => l.id === levelId);
  const level = plan.levels[index];
  if (!level) return 0;
  const above = plan.levels[index + 1];
  return level.ceilingHeight + (above ?? level).floorThickness;
}

export function hasLevelAbove(plan: Plan, levelId: Id): boolean {
  const index = plan.levels.findIndex((l) => l.id === levelId);
  return index >= 0 && index < plan.levels.length - 1;
}

/** A hole in a level's floor for stairs coming up from below. */
export interface FloorHole {
  itemId: Id;
  /** Counterclockwise. */
  outline: Vec2[];
}

const tidy = (n: number) => Math.round(n * 1e6) / 1e6 + 0;

/** The corners of a width × depth footprint centered at `center`, turned by `rotationDeg`, counterclockwise. */
export function footprintOutline(center: Vec2, width: number, depth: number, rotationDeg: number): Vec2[] {
  const r = (rotationDeg * Math.PI) / 180;
  const across = { x: Math.cos(r), y: Math.sin(r) };
  const back = { x: -Math.sin(r), y: Math.cos(r) };
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([a, b]) => ({
    x: tidy(center.x + (a! * width * across.x) / 2 + (b! * depth * back.x) / 2),
    y: tidy(center.y + (a! * width * across.y) / 2 + (b! * depth * back.y) / 2),
  }));
}

/** The holes in a level's floor: one over each staircase on the level below. */
export function floorHoles(plan: Plan, levelId: Id, defaultWidth: number): FloorHole[] {
  const index = plan.levels.findIndex((l) => l.id === levelId);
  const below = index > 0 ? plan.levels[index - 1] : undefined;
  if (!below) return [];
  const { run } = stairSteps(stairRise(plan, below.id));
  return below.items.filter(isStairs).map((item) => ({
    itemId: item.id,
    outline: footprintOutline(item.position, item.size?.width ?? defaultWidth, run, item.rotationDeg),
  }));
}

/**
 * The part of a polygon inside a convex counterclockwise polygon
 * (Sutherland–Hodgman). Empty when they don't overlap.
 */
export function clipToConvex(subject: readonly Vec2[], clip: readonly Vec2[]): Vec2[] {
  let output = [...subject];
  for (let i = 0; i < clip.length && output.length > 0; i++) {
    const a = clip[i]!;
    const b = clip[(i + 1) % clip.length]!;
    const inside = (q: Vec2) => (b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x) >= -1e-9;
    const cross = (p: Vec2, q: Vec2): Vec2 => {
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const denom = (b.x - a.x) * dy - (b.y - a.y) * dx;
      const t = ((b.y - a.y) * (p.x - a.x) - (b.x - a.x) * (p.y - a.y)) / denom;
      return { x: tidy(p.x + t * dx), y: tidy(p.y + t * dy) };
    };
    const input = output;
    output = [];
    input.forEach((current, j) => {
      const previous = input[(j + input.length - 1) % input.length]!;
      if (inside(current)) {
        if (!inside(previous)) output.push(cross(previous, current));
        output.push(current);
      } else if (inside(previous)) {
        output.push(cross(previous, current));
      }
    });
  }
  return polygonArea(output) > 1e-6 ? output : [];
}

function polygonArea(points: readonly Vec2[]): number {
  let sum = 0;
  points.forEach((q, i) => {
    const next = points[(i + 1) % points.length]!;
    sum += q.x * next.y - next.x * q.y;
  });
  return Math.abs(sum) / 2;
}
