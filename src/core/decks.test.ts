import { describe, expect, it } from 'vitest';
import { createEditor, modeOfTool, type Queries } from './editor';
import type { Vec2 } from './model';
import { brushTerrain, drawDeck, drawRoom, dragDeck, playSession, selectDeck, sequentialIds, type SessionStep } from './testing/session';

const p = (x: number, y: number): Vec2 => ({ x, y });

const addAbove: SessionStep = { command: { type: 'addLevel', where: 'above' } };
/** A main floor with an upper floor over it, working on the upper floor (its floor is 10' up). */
const upstairs: SessionStep[] = [addAbove];

const decks = (query: Queries) => query.decks();
/** A hill (or hollow) about 24' across, built up from a few strokes of the brush. */
const sculpt = (brush: 'raise' | 'lower', at: Vec2): SessionStep[] => [
  ...brushTerrain(brush, 24, [at]),
  ...brushTerrain(brush, 24, [at]),
  ...brushTerrain(brush, 24, [at]),
  ...brushTerrain(brush, 24, [at]),
];

describe('drawing a deck', () => {
  it('makes a deck from a dragged rectangle', () => {
    const query = playSession(drawDeck(p(0, 0), p(16, 12)));

    expect(decks(query)).toHaveLength(1);
    expect(decks(query)[0]).toMatchObject({
      area: 192,
      label: 'Deck · 192 sq ft',
      outline: [p(0, 0), p(16, 0), p(16, 12), p(0, 12)],
    });
  });

  it('sits at the floor height of the level it is drawn on', () => {
    expect(decks(playSession(drawDeck(p(0, 0), p(16, 12))))[0]!.elevation).toBe(0);
    // A 9' ceiling and a 1' floor put the upper floor 10' up.
    expect(decks(playSession([...upstairs, ...drawDeck(p(0, 0), p(16, 12))]))[0]!.elevation).toBe(10);
  });

  it('snaps to the 6" grid, like the house', () => {
    const query = playSession(drawDeck(p(0.1, 0.2), p(16.3, 12.4)));

    expect(decks(query)[0]!.outline).toEqual([p(0, 0), p(16.5, 0), p(16.5, 12.5), p(0, 12.5)]);
  });

  it('shows the rectangle and its size while it is dragged', () => {
    const query = playSession([
      { selectTool: 'deck' },
      { tool: { type: 'pointerDown', point: p(0, 0) } },
      { tool: { type: 'pointerMove', point: p(12.5, 10) } },
    ]);

    expect(query.deckToolPreview()).toEqual({ from: p(0, 0), to: p(12.5, 10), width: 12.5, length: 10, label: `12' 6" × 10'` });
    expect(decks(query)).toEqual([]);
  });

  it('draws nothing from a click without a drag', () => {
    expect(decks(playSession(drawDeck(p(4, 4), p(4, 4))))).toEqual([]);
  });

  it('belongs to its level: each level has its own decks', () => {
    const query = playSession([...drawDeck(p(0, 0), p(8, 8)), addAbove, ...drawDeck(p(0, 0), p(10, 10))]);
    const [main, upper] = query.levelStack();

    expect(query.decks(main!.id).map((d) => d.area)).toEqual([64]);
    expect(query.decks(upper!.id).map((d) => d.area)).toEqual([100]);
    expect(query.decks().map((d) => d.area)).toEqual([100]);
  });
});

