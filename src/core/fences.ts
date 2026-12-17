// Fences in the yard (GLOSSARY: Fence). A fence is a chain of 2D points with
// one style and one height; like everything in the yard its height above
// the ground comes from the terrain, never from the data.
//
// Every function here takes a yard and returns the next one, or the same
// object when nothing changes, so the editor can tell a no-op from an edit.

import { groundProfile } from './draping';
import type { Fence, FenceStyle, Id, Terrain, Vec2, Yard } from './model';
import { terrainHeight } from './terrain';
import { formatLength } from './units';

/** A fence style: what it is called, how tall it starts out, and how far apart its posts stand. */
export interface FenceStyleInfo {
  id: FenceStyle;
  name: string;
  /** Feet. */
  defaultHeight: number;
  /** The most feet between posts. Posts also stand at every point, so a segment is divided into equal bays no longer than this. */
  postSpacing: number;
}

export const FENCE_STYLES: Record<FenceStyle, FenceStyleInfo> = {
  board: { id: 'board', name: 'Board fence', defaultHeight: 4, postSpacing: 8 },
  // A dry-stacked wall has no posts to hold it up; its "posts" are the stone piers it is stacked between.
  stone: { id: 'stone', name: 'Dry-stacked stone wall', defaultHeight: 3, postSpacing: 10 },
};

/** The styles, in the order the Yard tab offers them. */
export const FENCE_STYLE_IDS: readonly FenceStyle[] = ['board', 'stone'];

export const DEFAULT_FENCE_STYLE: FenceStyle = 'board';

/** The tallest and shortest a fence can be typed, in feet. */
export const MAX_FENCE_HEIGHT = 12;
export const MIN_FENCE_HEIGHT = 0.5;
/** The shortest a segment can be typed, in feet. */
export const MIN_FENCE_SEGMENT = 0.5;

const EPSILON = 1e-6;
const tidy = (n: number) => Math.round(n * 1e6) / 1e6 + 0;
const samePoint = (a: Vec2, b: Vec2) => Math.abs(a.x - b.x) < EPSILON && Math.abs(a.y - b.y) < EPSILON;

/** One straight run of a fence between two of its points. */
export interface FenceSegment {
  index: number;
  from: Vec2;
  to: Vec2;
  length: number;
  /** Feet along the fence, from its first point, where this segment starts. Gates and gaps are placed by an offset measured the same way. */
  start: number;
}

/** The runs of a fence in order; a closed fence ends with the run back to its first point. */
export function fenceSegments(fence: Pick<Fence, 'points' | 'closed'>): FenceSegment[] {
  const { points } = fence;
  const count = fence.closed ? points.length : points.length - 1;
  const segments: FenceSegment[] = [];
  let start = 0;
  for (let index = 0; index < count; index++) {
    const from = points[index]!;
    const to = points[(index + 1) % points.length]!;
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    segments.push({ index, from, to, length, start });
    start += length;
  }
  return segments;
}

/** The length of a fence along its points. */
export const fenceLength = (fence: Pick<Fence, 'points' | 'closed'>): number =>
  fenceSegments(fence).reduce((sum, segment) => sum + segment.length, 0);

/**
 * The length of a fence that is actually fence, in feet: the area summary
 * counts this. It is the full length of the chain until gates and gaps are
 * subtracted; any change to what counts as fence (openings along it, say)
 * belongs here and nowhere else.
 */
export const fenceRunLength = (fence: Pick<Fence, 'points' | 'closed'>): number => fenceLength(fence);

/**
 * Where a fence's posts stand: at every point, and between them at the
 * style's spacing (each segment is divided into equal bays no longer than
 * that). A closed fence has no extra post where it joins up.
 */
export function fencePosts(fence: Pick<Fence, 'points' | 'closed' | 'style'>): Vec2[] {
  const { postSpacing } = FENCE_STYLES[fence.style];
  const posts: Vec2[] = [];
  for (const { from, to, length } of fenceSegments(fence)) {
    const bays = Math.max(1, Math.ceil(length / postSpacing - EPSILON));
    for (let bay = 0; bay < bays; bay++) {
      const t = bay / bays;
      posts.push({ x: tidy(from.x + (to.x - from.x) * t), y: tidy(from.y + (to.y - from.y) * t) });
    }
  }
  if (!fence.closed) posts.push(fence.points[fence.points.length - 1]!);
  return posts;
}

