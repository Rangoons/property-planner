// Decks (ADR-0001): open wooden platforms attached to the house. A deck
// belongs to a level and sits at that level's floor height; only its posts
// (and, later, steps) reach down to the terrain.
//
// A deck is drawn as rectangles. Rectangles on one level that touch along a
// stretch of edge are one deck with one outline, the way rooms are found
// from walls. Every function here takes decks and returns the next ones, or
// the same array when nothing changes, so the editor can tell a no-op from an edit.

import { EPSILON, signedArea } from './geometry';
import { gapsOn, keepSteps, shiftSteps, stepsViews, type DeckStepsView, type Span, type StepsMove } from './deckSteps';
import { TOUCH_EPSILON, unionBoxes, type Box } from './footprints';
import type { Deck, DeckRect, Id, Level, SwatchId, Vec2 } from './model';
import type { IdGenerator } from './project';
import { DECKING, DEFAULT_DECKING, swatchSetOf } from './swatches';
import { formatArea, formatLength, GRID_SIZE } from './units';

/** How thick the deck is under its surface (boards and joists), in feet. Posts hold up its underside. */
export const DECK_THICKNESS = 0.5;
/** How tall the wood railing stands above the deck, in feet. */
export const DECK_RAILING_HEIGHT = 3;
/** The most a run of edge goes between posts, in feet. */
export const DECK_POST_SPACING = 8;
/** Posts shorter than this are left out: the deck is on the ground there. */
const MIN_POST_HEIGHT = 0.05;
/** The smallest and largest a typed deck rectangle side can be, in feet. */
export const MIN_DECK_SIDE = GRID_SIZE;
export const MAX_DECK_SIDE = 100;

const tidy = (n: number) => Math.round(n * 1e6) / 1e6 + 0;

/** The rectangle between two opposite corners, or null when it has no width or no length. */
export function newDeckRect(id: Id, from: Vec2, to: Vec2): DeckRect | null {
  const x0 = tidy(Math.min(from.x, to.x));
  const x1 = tidy(Math.max(from.x, to.x));
  const y0 = tidy(Math.min(from.y, to.y));
  const y1 = tidy(Math.max(from.y, to.y));
  return x1 - x0 > EPSILON && y1 - y0 > EPSILON ? { id, x0, y0, x1, y1 } : null;
}

const boxOf = (r: DeckRect): Box => ({ x0: r.x0, x1: r.x1, y0: r.y0, y1: r.y1 });

/** Whether two rectangles overlap or share a stretch of edge. Corners meeting at a point don't count. */
function rectsTouch(a: DeckRect, b: DeckRect): boolean {
  const x = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const y = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return x >= -TOUCH_EPSILON && y >= -TOUCH_EPSILON && (x > TOUCH_EPSILON || y > TOUCH_EPSILON);
}

/**
 * Finds the decks of some rectangles: rectangles that touch are one deck.
 * `previous` are the decks the rectangles came from, in order: each deck
 * found keeps the id of the earliest previous deck among its rectangles,
 * and when a deck falls in two (a rectangle moved away or was deleted), the
 * part holding the old deck's first rectangle keeps the id and the other
 * gets a new one. A deck that is already as it should be is returned as is.
 */
export function joinDecks(previous: readonly Deck[], newId: IdGenerator): Deck[] {
  const rects = previous.flatMap((deck) => deck.rects);
  const owner = new Map(previous.flatMap((deck) => deck.rects.map((r) => [r, deck] as const)));
  const group = rects.map((_, i) => i);
  const find = (i: number): number => (group[i] === i ? i : (group[i] = find(group[i]!)));
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      if (rectsTouch(rects[i]!, rects[j]!)) group[find(j)] = find(i);
    }
  }
  const components = new Map<number, DeckRect[]>();
  rects.forEach((rect, i) => components.set(find(i), [...(components.get(find(i)) ?? []), rect]));
  const taken = new Set<Deck>();
  const next = [...components.values()].map((part): Deck => {
    const first = owner.get(part[0]!)!;
    if (taken.has(first)) return keepOwnSteps({ ...first, id: newId(), rects: part });
    taken.add(first);
    const same = first.rects.length === part.length && first.rects.every((r, i) => r === part[i]);
    if (same) return first;
    // Decks that were joined into this one keep their switched-off railings and their steps.
    const joined = [...new Set(part.map((r) => owner.get(r)!))];
    const off = [...new Set(joined.flatMap((d) => d.railingOff ?? []))];
    const steps = joined.flatMap((d) => d.steps ?? []);
    return keepOwnSteps({
      ...first,
      rects: part,
      ...(off.length > 0 ? { railingOff: off } : {}),
      ...(steps.length > 0 ? { steps } : {}),
    });
  });
  // Nothing changed: hand back what we were given.
  return next.length === previous.length && next.every((deck, i) => deck === previous[i]) ? (previous as Deck[]) : next;
}