describe('joining rectangles', () => {
  it('makes one deck with one outline from rectangles that touch', () => {
    const query = playSession([...drawDeck(p(0, 0), p(10, 10)), ...drawDeck(p(10, 0), p(20, 10))]);

    expect(decks(query)).toHaveLength(1);
    expect(decks(query)[0]).toMatchObject({ area: 200, outline: [p(0, 0), p(20, 0), p(20, 10), p(0, 10)] });
  });

  it('makes an L-shaped deck from two drags', () => {
    const query = playSession([...drawDeck(p(0, 0), p(20, 10)), ...drawDeck(p(0, 10), p(10, 20))]);

    expect(decks(query)).toHaveLength(1);
    expect(decks(query)[0]!.outline).toEqual([p(0, 0), p(20, 0), p(20, 10), p(10, 10), p(10, 20), p(0, 20)]);
    expect(decks(query)[0]!.label).toBe('Deck · 300 sq ft');
  });

  it('makes a wrap-around deck from three drags', () => {
    const query = playSession([
      ...drawDeck(p(0, 0), p(30, 8)),
      ...drawDeck(p(30, 0), p(38, 30)),
      ...drawDeck(p(8, 22), p(30, 30)),
    ]);

    expect(decks(query)).toHaveLength(1);
    // 30' × 8' along the north, 8' × 30' down the east and 22' × 8' along the south.
    expect(decks(query)[0]!.area).toBe(240 + 240 + 176);
  });

  it('does not count overlapping ground twice', () => {
    const query = playSession([...drawDeck(p(0, 0), p(10, 10)), ...drawDeck(p(5, 5), p(15, 15))]);

    expect(decks(query)).toHaveLength(1);
    expect(decks(query)[0]!.area).toBe(175);
  });

  it('keeps rectangles that only meet at a corner, or are apart, as separate decks', () => {
    const query = playSession([
      ...drawDeck(p(0, 0), p(10, 10)),
      ...drawDeck(p(10, 10), p(20, 20)),
      ...drawDeck(p(30, 0), p(40, 10)),
    ]);

    expect(decks(query).map((d) => d.area)).toEqual([100, 100, 100]);
  });

  it('joins two decks when a drag bridges them', () => {
    const query = playSession([
      ...drawDeck(p(0, 0), p(10, 10)),
      ...drawDeck(p(20, 0), p(30, 10)),
      ...drawDeck(p(10, 2), p(20, 8)),
    ]);

    expect(decks(query)).toHaveLength(1);
    expect(decks(query)[0]!.area).toBe(260);
  });

  it('joins only rectangles on the same level', () => {
    const query = playSession([...drawDeck(p(0, 0), p(10, 10)), addAbove, ...drawDeck(p(10, 0), p(20, 10))]);

    expect(query.decks()).toHaveLength(1);
    expect(query.decks(query.levelStack()[0]!.id)).toHaveLength(1);
  });

  it('gives its pieces to draw without overlaps, each in the rectangle it came from', () => {
    const query = playSession([...drawDeck(p(0, 0), p(10, 10)), ...drawDeck(p(5, 5), p(15, 15))]);
    const deck = decks(query)[0]!;

    const area = deck.pieces.reduce((sum, b) => sum + (b.x1 - b.x0) * (b.y1 - b.y0), 0);
    expect(area).toBe(175);
    expect(new Set(deck.pieces.map((b) => b.rectId))).toEqual(new Set(deck.rects.map((r) => r.id)));
  });

  it('keeps a deck\'s identity while rectangles join it, and splits it again when one goes', () => {
    const joined = [...drawDeck(p(0, 0), p(10, 10)), ...drawDeck(p(20, 0), p(30, 10)), ...drawDeck(p(10, 2), p(20, 8))];
    const first = decks(playSession(joined.slice(0, 4)))[0]!;
    const bridge = decks(playSession(joined))[0]!.rects.find((r) => r.x0 === 10)!;

    expect(decks(playSession(joined))[0]!.deckId).toBe(first.deckId);
    const apart = playSession([...joined, { command: { type: 'deleteDeckRect', rectId: bridge.id } }]);
    expect(decks(apart).map((d) => d.area)).toEqual([100, 100]);
    expect(decks(apart)[0]!.deckId).toBe(first.deckId);
    expect(decks(apart)[1]!.deckId).not.toBe(first.deckId);
  });
});

