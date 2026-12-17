import { describe, expect, it } from 'vitest';
import type { Queries } from './editor';
import type { Vec2 } from './model';
import { DECKING, DEFAULT_DECKING, swatchSetOf } from './swatches';
import {
  dragDeck,
  drawDeck,
  drawRoom,
  paintDeck,
  paintRailing,
  playSession,
  selectDeckEdge,
  setEdgeRailing,
  type SessionStep,
} from './testing/session';

const p = (x: number, y: number): Vec2 => ({ x, y });

const deck = (query: Queries) => query.decks()[0]!;
/** The deck's edge along the top (north end, y = 0) of a rectangle drawn from the origin. */
const edgeAt = (query: Queries, from: Vec2, to: Vec2) => {
  const edge = deck(query).edges.find((e) => e.from.x === from.x && e.from.y === from.y && e.to.x === to.x && e.to.y === to.y);
  if (!edge) throw new Error(`No deck edge from ${from.x},${from.y} to ${to.x},${to.y}`);
  return edge;
};

/** A 16 × 12 deck, drawn alone. */
const small: SessionStep[] = drawDeck(p(0, 0), p(16, 12));
const rectOf = (query: Queries) => deck(query).rects[0]!.id;

describe('decking swatches', () => {
  it('offers cedar, pressure-treated, gray composite and brown composite', () => {
    expect(DECKING.groups.flatMap((g) => g.swatches).map((s) => s.name)).toEqual([
      'Cedar',
      'Pressure-treated',
      'Gray composite',
      'Brown composite',
    ]);
    expect(swatchSetOf(DEFAULT_DECKING)).toBe(DECKING);
  });
});

describe('decking a deck', () => {
  it('shows cedar until another decking is picked', () => {
    expect(deck(playSession(small)).decking).toBe('decking.cedar');
  });

  it('gives the deck the decking clicked onto it', () => {
    const before = playSession(small);

    const query = playSession([...small, ...paintDeck('decking.gray-composite', deck(before).deckId, rectOf(before))]);

    expect(deck(query).decking).toBe('decking.gray-composite');
  });

  it('can be undone and redone', () => {
    const before = playSession(small);
    const paint = paintDeck('decking.brown-composite', deck(before).deckId, rectOf(before));

    expect(deck(playSession([...small, ...paint, 'undo'])).decking).toBe('decking.cedar');
    expect(deck(playSession([...small, ...paint, 'undo', 'redo'])).decking).toBe('decking.brown-composite');
  });

  it('keeps its decking when rectangles are joined to it', () => {
    const before = playSession(small);
    const query = playSession([
      ...small,
      ...paintDeck('decking.pressure-treated', deck(before).deckId, rectOf(before)),
      ...drawDeck(p(16, 0), p(24, 12)),
    ]);

    expect(query.decks()).toHaveLength(1);
    expect(deck(query).decking).toBe('decking.pressure-treated');
  });

  it('keeps its decking when it is moved', () => {
    const before = playSession(small);
    const query = playSession([
      ...small,
      ...paintDeck('decking.pressure-treated', deck(before).deckId, rectOf(before)),
      ...dragDeck(deck(before).deckId, rectOf(before), p(4, 4), p(10, 4)),
    ]);

    expect(deck(query).decking).toBe('decking.pressure-treated');
  });
});

describe('which swatches apply where', () => {
  it('does not put a floor on a deck', () => {
    const before = playSession(small);

    const query = playSession([...small, ...paintDeck('floor.walnut', deck(before).deckId, rectOf(before))]);

    expect(deck(query).decking).toBe('decking.cedar');
  });

  it('does not put decking in a room', () => {
    const room = drawRoom(p(0, 0), p(12, 10));
    const before = playSession(room);
    const roomId = before.roomLabels()[0]!.roomId;
    const floorBefore = before.roomFloors().find((f) => f.roomId === roomId)!.floor;

    const query = playSession([...room, { pickSwatch: 'decking.gray-composite' }, { tool: { type: 'click', target: { kind: 'room', roomId } } }]);

    expect(query.roomFloors().find((f) => f.roomId === roomId)!.floor).toBe(floorBefore);
  });

  it('still puts a floor in a room', () => {
    const room = drawRoom(p(0, 0), p(12, 10));
    const roomId = playSession(room).roomLabels()[0]!.roomId;

    const query = playSession([...room, { pickSwatch: 'floor.walnut' }, { tool: { type: 'click', target: { kind: 'room', roomId } } }]);

    expect(query.roomFloors().find((f) => f.roomId === roomId)!.floor).toBe('floor.walnut');
  });
});