/** The deck without the steps whose edge it no longer has. The same deck when none goes. */
function keepOwnSteps(deck: Deck): Deck {
  if (!deck.steps) return deck;
  const steps = keepSteps(deck.steps, outlineEdges(outlineLoops(deck.rects), NO_WALLS, NO_EDGES));
  if (steps === deck.steps) return deck;
  const { steps: _, ...rest } = deck;
  return steps.length > 0 ? { ...deck, steps } : rest;
}

/** Adds a rectangle, joining it to every deck it touches. The first deck it touches keeps its id. */
export function addDeckRect(decks: readonly Deck[], rect: DeckRect, newId: IdGenerator): Deck[] {
  const touching = decks.find((deck) => deck.rects.some((r) => rectsTouch(r, rect)));
  // The new rectangle goes into the first deck it touches; joining merges any others.
  const next = touching
    ? decks.map((deck) => (deck === touching ? { ...deck, rects: [...deck.rects, rect] } : deck))
    : [...decks, { id: newId(), rects: [rect] }];
  return joinDecks(next, newId);
}

/** The deck with a rectangle in it. */
export const deckOfRect = (decks: readonly Deck[], rectId: Id): Deck | undefined =>
  decks.find((deck) => deck.rects.some((r) => r.id === rectId));

/** Slides a whole deck by `by` feet. */
export function moveDeck(decks: readonly Deck[], deckId: Id, by: Vec2, newId: IdGenerator): Deck[] {
  const deck = decks.find((d) => d.id === deckId);
  if (!deck || (by.x === 0 && by.y === 0)) return decks as Deck[];
  const moved = decks.map((d) => (d === deck ? shiftDeck(d, by) : d));
  return joinDecks(moved, newId);
}

/** A deck slid by `by`: its rectangles, its steps and the edges whose railings are off go with it. */
function shiftDeck(deck: Deck, by: Vec2): Deck {
  return {
    ...deck,
    rects: shiftRects(deck.rects, by),
    ...(deck.steps ? { steps: shiftSteps(deck.steps, by) } : {}),
    ...(deck.railingOff ? { railingOff: deck.railingOff.map((id) => shiftEdgeId(id, by)) } : {}),
  };
}

/** The id an outline edge has once its deck has slid by `by`. */
function shiftEdgeId(id: string, by: Vec2): string {
  return id
    .split('>')
    .map((end) => {
      const [x = NaN, y = NaN] = end.split(',').map(Number);
      return `${tidy(x + by.x)},${tidy(y + by.y)}`;
    })
    .join('>');
}

function shiftRects(rects: readonly DeckRect[], by: Vec2): DeckRect[] {
  return rects.map((r) => ({ ...r, x0: tidy(r.x0 + by.x), x1: tidy(r.x1 + by.x), y0: tidy(r.y0 + by.y), y1: tidy(r.y1 + by.y) }));
}

/** The size a rectangle can be typed to: its width (along x) and length (along y). */
export const fitsDeckSide = (feet: number) => feet >= MIN_DECK_SIDE && feet <= MAX_DECK_SIDE;

/**
 * Resizes a rectangle to a typed width (along x, growing east) and/or length
 * (along y, growing south: its north edge stays put), then joins again. The
 * same decks when the size doesn't fit or doesn't change.
 */
export function resizeDeckRect(
  decks: readonly Deck[],
  rectId: Id,
  size: { width?: number; length?: number },
  newId: IdGenerator,
): Deck[] {
  const deck = deckOfRect(decks, rectId);
  const rect = deck?.rects.find((r) => r.id === rectId);
  if (!deck || !rect) return decks as Deck[];
  const { width = rect.x1 - rect.x0, length = rect.y1 - rect.y0 } = size;
  if (!fitsDeckSide(width) || !fitsDeckSide(length)) return decks as Deck[];
  const resized: DeckRect = { ...rect, x1: tidy(rect.x0 + width), y0: tidy(rect.y1 - length) };
  if (resized.x1 === rect.x1 && resized.y0 === rect.y0) return decks as Deck[];
  return joinDecks(
    decks.map((d) => (d === deck ? { ...d, rects: d.rects.map((r) => (r === rect ? resized : r)) } : d)),
    newId,
  );
}