describe('railings', () => {
  const house = drawRoom(p(0, 0), p(12, 10));
  const edgeLengths = (query: Queries, railing: boolean) =>
    decks(query)[0]!.edges.filter((e) => e.railing === railing).map((e) => e.length);

  it('run along every edge of a deck in the open', () => {
    const query = playSession(drawDeck(p(30, 0), p(46, 12)));

    expect(decks(query)[0]!.edges.map((e) => [e.length, e.againstWall, e.railing])).toEqual([
      [16, false, true],
      [12, false, true],
      [16, false, true],
      [12, false, true],
    ]);
    expect(decks(query)[0]!.railingHeight).toBe(3);
  });

  it('leave out the edge against a house wall', () => {
    const query = playSession([...house, ...drawDeck(p(12, 0), p(24, 10))]);
    const deck = decks(query)[0]!;

    expect(deck.edges.filter((e) => e.againstWall)).toMatchObject([{ from: p(12, 10), to: p(12, 0), railing: false }]);
    expect(edgeLengths(query, true)).toEqual([12, 10, 12]);
  });

  it('leave out only the stretch that is against the wall', () => {
    const query = playSession([...house, ...drawDeck(p(12, -5), p(24, 15))]);
    const west = decks(query)[0]!.edges.filter((e) => e.from.x === 12 && e.to.x === 12);

    // The house's east wall runs from y = 0 to y = 10; the deck goes 5' past it at each end.
    expect(west.map((e) => [e.againstWall, e.length])).toEqual([
      [false, 5],
      [true, 10],
      [false, 5],
    ]);
  });

  it('count a deck snapped to the face of the wall as against it', () => {
    // The wall's face is a quarter foot off its centerline; the deck snaps to the 6" grid beside it.
    const query = playSession([...house, ...drawDeck(p(12.5, 0), p(24, 10))]);

    expect(decks(query)[0]!.edges.some((e) => e.againstWall)).toBe(true);
  });

  it('are not left out for an edge that merely runs parallel to a wall elsewhere', () => {
    const query = playSession([...house, ...drawDeck(p(14, 0), p(26, 10))]);

    expect(decks(query).every((d) => d.edges.every((e) => !e.againstWall))).toBe(true);
  });

  it('only count walls on the deck\'s own level', () => {
    const query = playSession([...house, addAbove, ...drawDeck(p(12, 0), p(24, 10))]);

    expect(decks(query)[0]!.edges.every((e) => e.railing)).toBe(true);
  });

  it('give each edge an identity that stays while that edge is untouched', () => {
    const before = playSession(drawDeck(p(30, 0), p(46, 12)));
    const after = playSession([...drawDeck(p(30, 0), p(46, 12)), ...drawDeck(p(30, 12), p(38, 20))]);
    const ids = (query: Queries) => decks(query)[0]!.edges.map((e) => e.id);

    expect(new Set(ids(before)).size).toBe(4);
    // The east and south edges don't change when a wing is added on the north.
    expect(ids(after)).toEqual(expect.arrayContaining([ids(before)[0], ids(before)[1]]));
    expect(ids(after)).not.toContain(ids(before)[2]);
  });
});

describe('posts', () => {
  // The upper floor is 10' up, so the deck's underside is at 9.5'.
  const upper = (corners: [Vec2, Vec2]): SessionStep[] => [...upstairs, ...drawDeck(...corners)];

  it('run from the deck down to the ground, at the corners and every 8 ft or less along open edges', () => {
    const posts = decks(playSession(upper([p(30, 0), p(46, 12)])))[0]!.posts;

    expect(posts).toHaveLength(8);
    expect(posts.map((q) => q.position)).toEqual(
      expect.arrayContaining([p(30, 0), p(38, 0), p(46, 0), p(46, 6), p(46, 12), p(38, 12), p(30, 12), p(30, 6)]),
    );
    expect(posts.every((q) => q.top === 9.5 && q.bottom === 0 && q.height === 9.5)).toBe(true);
  });

  it('have no posts along the edge against a house wall', () => {
    const query = playSession([...upstairs, ...drawRoom(p(0, 0), p(12, 10)), ...drawDeck(p(12, 0), p(28, 10))]);
    const posts = decks(query)[0]!.posts.map((q) => q.position);

    expect(posts).not.toContainEqual(p(12, 5));
    expect(posts).toEqual(expect.arrayContaining([p(12, 0), p(12, 10), p(28, 0), p(28, 10)]));
  });

  it('are shorter where the ground is raised under the deck', () => {
    const flat = decks(playSession(upper([p(30, 30), p(46, 42)])))[0]!.posts;
    const query = playSession([...sculpt('raise', p(46, 36)), ...upper([p(30, 30), p(46, 42)])]);
    const raised = decks(query)[0]!.posts;

    const at = (posts: typeof flat, x: number, y: number) => posts.find((q) => q.position.x === x && q.position.y === y)!;
    expect(query.groundHeight(p(46, 36))).toBeGreaterThan(0.5);
    expect(at(raised, 46, 36).bottom).toBe(query.groundHeight(p(46, 36)));
    expect(at(raised, 46, 36).height).toBeCloseTo(9.5 - query.groundHeight(p(46, 36)), 6);
    expect(at(raised, 46, 36).height).toBeLessThan(at(flat, 46, 36).height);
    // Far from the hill the posts are as long as ever.
    expect(at(raised, 30, 30).height).toBeCloseTo(9.5, 1);
  });

  it('grow where the ground falls away', () => {
    // A deck on the ground level stands on the ground, so it needs no posts on flat land...
    const flat = playSession(drawDeck(p(30, 30), p(46, 42)));
    expect(decks(flat)[0]!.posts).toEqual([]);
    // ...but they appear where a hollow is dug under it.
    const query = playSession([...sculpt('lower', p(46, 36)), ...drawDeck(p(30, 30), p(46, 42))]);
    const posts = decks(query)[0]!.posts;

    expect(posts.length).toBeGreaterThan(0);
    expect(posts.every((q) => q.height > 0 && q.bottom < 0)).toBe(true);
    expect(posts.find((q) => q.position.x === 46 && q.position.y === 36)!.height).toBeCloseTo(-0.5 - query.groundHeight(p(46, 36)), 6);
  });
});