/** A point along a run of fence standing on the ground: where the rail or the top of the wall is. */
export interface RailPoint {
  /** The plan position. */
  at: Vec2;
  /** Feet from the start of the run, along the plan. */
  distance: number;
  /** The ground height there, in feet. */
  base: number;
  /** `base` plus the fence's height: the fence is measured up from the ground, not from level. */
  top: number;
}

/** A post standing straight up from the ground. */
export interface StandingPost {
  at: Vec2;
  /** The ground height at its foot, in feet. */
  base: number;
  /** `base` plus the fence's height. */
  top: number;
}

/** What to draw for one segment of a fence. */
export interface FenceSegmentView extends FenceSegment {
  /** e.g. `12' 6"` */
  label: string;
  /**
   * The run laid on the ground: a point at each end and wherever the ground
   * bends in between, so the boards or stones follow the slope. Lengths and
   * labels stay plan measurements.
   */
  rail: RailPoint[];
}

/** What to draw for one fence. */
export interface FenceView {
  fenceId: Id;
  style: FenceStyle;
  /** e.g. "Board fence". */
  styleName: string;
  /** Feet. */
  height: number;
  points: Vec2[];
  closed: boolean;
  segments: FenceSegmentView[];
  /** Where the posts stand (2D). */
  posts: Vec2[];
  /** The same posts, each with the ground height at its foot and the top of the post: vertical, never leaning with the slope. */
  standingPosts: StandingPost[];
  /** Feet along the whole fence. */
  length: number;
  /** e.g. `Board fence · 640'` */
  label: string;
}

/** A fence point being dragged: the coordinates it started at, and where it is now. Other fences' points at the same place move with it. */
export interface FencePointMove {
  at: Vec2;
  to: Vec2;
}

/** Each fence's view, kept until the fence or the terrain changes. */
const viewed = new WeakMap<Fence, { terrain: Terrain; view: FenceView }>();

/** One fence as drawn, standing on the terrain. */
export function fenceView(fence: Fence, terrain: Terrain): FenceView {
  const cached = viewed.get(fence);
  if (cached && cached.terrain === terrain) return cached.view;
  const view = buildFenceView(fence, terrain);
  viewed.set(fence, { terrain, view });
  return view;
}

function buildFenceView(fence: Fence, terrain: Terrain): FenceView {
  const style = FENCE_STYLES[fence.style];
  const length = fenceLength(fence);
  const posts = fencePosts(fence);
  return {
    fenceId: fence.id,
    style: fence.style,
    styleName: style.name,
    height: fence.height,
    points: fence.points,
    closed: fence.closed,
    segments: fenceSegments(fence).map((segment) => ({
      ...segment,
      label: formatLength(segment.length),
      rail: groundProfile(terrain, segment.from, segment.to).map(({ at, distance, ground }) => ({ at, distance, base: ground, top: ground + fence.height })),
    })),
    posts,
    standingPosts: posts.map((at) => {
      const base = terrainHeight(terrain, at);
      return { at, base, top: base + fence.height };
    }),
    length,
    label: `${style.name} · ${formatLength(length)}`,
  };
}

/** The fences to draw, standing on the yard's terrain, with a point being dragged shown where it is now. */
export function fenceViews(yard: Yard, moving?: FencePointMove | null): FenceView[] {
  const shown = moving ? moveFencePoint(yard, moving.at, moving.to) : yard;
  return shown.fences.map((fence) => fenceView(fence, yard.terrain));
}

/** A fence being clicked out point by point: the points placed so far, and where the next would go. */
export interface FenceDraft {
  points: Vec2[];
  cursor: Vec2;
}

export interface FenceToolPreview {
  points: Vec2[];
  cursor: Vec2;
  /** The last edge's length, e.g. `12' 6"`. */
  label: string;
  /** Whether a click at the cursor would close the fence into a loop. */
  closes: boolean;
}