describe('the railing color', () => {
  it('matches the deck unless it is given its own', () => {
    const before = playSession(small);
    const query = playSession([...small, ...paintDeck('decking.gray-composite', deck(before).deckId, rectOf(before))]);

    expect(deck(query)).toMatchObject({ railing: 'decking.gray-composite', railingMatchesDeck: true });
  });

  it('can be given its own color, which stays when the deck is decked again', () => {
    const before = playSession(small);
    const { deckId } = deck(before);
    const north = edgeAt(before, p(0, 0), p(16, 0));

    const query = playSession([
      ...small,
      ...paintRailing('decking.brown-composite', deckId, north.id),
      ...paintDeck('decking.gray-composite', deckId, rectOf(before)),
    ]);

    expect(deck(query)).toMatchObject({ decking: 'decking.gray-composite', railing: 'decking.brown-composite', railingMatchesDeck: false });
  });

  it('can be matched to the deck again', () => {
    const before = playSession(small);
    const { deckId } = deck(before);
    const north = edgeAt(before, p(0, 0), p(16, 0));

    const query = playSession([
      ...small,
      ...paintRailing('decking.brown-composite', deckId, north.id),
      { command: { type: 'setDeckRailing', deckId, railing: null } },
    ]);

    expect(deck(query)).toMatchObject({ decking: 'decking.cedar', railing: 'decking.cedar', railingMatchesDeck: true });
  });

  it('can be undone', () => {
    const before = playSession(small);
    const { deckId } = deck(before);
    const north = edgeAt(before, p(0, 0), p(16, 0));

    const query = playSession([...small, ...paintRailing('decking.brown-composite', deckId, north.id), 'undo']);

    expect(deck(query).railingMatchesDeck).toBe(true);
  });

  it('only takes decking swatches', () => {
    const before = playSession(small);
    const north = edgeAt(before, p(0, 0), p(16, 0));

    const query = playSession([...small, ...paintRailing('floor.walnut', deck(before).deckId, north.id)]);

    expect(deck(query).railingMatchesDeck).toBe(true);
  });
});

describe('switching a railing edge off', () => {
  it('takes the railing off the selected edge and puts it back', () => {
    const before = playSession(small);
    const { deckId } = deck(before);
    const north = edgeAt(before, p(0, 0), p(16, 0));

    const off = playSession([...small, ...setEdgeRailing(deckId, north.id, false)]);
    expect(edgeAt(off, p(0, 0), p(16, 0)).railing).toBe(false);
    expect(deck(off).edges.filter((e) => e.railing)).toHaveLength(3);

    const on = playSession([...small, ...setEdgeRailing(deckId, north.id, false), ...setEdgeRailing(deckId, north.id, true)]);
    expect(deck(on).edges.every((e) => e.railing)).toBe(true);
  });

  it('shows the selected edge and whether it has a railing', () => {
    const before = playSession(small);
    const north = edgeAt(before, p(0, 0), p(16, 0));

    const query = playSession([...small, ...selectDeckEdge(deck(before).deckId, north.id)]);

    expect(query.selection()).toMatchObject({ kind: 'deckEdge', id: deck(before).deckId, edgeId: north.id, length: `16'`, railing: true, againstWall: false });
  });

  it('can be undone', () => {
    const before = playSession(small);
    const north = edgeAt(before, p(0, 0), p(16, 0));

    const query = playSession([...small, ...setEdgeRailing(deck(before).deckId, north.id, false), 'undo']);

    expect(edgeAt(query, p(0, 0), p(16, 0)).railing).toBe(true);
  });

  it('survives joining more rectangles where the edge still exists', () => {
    const before = playSession(small);
    const south = edgeAt(before, p(16, 12), p(0, 12));

    // A second rectangle joins on the east; the south edge becomes longer, but the north-west and west edges do not change.
    const west = edgeAt(before, p(0, 12), p(0, 0));
    const query = playSession([
      ...small,
      ...setEdgeRailing(deck(before).deckId, west.id, false),
      ...drawDeck(p(16, 0), p(24, 12)),
    ]);

    expect(query.decks()).toHaveLength(1);
    expect(edgeAt(query, p(0, 12), p(0, 0)).railing).toBe(false);
    expect(edgeAt(query, p(0, 0), p(24, 0)).railing).toBe(true);
    expect(south.id).not.toBe(edgeAt(query, p(24, 12), p(0, 12)).id);
  });

  it('survives a deck being joined to another deck', () => {
    const query0 = playSession([...drawDeck(p(0, 0), p(10, 10)), ...drawDeck(p(20, 0), p(30, 10))]);
    const [first, second] = query0.decks();
    const west = first!.edges.find((e) => e.to.x === 0 && e.from.x === 0)!;
    const east = second!.edges.find((e) => e.from.x === 30 && e.to.x === 30)!;

    const query = playSession([
      ...drawDeck(p(0, 0), p(10, 10)),
      ...drawDeck(p(20, 0), p(30, 10)),
      ...setEdgeRailing(first!.deckId, west.id, false),
      ...setEdgeRailing(second!.deckId, east.id, false),
      ...drawDeck(p(10, 0), p(20, 10)),
    ]);

    expect(query.decks()).toHaveLength(1);
    const off = deck(query).edges.filter((e) => !e.railing).map((e) => e.id);
    expect(off.sort()).toEqual([west.id, east.id].sort());
  });

  it('moves with the deck', () => {
    const before = playSession(small);
    const { deckId } = deck(before);
    const north = edgeAt(before, p(0, 0), p(16, 0));

    const query = playSession([
      ...small,
      ...setEdgeRailing(deckId, north.id, false),
      ...dragDeck(deckId, rectOf(before), p(4, 4), p(10, 4)),
    ]);

    expect(edgeAt(query, p(6, 0), p(22, 0)).railing).toBe(false);
  });

  it('has no effect on an edge against a house wall', () => {
    const wall: SessionStep[] = [...drawRoom(p(0, 0), p(12, 10)), ...drawDeck(p(12, 0), p(24, 10))];
    const before = playSession(wall);
    const against = deck(before).edges.find((e) => e.againstWall)!;

    const query = playSession([...wall, ...setEdgeRailing(deck(before).deckId, against.id, true)]);

    expect(deck(query).edges.find((e) => e.id === against.id)!.railing).toBe(false);
  });
});
