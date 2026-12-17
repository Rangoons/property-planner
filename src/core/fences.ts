// Fences in the yard (GLOSSARY: Fence). A fence is a chain of 2D points with
// one style and one height; like everything in the yard its height above
// the ground comes from the terrain, never from the data.
//
// Every function here takes a yard and returns the next one, or the same
// object when nothing changes, so the editor can tell a no-op from an edit.

import { groundProfile, profileBetween, type GroundSample } from './draping';
import type { Fence, FenceOpening, FenceOpeningStyle, FenceStyle, Id, Terrain, Vec2, Yard } from './model';
import { terrainHeight } from './terrain';
import { formatLength, GRID_SIZE } from './units';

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
 * counts this. It is the length of the chain less the width of every gate
 * and gap; any change to what counts as fence belongs here and nowhere else.
 */
export const fenceRunLength = (fence: Pick<Fence, 'points' | 'closed' | 'openings'>): number =>
  tidy(fenceLength(fence) - fenceOpenings(fence).reduce((sum, opening) => sum + opening.width, 0));

/**
 * Where a fence's posts stand: at every point, and between them at the
 * style's spacing (each segment is divided into equal bays no longer than
 * that). A closed fence has no extra post where it joins up. A gate or gap
 * has a post at each edge, and the posts that would have stood inside it are
 * left out.
 */