/** Removes a whole deck. */
export function removeDeck(decks: readonly Deck[], deckId: Id): Deck[] {
  return decks.some((d) => d.id === deckId) ? decks.filter((d) => d.id !== deckId) : (decks as Deck[]);
}

/** Removes one rectangle. The rest of its deck stays, in two decks if it fell apart. */
export function removeDeckRect(decks: readonly Deck[], rectId: Id, newId: IdGenerator): Deck[] {
  const deck = deckOfRect(decks, rectId);
  if (!deck) return decks as Deck[];
  const rest = deck.rects.filter((r) => r.id !== rectId);
  return joinDecks(rest.length === 0 ? decks.filter((d) => d !== deck) : decks.map((d) => (d === deck ? { ...d, rects: rest } : d)), newId);
}

/** Gives a deck its decking; the same decks when it isn't a decking swatch or the deck has it already. */
export function setDecking(decks: readonly Deck[], deckId: Id, decking: SwatchId): Deck[] {
  const deck = decks.find((d) => d.id === deckId);
  if (!deck || swatchSetOf(decking) !== DECKING || (deck.decking ?? DEFAULT_DECKING) === decking) return decks as Deck[];
  return decks.map((d) => (d === deck ? { ...d, decking } : d));
}

/** Gives a deck's railing its own decking swatch, or null to match the deck again. */
export function setRailing(decks: readonly Deck[], deckId: Id, railing: SwatchId | null): Deck[] {
  const deck = decks.find((d) => d.id === deckId);
  if (!deck) return decks as Deck[];
  if (railing === null) {
    if (deck.railing === undefined) return decks as Deck[];
    const { railing: _own, ...matched } = deck;
    return decks.map((d) => (d === deck ? matched : d));
  }
  if (swatchSetOf(railing) !== DECKING || deck.railing === railing) return decks as Deck[];
  return decks.map((d) => (d === deck ? { ...d, railing } : d));
}

/**
 * Switches the railing along one outline edge of a deck off or back on.
 * The same decks when the deck has no such edge, the edge is against a
 * house wall (it has no railing to switch), or it is already as asked.
 */
export function setEdgeRailing(level: Level, deckId: Id, edgeId: string, on: boolean): Deck[] {
  const deck = level.decks.find((d) => d.id === deckId);
  const [view] = deck ? deckViews({ ...level, decks: [deck] }, 0, () => 0) : [];
  const edge = view?.edges.find((e) => e.id === edgeId);
  if (!deck || !edge || edge.againstWall || edge.railing === on) return level.decks;
  const others = (deck.railingOff ?? []).filter((id) => id !== edgeId);
  const { railingOff: _was, ...rest } = deck;
  const off = on ? others : [...others, edgeId];
  const next: Deck = off.length > 0 ? { ...rest, railingOff: off } : rest;
  return level.decks.map((d) => (d === deck ? next : d));
}

/** The area, in square feet, of the ground a level's decks cover, apart from the level's rooms. */
export function deckArea(level: Pick<Level, 'decks'>): number {
  return level.decks.reduce((sum, deck) => sum + areaOf(deck.rects), 0);
}

/** Overlapping rectangles aren't counted twice. */
const areaOf = (rects: readonly DeckRect[]) =>
  unionBoxes(rects.map(boxOf)).reduce((sum, b) => sum + (b.x1 - b.x0) * (b.y1 - b.y0), 0);

/** The rectangle being dragged out with the Deck tool. */
export interface DeckToolPreview {
  /** Opposite corners, on the 6" grid. */
  from: Vec2;
  to: Vec2;
  width: number;
  length: number;
  /** e.g. `12' 6" × 10'` */
  label: string;
}

export function deckPreview(from: Vec2, to: Vec2): DeckToolPreview {
  const width = Math.abs(to.x - from.x);
  const length = Math.abs(to.y - from.y);
  return { from, to, width, length, label: `${formatLength(width)} × ${formatLength(length)}` };
}

