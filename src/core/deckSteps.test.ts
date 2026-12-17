import { describe, expect, it } from 'vitest';
import type { Queries } from './editor';
import type { Vec2 } from './model';
import { stairSteps } from './stairs';
import {
  brushTerrain,
  dragDeck,
  dragSteps,
  drawDeck,
  drawRoom,
  placeSteps,
  playSession,
  selectSteps,
  type SessionStep,
} from './testing/session';

const p = (x: number, y: number): Vec2 => ({ x, y });

const addAbove: SessionStep = { command: { type: 'addLevel', where: 'above' } };
/** An upper-floor deck 16' wide (x 0 to 16) and 12' deep (y 0 to 12): its floor is 10' up. Its south edge runs from (0, 0) to (16, 0). */
const upperDeck: SessionStep[] = [addAbove, ...drawDeck(p(0, 0), p(16, 12))];
/** A hill (or hollow) about 24' across, built up from a few strokes of the brush. */
const sculpt = (brush: 'raise' | 'lower', at: Vec2): SessionStep[] => [
  ...brushTerrain(brush, 24, [at]),
  ...brushTerrain(brush, 24, [at]),
  ...brushTerrain(brush, 24, [at]),
  ...brushTerrain(brush, 24, [at]),
];

const deck = (query: Queries) => query.decks()[0]!;
const allSteps = (query: Queries) => query.decks().flatMap((d) => d.steps);
const stepsOf = (query: Queries) => allSteps(query)[0]!;

describe('placing steps', () => {
  it('puts steps on the deck edge nearest the click, facing away from the deck', () => {
    const query = playSession([...upperDeck, ...placeSteps(p(8, -0.4))]);

    expect(allSteps(query)).toHaveLength(1);
    expect(stepsOf(query)).toMatchObject({
      deckId: deck(query).deckId,
      edgeId: '0,0>16,0',
      offset: 8,
      width: 4,
      center: p(8, 0),
      outward: p(0, -1),
    });
  });

  it('faces away from the deck whichever edge it is on', () => {
    const north = playSession([...upperDeck, ...placeSteps(p(8, 12.3))]);
    const east = playSession([...upperDeck, ...placeSteps(p(16.3, 6))]);
    const west = playSession([...upperDeck, ...placeSteps(p(-0.3, 6))]);

    expect(stepsOf(north).outward).toEqual(p(0, 1));
    expect(stepsOf(east).outward).toEqual(p(1, 0));
    expect(stepsOf(west).outward).toEqual(p(-1, 0));
  });

  it('snaps along the edge to the 6" grid, and stays on it', () => {
    expect(stepsOf(playSession([...upperDeck, ...placeSteps(p(3.3, -0.2))])).offset).toBe(3.5);
    // 4' wide steps can't hang off the end of the edge.
    expect(stepsOf(playSession([...upperDeck, ...placeSteps(p(0.2, -0.2))])).offset).toBe(2);
    expect(stepsOf(playSession([...upperDeck, ...placeSteps(p(16.4, -0.2))])).offset).toBe(14);
  });

  it('goes only on a deck edge', () => {
    // The middle of the deck, and a spot far from it.
    expect(allSteps(playSession([...upperDeck, ...placeSteps(p(8, 6))]))).toEqual([]);
    expect(allSteps(playSession([...upperDeck, ...placeSteps(p(40, 40))]))).toEqual([]);
    expect(allSteps(playSession(placeSteps(p(8, 0))))).toEqual([]);
  });

  it('does not go on a deck edge that is against a house wall', () => {
    const house = drawRoom(p(0, 0), p(12, 10));
    const query = playSession([...house, ...drawDeck(p(12, 0), p(24, 10)), ...placeSteps(p(12, 5))]);

    expect(allSteps(query)).toEqual([]);
  });

  it('does not go where other steps already are, nor on an edge too short for them', () => {
    const twice = playSession([...upperDeck, ...placeSteps(p(8, -0.2)), ...placeSteps(p(9, -0.2))]);
    const tiny = playSession([addAbove, ...drawDeck(p(0, 0), p(3, 10)), ...placeSteps(p(1.5, -0.2))]);

    expect(allSteps(twice)).toHaveLength(1);
    expect(allSteps(tiny)).toEqual([]);
  });

  it('is one undo step', () => {
    const placed = [...upperDeck, ...placeSteps(p(8, -0.2))];

    expect(allSteps(playSession([...placed, 'undo']))).toEqual([]);
    expect(allSteps(playSession([...placed, 'undo', 'redo']))).toHaveLength(1);
  });
});