describe('typing a deck rectangle\'s size', () => {
  const drawn = drawDeck(p(0, 0), p(10, 8));
  const select = (query: Queries) => selectDeck(decks(query)[0]!.deckId, decks(query)[0]!.rects[0]!.id);

  it('shows the selected rectangle\'s size', () => {
    const query = playSession([...drawn, ...select(playSession(drawn))]);

    expect(query.selection()).toMatchObject({ kind: 'deck', width: `10'`, length: `8'`, size: `10' × 8'`, area: '80 sq ft', rects: 1 });
  });

  it('changes the width, growing east, and the length, growing south', () => {
    const steps = [...drawn, ...select(playSession(drawn))];
    const query = playSession([...steps, { size: 'deckWidth', typed: `12' 6"` }, 'enter', { size: 'deckLength', typed: `10'` }, 'enter']);

    expect(decks(query)[0]!.outline).toEqual([p(0, -2), p(12.5, -2), p(12.5, 8), p(0, 8)]);
  });

  it('previews until Enter, and Escape puts it back', () => {
    const steps = [...drawn, ...select(playSession(drawn)), { size: 'deckWidth', typed: '14' } as SessionStep];

    expect(decks(playSession(steps))[0]!.area).toBe(112);
    expect(decks(playSession([...steps, 'escape']))[0]!.area).toBe(80);
  });

  it('joins and splits with the rectangles around it', () => {
    const steps = [...drawDeck(p(0, 0), p(10, 8)), ...drawDeck(p(12, 0), p(20, 8))];
    const first = decks(playSession(steps))[0]!;
    expect(first.area).toBe(80);
    expect(decks(playSession(steps))).toHaveLength(2);
    const grown = playSession([...steps, ...selectDeck(first.deckId, first.rects[0]!.id), { size: 'deckWidth', typed: `12'` }, 'enter']);

    expect(decks(grown)).toHaveLength(1);
    expect(decks(grown)[0]!.area).toBe(96 + 64 - 0);
  });

  it('refuses text that is not a size or does not fit', () => {
    const steps = [...drawn, ...select(playSession(drawn))];

    expect(playSession([...steps, { size: 'deckWidth', typed: 'wide' }]).sizeEdit()?.error).toMatch(/size like/);
    expect(playSession([...steps, { size: 'deckWidth', typed: `500'` }]).sizeEdit()?.error).toMatch(/doesn't fit/);
    expect(decks(playSession([...steps, { size: 'deckWidth', typed: `500'` }, 'enter']))[0]!.area).toBe(80);
  });
});

describe('moving and deleting decks', () => {
  const drawn = drawDeck(p(0, 0), p(10, 8));
  const first = () => decks(playSession(drawn))[0]!;

  it('slides the whole deck in 6" steps with the Select tool', () => {
    const { deckId, rects } = first();
    const dragged = [...drawn, ...dragDeck(deckId, rects[0]!.id, p(5, 4), p(12.1, 9.9))];
    const query = playSession(dragged);

    expect(decks(query)[0]!.outline).toEqual([p(7, 6), p(17, 6), p(17, 14), p(7, 14)]);
    expect(query.selection()).toMatchObject({ kind: 'deck' });
  });

  it('shows the deck where it is while it is dragged, and puts it back when nothing moves', () => {
    const { deckId, rects } = first();
    const query = playSession([
      ...drawn,
      { selectTool: 'select' },
      { tool: { type: 'pointerDown', point: p(5, 4), target: { kind: 'deck', deckId, rectId: rects[0]!.id } } },
      { tool: { type: 'pointerMove', point: p(9, 4) } },
    ]);

    expect(query.isDraggingItem()).toBe(true);
    expect(decks(query)[0]!.outline[0]).toEqual(p(4, 0));
    expect(playSession([...drawn, ...dragDeck(deckId, rects[0]!.id, p(5, 4), p(5.2, 4.1))]).canUndo()).toBe(true);
    expect(decks(playSession([...drawn, ...dragDeck(deckId, rects[0]!.id, p(5, 4), p(5.2, 4.1))]))[0]!.outline[0]).toEqual(p(0, 0));
  });

  it('joins a moved deck to the one it lands against', () => {
    const steps = [...drawn, ...drawDeck(p(20, 0), p(30, 8))];
    const [near, far] = decks(playSession(steps));
    const query = playSession([...steps, ...dragDeck(far!.deckId, far!.rects[0]!.id, p(25, 4), p(15, 4))]);

    expect(near).toBeDefined();
    expect(decks(query)).toHaveLength(1);
    expect(decks(query)[0]!.area).toBe(160);
  });

  it('deletes the selected rectangle with the Delete key, and the whole deck on request', () => {
    const steps = [...drawDeck(p(0, 0), p(10, 8)), ...drawDeck(p(10, 0), p(20, 8))];
    const deck = decks(playSession(steps))[0]!;
    const selected = [...steps, ...selectDeck(deck.deckId, deck.rects[1]!.id)];

    const one = playSession([...selected, { command: { type: 'deleteSelection' } }]);
    expect(decks(one).map((d) => d.area)).toEqual([80]);
    expect(one.selection()).toBeNull();

    const all = playSession([...selected, { command: { type: 'deleteDeck', deckId: deck.deckId } }]);
    expect(decks(all)).toEqual([]);
  });

  it('can be undone and redone', () => {
    const { deckId, rects } = first();
    const steps = [...drawn, ...dragDeck(deckId, rects[0]!.id, p(5, 4), p(10, 4)), { command: { type: 'deleteDeck', deckId } } as SessionStep];

    expect(decks(playSession(steps))).toEqual([]);
    expect(decks(playSession([...steps, 'undo']))[0]!.outline[0]).toEqual(p(5, 0));
    expect(decks(playSession([...steps, 'undo', 'undo']))[0]!.outline[0]).toEqual(p(0, 0));
    expect(decks(playSession([...steps, 'undo', 'undo', 'undo']))).toEqual([]);
    expect(decks(playSession([...steps, 'undo', 'undo', 'undo', 'redo']))).toHaveLength(1);
  });

  it('drops the selection when undo takes the deck away', () => {
    const { deckId, rects } = first();
    const query = playSession([...drawn, ...selectDeck(deckId, rects[0]!.id), 'undo']);

    expect(query.selection()).toBeNull();
  });
});

describe('the Deck tool\'s tab', () => {
  it('is in Build, and is ignored in the other tabs', () => {
    const editor = createEditor({ newId: sequentialIds() });
    expect(modeOfTool('deck')).toBe('build');

    editor.setMode('decorate');
    editor.selectTool('deck');
    expect(editor.query.activeTool()).toBe('select');
    editor.setMode('yard');
    editor.selectTool('deck');
    expect(editor.query.activeTool()).toBe('select');
    editor.setMode('build');
    editor.selectTool('deck');
    expect(editor.query.activeTool()).toBe('deck');
  });

  it('drops a half-dragged rectangle when the tab changes', () => {
    const query = playSession([
      { selectTool: 'deck' },
      { tool: { type: 'pointerDown', point: p(0, 0) } },
      { tool: { type: 'pointerMove', point: p(8, 8) } },
      { mode: 'decorate' },
    ]);

    expect(query.deckToolPreview()).toBeNull();
  });
});

describe('decks and plans', () => {
  const planId = () => playSession([]).activePlan().id;
  const duplicate: SessionStep = { command: { type: 'duplicatePlan', planId: planId() } };

  it('are copied with the plan, and the copy changes on its own', () => {
    const query = playSession([...drawDeck(p(0, 0), p(16, 20)), duplicate, ...drawDeck(p(16, 0), p(24, 20))]);

    expect(query.activePlan().name).toBe('Today copy');
    expect(decks(query).map((d) => d.area)).toEqual([480]);
    const original = playSession([...drawDeck(p(0, 0), p(16, 20)), duplicate, ...drawDeck(p(16, 0), p(24, 20)), { command: { type: 'switchPlan', planId: planId() } }]);
    expect(decks(original).map((d) => d.area)).toEqual([320]);
  });
});

describe('the area summary', () => {
  const planId = () => playSession([]).activePlan().id;
  const duplicate: SessionStep = { command: { type: 'duplicatePlan', planId: planId() } };
  const deck = drawDeck(p(0, 0), p(16, 20));

  it('lists deck area apart from the floor area of the level', () => {
    const query = playSession([...drawRoom(p(0, 0), p(12.5, 10.5)), ...drawDeck(p(12.5, 0), p(28.5, 20))]);

    expect(query.areaSummary().levels).toEqual([
      expect.objectContaining({ name: 'Main floor', area: 120, text: '120 sq ft', deck: expect.objectContaining({ area: 320, label: 'Deck · 320 sq ft' }) }),
    ]);
  });

  it('has no deck line for a level without a deck', () => {
    expect(playSession([...drawRoom(p(0, 0), p(12.5, 10.5))]).areaSummary().levels[0]!.deck).toBeNull();
  });

  it('adds up the decks of a level', () => {
    const query = playSession([...deck, ...drawDeck(p(40, 0), p(50, 10))]);

    expect(query.areaSummary().levels[0]!.deck?.label).toBe('Deck · 420 sq ft');
  });

  it('keeps each level\'s decks on its own line', () => {
    const query = playSession([...deck, addAbove, ...drawDeck(p(0, 0), p(10, 10))]);

    expect(query.areaSummary().levels.map((l) => l.deck?.label)).toEqual(['Deck · 320 sq ft', 'Deck · 100 sq ft']);
  });

  it('shows the difference from another plan', () => {
    const query = playSession([...deck, duplicate, ...drawDeck(p(16, 0), p(24, 20))]);

    expect(query.areaSummary(planId()).levels[0]!.deck).toMatchObject({
      label: 'Deck · 480 sq ft',
      difference: 160,
      differenceText: '+160 sq ft vs Today',
    });
  });

  it('shows a deck the other plan lacks as all new, and a deck taken away as a loss', () => {
    const added = playSession([duplicate, ...deck]);
    expect(added.areaSummary(planId()).levels[0]!.deck).toMatchObject({ difference: 320, differenceText: '+320 sq ft vs Today' });

    const base = playSession([...deck, duplicate, { command: { type: 'deleteDeck', deckId: decks(playSession(deck))[0]!.deckId } }]);
    expect(base.areaSummary(planId()).levels[0]!.deck).toMatchObject({ label: 'Deck · 0 sq ft', difference: -320, differenceText: '-320 sq ft vs Today' });
  });

  it('says when the decks are the same, and compares with nothing by default', () => {
    const query = playSession([...deck, duplicate]);

    expect(query.areaSummary(planId()).levels[0]!.deck?.differenceText).toBe('Same as Today');
    expect(query.areaSummary().levels[0]!.deck).toMatchObject({ difference: null, differenceText: null });
  });

  it('does not change a level\'s floor area or its difference', () => {
    const query = playSession([...drawRoom(p(0, 0), p(12.5, 10.5)), duplicate, ...deck]);

    expect(query.areaSummary(planId()).levels[0]).toMatchObject({ area: 120, difference: 0, differenceText: 'Same as Today' });
  });
});