/**
 * One piece of a deck's outline, with an identity that stays the same while
 * that piece of edge is untouched: `id` is its two ends, `x,y>x,y`, and is
 * unique on its level. The outline runs counterclockwise round the deck
 * (clockwise round a hole), so the deck is always on an edge's left.
 */
export interface DeckEdge {
  id: string;
  from: Vec2;
  to: Vec2;
  length: number;
  /** Whether a house wall on the deck's level runs along this edge, which then needs no railing. */
  againstWall: boolean;
  /** Whether the wood railing runs along it: every edge that isn't against a house wall, unless its railing is switched off. */
  railing: boolean;
  /** Stretches of the edge, in feet from its start, where there is no railing because steps go down there. */
  railingGaps: Span[];
}

/** A post holding up the deck's underside. */
export interface DeckPost {
  position: Vec2;
  /** The deck's underside. */
  top: number;
  /** The ground height under the post, from the terrain. */
  bottom: number;
  /** `top - bottom`, always above 0: a post that would have no length isn't listed. */
  height: number;
}

/** One rectangle of a deck's top, with no overlap between pieces. `rectId` is the stored rectangle it lies in, for picking. */
export interface DeckPiece {
  rectId: Id;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** What to draw for one deck. */
export interface DeckView {
  deckId: Id;
  levelId: Id;
  /** The deck's surface, as high as its level's floor. */
  elevation: number;
  /** How thick the deck is under its surface. */
  thickness: number;
  /** The rectangles as they were drawn. */
  rects: DeckRect[];
  /** The top of the deck as boxes that don't overlap, each labelled with the rectangle it is part of. */
  pieces: DeckPiece[];
  /** The outside of the deck, counterclockwise. */
  outline: Vec2[];
  /** Openings in the deck, such as the middle of a wrap-around, clockwise. */
  holes: Vec2[][];
  /** The pieces of the outline and its holes, with railings and wall contact. */
  edges: DeckEdge[];
  /** Steps down to the ground from the edges. */
  steps: DeckStepsView[];
  /** How tall the railing stands. */
  railingHeight: number;
  /** The deck's decking swatch: cedar until another is given. */
  decking: SwatchId;
  /** The railing's swatch: the decking unless the railing was given its own. */
  railing: SwatchId;
  /** Whether the railing takes the deck's decking. */
  railingMatchesDeck: boolean;
  /** Posts down to the terrain, along the edges that aren't against a wall. */
  posts: DeckPost[];
  /** Square feet. */
  area: number;
  /** e.g. "Deck · 320 sq ft". */
  label: string;
  /** Where the label goes. */
  center: Vec2;
}

/** A deck being dragged: shown where it is now. */
export interface DeckMove {
  deckId: Id;
  /** Where the pointer pressed. */
  from: Vec2;
  /** How far the deck has slid so far. */
  by: Vec2;
}

/** The decks of a level as the scene draws them. `groundHeight` is the terrain's height at a plan point. */
export function deckViews(
  level: Level,
  elevation: number,
  groundHeight: (point: Vec2) => number,
  moving: DeckMove | null = null,
  movingSteps: StepsMove | null = null,
): DeckView[] {
  return level.decks.map((deck) => {
    const shown = moving?.deckId === deck.id ? shiftDeck(deck, moving.by) : deck;
    const rects = shown.rects;
    const pieces = unionBoxes(rects.map(boxOf)).map((box): DeckPiece => {
      const cx = (box.x0 + box.x1) / 2;
      const cy = (box.y0 + box.y1) / 2;
      const owner = rects.find((r) => r.x0 <= cx && cx <= r.x1 && r.y0 <= cy && cy <= r.y1) ?? rects[0]!;
      return { rectId: owner.id, ...box };
    });
    const [outline = [], ...holes] = outlineLoops(rects);
    const bare = outlineEdges([outline, ...holes], level, new Set(shown.railingOff));
    const steps = stepsViews(deck.id, shown.steps ?? [], bare, elevation, groundHeight, movingSteps);
    const edges = bare.map((edge) => ({ ...edge, railingGaps: edge.railing ? gapsOn(edge.id, steps) : [] }));
    const area = pieces.reduce((sum, b) => sum + (b.x1 - b.x0) * (b.y1 - b.y0), 0);
    return {
      deckId: deck.id,
      levelId: level.id,
      elevation,
      thickness: DECK_THICKNESS,
      rects,
      pieces,
      outline,
      holes,
      edges,
      steps,
      railingHeight: DECK_RAILING_HEIGHT,
      decking: deck.decking ?? DEFAULT_DECKING,
      railing: deck.railing ?? deck.decking ?? DEFAULT_DECKING,
      railingMatchesDeck: deck.railing === undefined,
      posts: deckPosts(edges, elevation - DECK_THICKNESS, groundHeight),
      area,
      label: `Deck · ${formatArea(area)}`,
      center: { x: (Math.min(...rects.map((r) => r.x0)) + Math.max(...rects.map((r) => r.x1))) / 2, y: (Math.min(...rects.map((r) => r.y0)) + Math.max(...rects.map((r) => r.y1))) / 2 },
    };
  });
}

/** A level with no house on it, to find a deck's edges without walls splitting them. */
const NO_WALLS: Pick<Level, 'corners' | 'walls'> = { corners: [], walls: [] };
const NO_EDGES: ReadonlySet<string> = new Set();

/** The outline edges of a deck on a level, split where house walls run along them, with no steps cut out of their railing. */
export function deckEdgesOf(level: Pick<Level, 'corners' | 'walls'>, deck: Deck): DeckEdge[] {
  return outlineEdges(outlineLoops(deck.rects), level, NO_EDGES);
}

type Segment = { from: Vec2; to: Vec2 };

/**
 * The loops round the covered ground: the outside first (counterclockwise),
 * then any holes (clockwise). Straight-through points are dropped.
 */
function outlineLoops(rects: readonly DeckRect[]): Vec2[][] {
  const xs = [...new Set(rects.flatMap((r) => [r.x0, r.x1]))].sort((a, b) => a - b);
  const ys = [...new Set(rects.flatMap((r) => [r.y0, r.y1]))].sort((a, b) => a - b);
  const covered = (i: number, j: number) => {
    if (i < 0 || j < 0 || i + 1 >= xs.length || j + 1 >= ys.length) return false;
    const cx = (xs[i]! + xs[i + 1]!) / 2;
    const cy = (ys[j]! + ys[j + 1]!) / 2;
    return rects.some((r) => r.x0 < cx && cx < r.x1 && r.y0 < cy && cy < r.y1);
  };
  const segments: Segment[] = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    for (let j = 0; j + 1 < ys.length; j++) {
      if (!covered(i, j)) continue;
      const [x0, x1, y0, y1] = [xs[i]!, xs[i + 1]!, ys[j]!, ys[j + 1]!];
      if (!covered(i, j - 1)) segments.push({ from: { x: x0, y: y0 }, to: { x: x1, y: y0 } });
      if (!covered(i + 1, j)) segments.push({ from: { x: x1, y: y0 }, to: { x: x1, y: y1 } });
      if (!covered(i, j + 1)) segments.push({ from: { x: x1, y: y1 }, to: { x: x0, y: y1 } });
      if (!covered(i - 1, j)) segments.push({ from: { x: x0, y: y1 }, to: { x: x0, y: y0 } });
    }
  }
  const key = (v: Vec2) => `${v.x},${v.y}`;
  const leaving = new Map<string, Segment[]>();
  for (const s of segments) leaving.set(key(s.from), [...(leaving.get(key(s.from)) ?? []), s]);
  const used = new Set<Segment>();
  const loops: Vec2[][] = [];
  for (const start of segments) {
    if (used.has(start)) continue;
    const loop: Vec2[] = [];
    let current: Segment | undefined = start;
    while (current && !used.has(current)) {
      used.add(current);
      loop.push(current.from);
      current = leaving.get(key(current.to))?.find((s) => !used.has(s));
    }
    loops.push(straighten(loop));
  }
  // The outside has the most area; the rest are holes, clockwise.
  return loops.sort((a, b) => signedArea(b) - signedArea(a));
}