describe('the number of steps', () => {
  it('comes from the deck height over flat ground, by the house stairs rules', () => {
    const query = playSession([...upperDeck, ...placeSteps(p(8, -0.2))]);
    const steps = stepsOf(query);

    // 10' up in risers of at most 7¾": 16 of them, with 15 treads of 10" between.
    expect(steps).toMatchObject({ rise: 10, risers: 16, riserHeight: 0.625, treadDepth: 10 / 12, run: 12.5 });
    expect(steps).toMatchObject({ risers: stairSteps(10).risers, run: stairSteps(10).run });
  });

  it('is the deck height, not the level height: a lower deck needs fewer', () => {
    const query = playSession([...drawDeck(p(0, 0), p(16, 12)), ...placeSteps(p(8, -0.2))]);

    // The main floor is level with the ground.
    expect(stepsOf(query)).toMatchObject({ rise: 0, risers: 0, run: 0 });
  });

  it('lands where the ground is: raising the ground under the steps takes steps away', () => {
    const flat = playSession([...upperDeck, ...placeSteps(p(8, -0.2))]);
    // The steps reach out 12.5' south from the edge; the hill is under their foot.
    const hill = playSession([...upperDeck, ...placeSteps(p(8, -0.2)), ...sculpt('raise', p(8, -8))]);

    expect(stepsOf(hill).risers).toBeLessThan(stepsOf(flat).risers);
    expect(stepsOf(hill).rise).toBeLessThan(stepsOf(flat).rise);
    expect(stepsOf(hill).landingHeight).toBeGreaterThan(0);
  });

  it('grows when the ground is dug out under the steps, and goes back with undo', () => {
    const placed = [...upperDeck, ...placeSteps(p(8, -0.2))];
    const hollow = playSession([...placed, ...sculpt('lower', p(8, -8))]);

    expect(stepsOf(hollow).risers).toBeGreaterThan(16);
    // Each of the four strokes is an undo step.
    expect(stepsOf(playSession([...placed, ...sculpt('lower', p(8, -8)), 'undo', 'undo', 'undo', 'undo'])).risers).toBe(16);
  });

  it('is measured at the foot of the steps, not under the deck', () => {
    // A hill under the middle of the deck, away from where the steps land, changes nothing.
    const query = playSession([...upperDeck, ...placeSteps(p(8, -0.2)), ...sculpt('raise', p(8, 14))]);

    expect(stepsOf(query).risers).toBe(16);
  });
});

describe('the railing gap', () => {
  it('opens along the steps where they meet the deck, and nowhere else', () => {
    const query = playSession([...upperDeck, ...placeSteps(p(8, -0.2))]);
    const edges = deck(query).edges;

    expect(edges.find((e) => e.id === '0,0>16,0')!.railingGaps).toEqual([{ from: 6, to: 10 }]);
    expect(edges.filter((e) => e.id !== '0,0>16,0').map((e) => e.railingGaps)).toEqual([[], [], []]);
    expect(edges.every((e) => e.railing)).toBe(true);
  });

  it('is there for every edge without steps', () => {
    expect(deck(playSession(upperDeck)).edges.map((e) => e.railingGaps)).toEqual([[], [], [], []]);
  });

  it('follows the steps when they move or change width, and closes when they are deleted', () => {
    const placed = [...upperDeck, ...placeSteps(p(8, -0.2))];
    const gap = (query: Queries) => deck(query).edges.find((e) => e.id === '0,0>16,0')!.railingGaps;
    const ids = (steps: SessionStep[]) => {
      const query = playSession(steps);
      return selectSteps(deck(query).deckId, stepsOf(query).stepsId);
    };

    expect(gap(playSession([...placed, ...ids(placed), { size: 'deckStepsWidth', typed: '6' }, 'enter']))).toEqual([{ from: 5, to: 11 }]);
    expect(gap(playSession([...placed, ...dragSteps(deck(playSession(placed)).deckId, stepsOf(playSession(placed)).stepsId, p(8, -1), p(12, -1))]))).toEqual([{ from: 10, to: 14 }]);
    expect(gap(playSession([...placed, ...ids(placed), { command: { type: 'deleteSelection' } }]))).toEqual([]);
  });
});