export function fencePreview({ points, cursor }: FenceDraft): FenceToolPreview {
  const last = points[points.length - 1]!;
  const first = points[0]!;
  return {
    points,
    cursor,
    label: formatLength(Math.hypot(cursor.x - last.x, cursor.y - last.y)),
    closes: points.length >= 3 && samePoint(cursor, first),
  };
}

export const hasFence = (yard: Yard, fenceId: Id): boolean => yard.fences.some((f) => f.id === fenceId);

/** Adds a fence. Ignored when it has fewer than two points, or a closed one fewer than three, or when two points in a row are the same. */
export function addFence(yard: Yard, fence: Fence): Yard {
  if (fence.points.length < (fence.closed ? 3 : 2) || hasCoincidentNeighbors(fence)) return yard;
  return { ...yard, fences: [...yard.fences, fence] };
}

export const removeFence = (yard: Yard, fenceId: Id): Yard =>
  hasFence(yard, fenceId) ? { ...yard, fences: yard.fences.filter((f) => f.id !== fenceId) } : yard;

function editFence(yard: Yard, fenceId: Id, edit: (fence: Fence) => Fence): Yard {
  const fence = yard.fences.find((f) => f.id === fenceId);
  if (!fence) return yard;
  const next = edit(fence);
  return next === fence ? yard : { ...yard, fences: yard.fences.map((f) => (f === fence ? next : f)) };
}

/**
 * Changes a fence's style. A height still at the old style's default takes
 * the new style's default (4 ft board to 3 ft stone); a height the user
 * typed stays.
 */
export const setFenceStyle = (yard: Yard, fenceId: Id, style: FenceStyle): Yard =>
  editFence(yard, fenceId, (fence) => {
    if (fence.style === style) return fence;
    const keepsDefault = fence.height === FENCE_STYLES[fence.style].defaultHeight;
    return { ...fence, style, height: keepsDefault ? FENCE_STYLES[style].defaultHeight : fence.height };
  });

/** Sets a fence's height in feet. Ignored outside `MIN_FENCE_HEIGHT` to `MAX_FENCE_HEIGHT`. */
export const setFenceHeight = (yard: Yard, fenceId: Id, height: number): Yard =>
  height >= MIN_FENCE_HEIGHT && height <= MAX_FENCE_HEIGHT
    ? editFence(yard, fenceId, (fence) => (fence.height === height ? fence : { ...fence, height }))
    : yard;

function hasCoincidentNeighbors(fence: Pick<Fence, 'points' | 'closed'>): boolean {
  const { points } = fence;
  const count = fence.closed ? points.length : points.length - 1;
  for (let i = 0; i < count; i++) if (samePoint(points[i]!, points[(i + 1) % points.length]!)) return true;
  return false;
}

/**
 * Moves a point, and so every fence point at the same place with it: fences
 * that share an end point stay joined. Ignored when it would leave a fence
 * with two points in a row in the same place.
 */
export function moveFencePoint(yard: Yard, from: Vec2, to: Vec2): Yard {
  if (samePoint(from, to)) return yard;
  const target = { x: tidy(to.x), y: tidy(to.y) };
  let changed = false;
  const fences = yard.fences.map((fence) => {
    if (!fence.points.some((point) => samePoint(point, from))) return fence;
    changed = true;
    return { ...fence, points: fence.points.map((point) => (samePoint(point, from) ? target : point)) };
  });
  if (!changed || fences.some(hasCoincidentNeighbors)) return yard;
  return { ...yard, fences };
}

/**
 * Types a segment's length: its end point moves along the segment's
 * direction (and takes any fence point shared with it along). Ignored when
 * the length is under `MIN_FENCE_SEGMENT`.
 */
export function setFenceSegmentLength(yard: Yard, fenceId: Id, segmentIndex: number, length: number): Yard {
  const fence = yard.fences.find((f) => f.id === fenceId);
  const segment = fence && fenceSegments(fence)[segmentIndex];
  if (!segment || !(length >= MIN_FENCE_SEGMENT) || segment.length === 0) return yard;
  const scale = length / segment.length;
  const to = { x: segment.from.x + (segment.to.x - segment.from.x) * scale, y: segment.from.y + (segment.to.y - segment.from.y) * scale };
  return moveFencePoint(yard, segment.to, to);
}