/** Drops points that sit on a straight line between their neighbors. */
function straighten(loop: Vec2[]): Vec2[] {
  return loop.filter((point, i) => {
    const prev = loop[(i + loop.length - 1) % loop.length]!;
    const next = loop[(i + 1) % loop.length]!;
    return Math.abs((point.x - prev.x) * (next.y - point.y) - (point.y - prev.y) * (next.x - point.x)) > EPSILON;
  });
}

/** The edge pieces of the loops, split where a house wall of the level starts or stops running along them. */
function outlineEdges(loops: readonly (readonly Vec2[])[], level: Pick<Level, 'corners' | 'walls'>, railingOff: ReadonlySet<string>): DeckEdge[] {
  const corners = new Map(level.corners.map((c) => [c.id, c.position]));
  // Each square-on wall as the strip it covers along its own axis: `axis` x runs east-west.
  interface Strip {
    axis: 'x' | 'y';
    /** Where the wall's centerline is across the axis. */
    line: number;
    /** Where it starts and stops along the axis, corner to corner. */
    from: number;
    to: number;
    /** How far its faces are from the centerline. */
    reach: number;
  }
  const walls = level.walls.flatMap((wall): Strip[] => {
    const a = corners.get(wall.start);
    const b = corners.get(wall.end);
    if (!a || !b) return [];
    const reach = wall.thickness / 2;
    if (Math.abs(a.y - b.y) < EPSILON) return [{ axis: 'x' as const, line: a.y, from: Math.min(a.x, b.x), to: Math.max(a.x, b.x), reach }];
    if (Math.abs(a.x - b.x) < EPSILON) return [{ axis: 'y' as const, line: a.x, from: Math.min(a.y, b.y), to: Math.max(a.y, b.y), reach }];
    return [];
  });
  const edges: DeckEdge[] = [];
  for (const loop of loops) {
    loop.forEach((from, i) => {
      const to = loop[(i + 1) % loop.length]!;
      const horizontal = Math.abs(from.y - to.y) < EPSILON;
      const [start, end] = horizontal ? [from.x, to.x] : [from.y, to.y];
      const [lo, hi] = start < end ? [start, end] : [end, start];
      const line = horizontal ? from.y : from.x;
      // A wall runs along the edge when it is parallel and the edge lies within its thickness, plus half a grid step of slack for snapping.
      const along = walls
        .filter((w) => w.axis === (horizontal ? 'x' : 'y') && Math.abs(w.line - line) <= w.reach + GRID_SIZE / 2 + EPSILON)
        .map((w) => [Math.max(lo, w.from), Math.min(hi, w.to)] as const)
        .filter(([a, b]) => b - a > EPSILON);
      const cuts = [...new Set([lo, hi, ...along.flatMap(([a, b]) => [a, b])].map(tidy))].sort((a, b) => a - b);
      const forward = start < end;
      const pieces = cuts.slice(0, -1).map((c0, k) => {
        const c1 = cuts[k + 1]!;
        const middle = (c0 + c1) / 2;
        return { c0, c1, against: along.some(([a, b]) => a <= middle && middle <= b) };
      });
      for (const piece of forward ? pieces : pieces.reverse()) {
        const [s, e] = forward ? [piece.c0, piece.c1] : [piece.c1, piece.c0];
        const a = horizontal ? { x: s, y: line } : { x: line, y: s };
        const b = horizontal ? { x: e, y: line } : { x: line, y: e };
        const id = `${a.x},${a.y}>${b.x},${b.y}`;
        edges.push({
          id,
          from: a,
          to: b,
          length: tidy(Math.abs(e - s)),
          againstWall: piece.against,
          railing: !piece.against && !railingOff.has(id),
          railingGaps: [],
        });
      }
    });
  }
  return edges;
}

/** Posts at the ends of every open edge and between them, so none is more than DECK_POST_SPACING from the next. */
function deckPosts(edges: readonly DeckEdge[], top: number, groundHeight: (point: Vec2) => number): DeckPost[] {
  const seen = new Set<string>();
  const posts: DeckPost[] = [];
  for (const edge of edges) {
    if (edge.againstWall) continue;
    const spans = Math.max(1, Math.ceil(edge.length / DECK_POST_SPACING - EPSILON));
    for (let k = 0; k <= spans; k++) {
      const position = {
        x: tidy(edge.from.x + ((edge.to.x - edge.from.x) * k) / spans),
        y: tidy(edge.from.y + ((edge.to.y - edge.from.y) * k) / spans),
      };
      const id = `${position.x},${position.y}`;
      if (seen.has(id)) continue;
      seen.add(id);
      const bottom = groundHeight(position);
      if (top - bottom > MIN_POST_HEIGHT) posts.push({ position, top, bottom, height: top - bottom });
    }
  }
  return posts;
}