describe('selecting, sizing, moving and deleting', () => {
  const placed = [...upperDeck, ...placeSteps(p(8, -0.2))];
  const selected = () => {
    const query = playSession(placed);
    return [...placed, ...selectSteps(deck(query).deckId, stepsOf(query).stepsId)];
  };

  it('shows the steps in the side panel', () => {
    expect(playSession(selected()).selection()).toMatchObject({ kind: 'deckSteps', width: `4'`, steps: 16, rise: `10'`, run: `12' 6"` });
  });

  it('can be given a typed width', () => {
    const query = playSession([...selected(), { size: 'deckStepsWidth', typed: `6'` }, 'enter']);

    expect(stepsOf(query)).toMatchObject({ width: 6, offset: 8 });
    expect(query.selection()).toMatchObject({ width: `6'` });
  });

  it('refuses widths that are not allowed, or do not fit the edge', () => {
    for (const typed of ['1', '13', 'wide', '17']) {
      const typing = playSession([...selected(), { size: 'deckStepsWidth', typed }]);
      expect(typing.sizeEdit()?.error).toBeTruthy();
      expect(stepsOf(playSession([...selected(), { size: 'deckStepsWidth', typed }, 'enter'])).width).toBe(4);
    }
  });

  it('keeps wide steps on the edge by sliding them in', () => {
    const query = playSession([...upperDeck, ...placeSteps(p(14.3, -0.2))]);
    const steps = stepsOf(query);

    const widened = playSession([
      ...upperDeck,
      ...placeSteps(p(14.3, -0.2)),
      ...selectSteps(deck(query).deckId, steps.stepsId),
      { size: 'deckStepsWidth', typed: '8' },
      'enter',
    ]);
    expect(stepsOf(widened)).toMatchObject({ width: 8, offset: 12 });
  });

  it('undoes a width change', () => {
    const query = playSession([...selected(), { size: 'deckStepsWidth', typed: '6' }, 'enter', 'undo']);

    expect(stepsOf(query).width).toBe(4);
  });

  it('slides along the edge when dragged, in 6" steps', () => {
    const base = playSession(placed);
    const query = playSession([...placed, ...dragSteps(deck(base).deckId, stepsOf(base).stepsId, p(8, -1), p(11.2, -3))]);

    expect(stepsOf(query)).toMatchObject({ edgeId: '0,0>16,0', offset: 11, center: p(11, 0) });
    expect(query.selection()).toMatchObject({ kind: 'deckSteps' });
  });

  it('stops at the ends of the edge', () => {
    const base = playSession(placed);
    const query = playSession([...placed, ...dragSteps(deck(base).deckId, stepsOf(base).stepsId, p(8, -1), p(40, -1))]);

    expect(stepsOf(query).offset).toBe(14);
  });

  it('shows where they would land while dragged, and is one undo step', () => {
    const base = playSession(placed);
    const [deckId, stepsId] = [deck(base).deckId, stepsOf(base).stepsId];
    const dragging = playSession([
      ...placed,
      { selectTool: 'select' },
      { tool: { type: 'pointerDown', point: p(8, -1), target: { kind: 'deckSteps', deckId, stepsId } } },
      { tool: { type: 'pointerMove', point: p(5, -1) } },
    ]);

    expect(stepsOf(dragging).offset).toBe(5);
    expect(dragging.isDraggingItem()).toBe(true);
    expect(stepsOf(playSession([...placed, ...dragSteps(deckId, stepsId, p(8, -1), p(5, -1)), 'undo'])).offset).toBe(8);
  });

  it('does not slide onto other steps', () => {
    const two = [...placed, ...placeSteps(p(12.2, -0.2))];
    const base = playSession(two);
    const [first, second] = allSteps(base);
    const query = playSession([...two, ...dragSteps(deck(base).deckId, second!.stepsId, p(12, -1), p(9, -1))]);

    expect(first!.offset).toBe(8);
    expect(allSteps(query).find((s) => s.stepsId === second!.stepsId)!.offset).toBe(12);
  });

  it('is deleted with the selection, and comes back with undo', () => {
    const deleted = playSession([...selected(), { command: { type: 'deleteSelection' } }]);

    expect(allSteps(deleted)).toEqual([]);
    expect(deleted.selection()).toBeNull();
    expect(allSteps(playSession([...selected(), { command: { type: 'deleteSelection' } }, 'undo']))).toHaveLength(1);
  });
});