export function fencePosts(fence: Pick<Fence, 'points' | 'closed' | 'style' | 'openings'>): Vec2[] {
  const { postSpacing } = FENCE_STYLES[fence.style];
  const posts: Vec2[] = [];
  for (const segment of fenceSegments(fence)) {
    const { from, to, length } = segment;
    const bays = Math.max(1, Math.ceil(length / postSpacing - EPSILON));
    const gaps = openingRanges(fence, segment);
    const stands: number[] = [];
    for (let bay = 0; bay < bays; bay++) {
      const d = (length * bay) / bays;
      if (!gaps.some(([a, b]) => d > a + EPSILON && d < b - EPSILON)) stands.push(d);
    }
    // The posts either side of each opening, unless a post already stands there.
    for (const edge of gaps.flat()) {
      if (edge > EPSILON && edge < length - EPSILON && !stands.some((d) => Math.abs(d - edge) < EPSILON)) stands.push(edge);
    }
    for (const d of stands.sort((a, b) => a - b)) {
      const t = length === 0 ? 0 : d / length;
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

const railPoints = (samples: GroundSample[], height: number): RailPoint[] =>
  samples.map(({ at, distance, ground }) => ({ at, distance, base: ground, top: ground + height }));

/** A post standing straight up from the ground. */
export interface StandingPost {
  at: Vec2;
  /** The ground height at its foot, in feet. */
  base: number;
  /** `base` plus the fence's height. */
  top: number;
}

/** A stretch of fence between gates and gaps (or a fence point): what the scene fills with rails or stones. */
export interface FenceRun {
  from: Vec2;
  to: Vec2;
  length: number;
  /** The run laid on the ground (distances along the segment, not the run), cut at its two ends. */
  rail: RailPoint[];
}

/** What to draw for one segment of a fence. */
export interface FenceSegmentView extends FenceSegment {
  /** e.g. `12' 6"` */
  label: string;
  /**
   * The whole segment laid on the ground, gates and gaps ignored: a point at each end and wherever the ground
   * bends in between, so the boards or stones follow the slope. Lengths and
   * labels stay plan measurements.
   */
  rail: RailPoint[];
  /** The solid stretches of the segment: all of it, or the parts left between its gates and gaps. Draw these, each on the ground. */
  runs: FenceRun[];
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
  /** Where the posts stand (2D). A gate or gap has a post at each edge and none inside. */
  posts: Vec2[];
  /** The same posts, each with the ground height at its foot and the top of the post: vertical, never leaning with the slope. */
  standingPosts: StandingPost[];
  /** The gates and gaps, in the order they were placed, each draped over the ground it spans. */
  openings: FenceOpeningView[];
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
      rail: railPoints(groundProfile(terrain, segment.from, segment.to), fence.height),
      runs: segmentRuns(fence, segment, terrain),
    })),
    posts,
    standingPosts: posts.map((at) => {
      const base = terrainHeight(terrain, at);
      return { at, base, top: base + fence.height };
    }),
    openings: fenceOpenings(fence)
      .map((opening) => fenceOpeningView(fence, opening, terrain))
      .filter((v): v is FenceOpeningView => v !== null),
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
    const next = { ...fence, style, height: keepsDefault ? FENCE_STYLES[style].defaultHeight : fence.height };
    // Gates only stand in board fences and gaps only in stone walls: each opening becomes the other kind, as wide as it was.
    return fence.openings
      ? { ...next, openings: fence.openings.map((o) => ({ ...o, style: openingStyleFor(style, o.width) })) }
      : next;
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
    return refitOpenings(fence, { ...fence, points: fence.points.map((point) => (samePoint(point, from) ? target : point)) });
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


// Gates and gaps (#32): openings in a fence, the counterpart of doors and
// doorways in a wall. They lie along one run of the fence, slide along it,
// never overlap each other, and can't run past a fence point.

/** A kind of gate or gap the Yard tab offers. */
export interface FenceOpeningEntry {
  id: FenceOpeningStyle;
  name: string;
  kind: 'gate' | 'gap';
  /** The style of fence it goes in: gates in board fences, gaps in stone walls. */
  fence: FenceStyle;
  /** Feet: how wide it starts out. */
  width: number;
  /** Whether it is drawn as two leaves meeting in the middle. */
  double: boolean;
}

export const FENCE_OPENING_CATALOG: readonly FenceOpeningEntry[] = [
  { id: 'gate.single', name: 'Single gate', kind: 'gate', fence: 'board', width: 3, double: false },
  { id: 'gate.double', name: 'Double gate', kind: 'gate', fence: 'board', width: 6, double: true },
  { id: 'gap.stone', name: 'Gap', kind: 'gap', fence: 'stone', width: 3, double: false },
];

export const fenceOpeningEntry = (id: string): FenceOpeningEntry | undefined => FENCE_OPENING_CATALOG.find((e) => e.id === id);

/** Openings narrower than this are not kept, in feet. */
export const MIN_FENCE_OPENING_WIDTH = 1;

/** How close a dropped gate or gap must come to a fence to snap onto it, in feet. */
export const FENCE_OPENING_SNAP_DISTANCE = 2;

/** The gate or gap that goes in a fence of this style at a width: what a style change turns each opening into. */
const openingStyleFor = (style: FenceStyle, width: number): FenceOpeningStyle =>
  style === 'stone' ? 'gap.stone' : width >= 5 ? 'gate.double' : 'gate.single';

export const fenceOpenings = (fence: Pick<Fence, 'openings'>): readonly FenceOpening[] => fence.openings ?? [];

/** A gate or gap as the scene draws it. */
export interface FenceOpeningView {
  openingId: Id;
  fenceId: Id;
  style: FenceOpeningStyle;
  name: string;
  kind: 'gate' | 'gap';
  /** Whether it is two leaves. */
  double: boolean;
  /** The middle of the opening on the fence's line. */
  center: Vec2;
  /** The two edges, where the fence's posts stand beside the opening. */
  edges: [Vec2, Vec2];
  /** Direction of the run, in radians from plan +x toward +y. */
  angle: number;
  width: number;
  /** Feet: the fence's height. */
  height: number;
  /**
   * The ground under the opening, from edge to edge, with a point at each
   * edge and wherever the ground bends between (distances are along the
   * run's segment). A gate's top is each point's `top`, the ground plus the
   * fence's height; the stones or rails stop at its two ends.
   */
  rail: RailPoint[];
  /** Feet along the whole fence to the center. */
  offset: number;
  /** The run of the fence it is in, counting from its first point. */
  segment: number;
}

/** The run an opening lies in: the one whose stretch holds all of it. */
function openingSegment(fence: Pick<Fence, 'points' | 'closed'>, opening: Pick<FenceOpening, 'offset' | 'width'>): FenceSegment | undefined {
  const a = opening.offset - opening.width / 2;
  const b = opening.offset + opening.width / 2;
  return fenceSegments(fence).find((s) => a >= s.start - EPSILON && b <= s.start + s.length + EPSILON);
}

const pointAt = (segment: FenceSegment, d: number): Vec2 => {
  const t = segment.length === 0 ? 0 : d / segment.length;
  return { x: tidy(segment.from.x + (segment.to.x - segment.from.x) * t), y: tidy(segment.from.y + (segment.to.y - segment.from.y) * t) };
};

/** The stretches of a segment that gates and gaps take, as distances from the segment's start, in order. */
function openingRanges(fence: Pick<Fence, 'points' | 'closed' | 'openings'>, segment: FenceSegment): [number, number][] {
  return fenceOpenings(fence)
    .filter((o) => o.offset - o.width / 2 >= segment.start - EPSILON && o.offset + o.width / 2 <= segment.start + segment.length + EPSILON)
    .map((o): [number, number] => [Math.max(0, o.offset - o.width / 2 - segment.start), Math.min(segment.length, o.offset + o.width / 2 - segment.start)])
    .sort((a, b) => a[0] - b[0]);
}

/** The solid stretches of a segment: what is left of it between its openings. */
function segmentRuns(fence: Pick<Fence, 'points' | 'closed' | 'openings' | 'height'>, segment: FenceSegment, terrain: Terrain): FenceRun[] {
  const runs: FenceRun[] = [];
  let cursor = 0;
  const add = (a: number, b: number) => {
    if (b - a > EPSILON) {
      const rail = railPoints(profileBetween(terrain, segment.from, segment.to, a, b), fence.height);
      runs.push({ from: pointAt(segment, a), to: pointAt(segment, b), length: tidy(b - a), rail });
    }
  };
  for (const [a, b] of openingRanges(fence, segment)) {
    add(cursor, a);
    cursor = Math.max(cursor, b);
  }
  add(cursor, segment.length);
  return runs;
}

/** A gate or gap as drawn, or null if its style is unknown or it lies in no run. */
export function fenceOpeningView(fence: Fence, opening: FenceOpening, terrain: Terrain): FenceOpeningView | null {
  const entry = fenceOpeningEntry(opening.style);
  const segment = openingSegment(fence, opening);
  if (!entry || !segment) return null;
  const local = opening.offset - segment.start;
  return {
    openingId: opening.id,
    fenceId: fence.id,
    style: opening.style,
    name: entry.name,
    kind: entry.kind,
    double: entry.double,
    center: pointAt(segment, local),
    edges: [pointAt(segment, local - opening.width / 2), pointAt(segment, local + opening.width / 2)],
    angle: Math.atan2(segment.to.y - segment.from.y, segment.to.x - segment.from.x),
    width: opening.width,
    height: fence.height,
    rail: railPoints(profileBetween(terrain, segment.from, segment.to, Math.max(0, local - opening.width / 2), Math.min(segment.length, local + opening.width / 2)), fence.height),
    offset: opening.offset,
    segment: segment.index,
  };
}

/** Where an opening goes: the fence and its center's distance along it from its first point. */
export interface FenceOpeningSpot {
  fenceId: Id;
  offset: number;
}

/** The free stretches of a segment (distances along the chain), between its ends and the ranges others take. */
function freeStretches(segment: FenceSegment, taken: [number, number][]): [number, number][] {
  const from = segment.start;
  const to = segment.start + segment.length;
  const free: [number, number][] = [];
  let cursor = from;
  for (const [a, b] of [...taken].sort((x, y) => x[0] - y[0])) {
    if (a > cursor + EPSILON) free.push([cursor, Math.min(a, to)]);
    cursor = Math.max(cursor, b);
  }
  if (to > cursor + EPSILON) free.push([cursor, to]);
  return free.filter(([a, b]) => b - a > EPSILON);
}

/** The center nearest `desired` where an opening `width` wide fits in the segment clear of the taken ranges, or null. */
function nearestFreeCenter(segment: FenceSegment, taken: [number, number][], width: number, desired: number): number | null {
  let best: number | null = null;
  for (const [a, b] of freeStretches(segment, taken)) {
    const lo = a + width / 2;
    const hi = b - width / 2;
    if (hi < lo - EPSILON) continue;
    const center = Math.min(Math.max(desired, lo), Math.max(lo, hi));
    if (best === null || Math.abs(center - desired) < Math.abs(best - desired)) best = center;
  }
  return best === null ? null : tidy(best);
}

const takenBy = (fence: Fence, ignoreId?: Id): [number, number][] =>
  fenceOpenings(fence)
    .filter((o) => o.id !== ignoreId)
    .map((o): [number, number] => [o.offset - o.width / 2, o.offset + o.width / 2]);

const snapOffset = (n: number) => Math.round(n / GRID_SIZE) * GRID_SIZE + 0;

/**
 * Where a gate or gap `width` wide, dropped at `point`, lands: on the
 * nearest run of a fence of the right style within reach, its center on the
 * grid along the run, slid to stay within the run and clear of other
 * openings. Null if no such fence is close enough or there is no room.
 * `ignoreId` is an opening being moved.
 */
export function snapFenceOpening(yard: Yard, style: FenceOpeningStyle, width: number, point: Vec2, ignoreId?: Id): FenceOpeningSpot | null {
  const entry = fenceOpeningEntry(style);
  if (!entry) return null;
  const candidates = yard.fences
    .filter((fence) => fence.style === entry.fence)
    .flatMap((fence) =>
      fenceSegments(fence)
        .filter((segment) => segment.length > EPSILON)
        .map((segment) => {
          const dx = (segment.to.x - segment.from.x) / segment.length;
          const dy = (segment.to.y - segment.from.y) / segment.length;
          const rel = { x: point.x - segment.from.x, y: point.y - segment.from.y };
          const t = rel.x * dx + rel.y * dy;
          const clamped = Math.min(Math.max(t, 0), segment.length);
          return { fence, segment, t, gap: Math.hypot(rel.x - dx * clamped, rel.y - dy * clamped) };
        }),
    )
    .filter((c) => c.gap <= FENCE_OPENING_SNAP_DISTANCE)
    .sort((a, b) => a.gap - b.gap);
  for (const { fence, segment, t } of candidates) {
    const offset = nearestFreeCenter(segment, takenBy(fence, ignoreId), width, segment.start + snapOffset(t));
    if (offset !== null) return { fenceId: fence.id, offset };
  }
  return null;
}

/** A new gate or gap of a catalog type at a spot, at its default width. */
export const newFenceOpening = (entry: FenceOpeningEntry, spot: FenceOpeningSpot, id: Id): FenceOpening => ({
  id,
  style: entry.id,
  offset: spot.offset,
  width: entry.width,
});

const withOpenings = (fence: Fence, openings: FenceOpening[]): Fence => {
  const { openings: _, ...rest } = fence;
  return openings.length === 0 ? rest : { ...rest, openings };
};

/** The fence and gate or gap with this id. */
function findOpening(yard: Yard, openingId: Id): { fence: Fence; opening: FenceOpening } | null {
  for (const fence of yard.fences) {
    const opening = fenceOpenings(fence).find((o) => o.id === openingId);
    if (opening) return { fence, opening };
  }
  return null;
}

export const hasFenceOpening = (yard: Yard, openingId: Id): boolean => findOpening(yard, openingId) !== null;

/** The fence that holds this gate or gap. */
export const fenceOfOpening = (yard: Yard, openingId: Id): Fence | undefined => findOpening(yard, openingId)?.fence;

function replaceFence(yard: Yard, fence: Fence, next: Fence): Yard {
  return next === fence ? yard : { ...yard, fences: yard.fences.map((f) => (f === fence ? next : f)) };
}

/**
 * Puts a gate or gap into a fence, centered where `opening.offset` says,
 * slid clear of fence points and other openings. The yard is unchanged when
 * there is no such fence, it is the wrong style for the opening, or the
 * opening doesn't fit.
 */
export function addFenceOpening(yard: Yard, fenceId: Id, opening: FenceOpening): Yard {
  const fence = yard.fences.find((f) => f.id === fenceId);
  const entry = fenceOpeningEntry(opening.style);
  if (!fence || !entry || entry.fence !== fence.style || opening.width < MIN_FENCE_OPENING_WIDTH - EPSILON) return yard;
  const segment = fenceSegments(fence).find((s) => opening.offset >= s.start - EPSILON && opening.offset <= s.start + s.length + EPSILON);
  const offset = segment && nearestFreeCenter(segment, takenBy(fence), opening.width, opening.offset);
  if (offset === null || offset === undefined) return yard;
  return replaceFence(yard, fence, withOpenings(fence, [...fenceOpenings(fence), { ...opening, offset }]));
}

/**
 * Moves a gate or gap to a spot (the spot is taken as given, already
 * snapped), on the same fence or another of its style. Unchanged when it
 * doesn't fit there.
 */
export function moveFenceOpening(yard: Yard, openingId: Id, spot: FenceOpeningSpot): Yard {
  const found = findOpening(yard, openingId);
  if (!found) return yard;
  const { fence, opening } = found;
  if (fence.id === spot.fenceId && opening.offset === spot.offset) return yard;
  const target = yard.fences.find((f) => f.id === spot.fenceId);
  if (!target || fenceOpeningEntry(opening.style)?.fence !== target.style) return yard;
  const segment = fenceSegments(target).find((s) => spot.offset >= s.start - EPSILON && spot.offset <= s.start + s.length + EPSILON);
  const offset = segment && nearestFreeCenter(segment, takenBy(target, openingId), opening.width, spot.offset);
  if (offset === null || offset === undefined || Math.abs(offset - spot.offset) > EPSILON) return yard;
  const moved = { ...opening, offset: spot.offset };
  if (fence === target) {
    return replaceFence(yard, fence, withOpenings(fence, fence.openings!.map((o) => (o === opening ? moved : o))));
  }
  return {
    ...yard,
    fences: yard.fences.map((f) =>
      f === fence ? withOpenings(f, fenceOpenings(f).filter((o) => o !== opening)) : f === target ? withOpenings(f, [...fenceOpenings(f), moved]) : f,
    ),
  };
}

export function removeFenceOpening(yard: Yard, openingId: Id): Yard {
  const found = findOpening(yard, openingId);
  return found ? replaceFence(yard, found.fence, withOpenings(found.fence, found.fence.openings!.filter((o) => o !== found.opening))) : yard;
}

/**
 * Sets a gate or gap's width, growing or shrinking about its center and
 * sliding along the run if it must. Null when the width doesn't fit the run
 * (too narrow, or no room between the fence points and other openings).
 */
export function resizeFenceOpening(yard: Yard, openingId: Id, width: number): Yard | null {
  const found = findOpening(yard, openingId);
  if (!found || !(width >= MIN_FENCE_OPENING_WIDTH - EPSILON)) return null;
  const { fence, opening } = found;
  if (opening.width === width) return yard;
  const segment = openingSegment(fence, opening);
  const offset = segment && nearestFreeCenter(segment, takenBy(fence, openingId), width, opening.offset);
  if (offset === null || offset === undefined) return null;
  const next = { ...opening, width, offset };
  return replaceFence(yard, fence, withOpenings(fence, fence.openings!.map((o) => (o === opening ? next : o))));
}

/**
 * Keeps a fence's gates and gaps in place after its points moved (`before`
 * to `after`, the same runs): each stays where it was on the plan, on its
 * own run, slides or narrows to fit what is left of the run, and is dropped
 * if no room remains.
 */
function refitOpenings(before: Fence, after: Fence): Fence {
  const openings = fenceOpenings(before);
  if (openings.length === 0) return after;
  const segments = fenceSegments(after);
  const placed: FenceOpening[] = [];
  const carried = openings
    .map((opening) => {
      const old = openingSegment(before, opening);
      const segment = old && segments[old.index];
      if (!old || !segment || segment.length < EPSILON) return null;
      const center = pointAt(old, opening.offset - old.start);
      const dx = (segment.to.x - segment.from.x) / segment.length;
      const dy = (segment.to.y - segment.from.y) / segment.length;
      const t = Math.min(Math.max((center.x - segment.from.x) * dx + (center.y - segment.from.y) * dy, 0), segment.length);
      return { opening, segment, desired: segment.start + t };
    })
    .filter((c): c is { opening: FenceOpening; segment: FenceSegment; desired: number } => c !== null)
    .sort((a, b) => a.desired - b.desired);
  for (const { opening, segment, desired } of carried) {
    const taken = placed.map((o): [number, number] => [o.offset - o.width / 2, o.offset + o.width / 2]);
    const offset = nearestFreeCenter(segment, taken, opening.width, desired);
    if (offset !== null) {
      placed.push(Math.abs(offset - opening.offset) < EPSILON ? opening : { ...opening, offset });
      continue;
    }
    // Narrow into the widest free stretch, nearest first among equals.
    const gap = freeStretches(segment, taken).sort(
      (a, b) => b[1] - b[0] - (a[1] - a[0]) || Math.abs((a[0] + a[1]) / 2 - desired) - Math.abs((b[0] + b[1]) / 2 - desired),
    )[0];
    if (gap && gap[1] - gap[0] >= MIN_FENCE_OPENING_WIDTH - EPSILON) {
      placed.push({ ...opening, width: tidy(gap[1] - gap[0]), offset: tidy((gap[0] + gap[1]) / 2) });
    }
  }
  const order = new Map(openings.map((o, i) => [o.id, i]));
  placed.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
  return withOpenings(after, placed);
}