describe('steps staying with their deck', () => {
  const placed = [...upperDeck, ...placeSteps(p(8, -0.2))];

  it('slide along when the deck is moved', () => {
    const base = playSession(placed);
    const d = deck(base);
    const query = playSession([...placed, ...dragDeck(d.deckId, d.rects[0]!.id, p(8, 6), p(11, 8))]);

    expect(stepsOf(query)).toMatchObject({ edgeId: '3,2>19,2', offset: 8, center: p(11, 2) });
  });

  it('survive another rectangle joining the deck, as long as their edge is still there', () => {
    const query = playSession([...placed, ...drawDeck(p(16, 0), p(24, 6))]);

    // The new rectangle covers the east end of the south edge, so the edge becomes longer: 0 to 24.
    expect(allSteps(query)).toHaveLength(1);
    expect(stepsOf(query)).toMatchObject({ offset: 8, center: p(8, 0), edgeId: '0,0>24,0' });
  });

  it('go when their edge goes', () => {
    const query = playSession([...placed, ...drawDeck(p(0, -6), p(16, 0))]);

    // The edge the steps stood on is now inside the deck.
    expect(allSteps(query)).toEqual([]);
  });

  it('stay with the deck that still has their edge when it splits in two', () => {
    const wide = [addAbove, ...drawDeck(p(0, 0), p(10, 10)), ...drawDeck(p(20, 0), p(30, 10)), ...drawDeck(p(10, 2), p(20, 8))];
    const joined = playSession([...wide, ...placeSteps(p(25, -0.2))]);
    const bridge = joined.decks()[0]!.rects.find((r) => r.x0 === 10)!;
    const apart = playSession([...wide, ...placeSteps(p(25, -0.2)), { command: { type: 'deleteDeckRect', rectId: bridge.id } }]);

    expect(apart.decks()).toHaveLength(2);
    expect(apart.decks().map((d) => d.steps.length).sort()).toEqual([0, 1]);
    expect(allSteps(apart)[0]).toMatchObject({ center: p(25, 0) });
  });

  it('belong to their own level', () => {
    const query = playSession([...placed, addAbove, ...drawDeck(p(0, 0), p(16, 12))]);

    expect(query.decks()[0]!.steps).toEqual([]);
    expect(query.decks(query.levelStack()[1]!.id)[0]!.steps).toHaveLength(1);
  });
});

describe('with the railing switches', () => {
  const placed = [...upperDeck, ...placeSteps(p(8, -0.2))];
  const deckId = (query: Queries) => deck(query).deckId;

  it('leave an edge with its railing switched off without a gap to cut', () => {
    const query = playSession([...placed, { command: { type: 'setDeckEdgeRailing', deckId: deckId(playSession(placed)), edgeId: '0,0>16,0', on: false } }]);
    const south = deck(query).edges.find((e) => e.id === '0,0>16,0')!;

    expect(south).toMatchObject({ railing: false, railingGaps: [] });
    expect(allSteps(query)).toHaveLength(1);
  });

  it('keep the switches of other edges, and the steps, when the deck is moved', () => {
    const base = playSession(placed);
    const d = deck(base);
    const query = playSession([
      ...placed,
      { command: { type: 'setDeckEdgeRailing', deckId: d.deckId, edgeId: '16,0>16,12', on: false } },
      ...dragDeck(d.deckId, d.rects[0]!.id, p(8, 6), p(11, 8)),
    ]);

    expect(deck(query).edges.filter((e) => !e.railing).map((e) => e.id)).toEqual(['19,2>19,14']);
    expect(deck(query).edges.find((e) => e.id === '3,2>19,2')!.railingGaps).toEqual([{ from: 6, to: 10 }]);
  });

  it('keep the steps of both decks when a rectangle joins them', () => {
    const query = playSession([
      addAbove,
      ...drawDeck(p(0, 0), p(10, 10)),
      ...drawDeck(p(20, 0), p(30, 10)),
      ...placeSteps(p(5, -0.2)),
      ...placeSteps(p(25, -0.2)),
      ...drawDeck(p(10, 2), p(20, 8)),
    ]);

    expect(query.decks()).toHaveLength(1);
    expect(allSteps(query).map((s) => s.center)).toEqual([p(5, 0), p(25, 0)]);
  });
});
