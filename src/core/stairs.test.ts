import { describe, expect, it } from 'vitest';
import { STAIRS_NEED_LEVEL_ABOVE, type Queries } from './editor';
import type { Vec2 } from './model';
import { click, drawRoom, placeItem, playSession, type SessionStep } from './testing/session';

const p = (x: number, y: number): Vec2 => ({ x, y });

const addAbove: SessionStep = { command: { type: 'addLevel', where: 'above' } };
const down: SessionStep = { command: { type: 'levelDown' } };
const up: SessionStep = { command: { type: 'levelUp' } };
/** A main floor with an upper floor over it, working on the main floor. */
const twoLevels: SessionStep[] = [addAbove, down];

const stairs = (query: Queries) => {
  const item = query.items().find((i) => i.catalogId === 'stairs.straight');
  if (!item) throw new Error('No stairs');
  return item;
};

const selectStairs = (query: Queries): SessionStep => click({ kind: 'item', itemId: stairs(query).itemId });

/** The level above's floor holes, as each one's x and y ranges. */
function holes(query: Queries) {
  const above = query.levelStack()[1]!.id;
  return query.floorHoles(above).map((hole) => {
    const xs = hole.outline.map((q) => q.x);
    const ys = hole.outline.map((q) => q.y);
    return { x: [Math.min(...xs), Math.max(...xs)], y: [Math.min(...ys), Math.max(...ys)] };
  });
}

describe('stairs', () => {
  it('rise from one floor to the next, with a run of 10" treads under 7¾" risers, 3 ft wide', () => {
    // A 9' ceiling over the 1' floor above: 120" in 16 risers of 7½" and 15 treads.
    const query = playSession([...twoLevels, ...placeItem('stairs.straight', p(10, 10))]);

    expect(stairs(query)).toMatchObject({
      name: 'Stairs',
      width: 3,
      height: 10,
      depth: 12.5,
      stairs: { risers: 16, riserHeight: 0.625, treadDepth: 10 / 12 },
    });
  });

  it('follow the ceiling height of their level', () => {
    // An 8' ceiling: 108" in 14 risers and 13 treads.
    const query = playSession([
      ...twoLevels,
      { size: 'ceilingHeight', typed: `8'` },
      'enter',
      ...placeItem('stairs.straight', p(10, 10)),
    ]);

    expect(stairs(query).height).toBe(9);
    expect(stairs(query).stairs?.risers).toBe(14);
    expect(stairs(query).depth).toBeCloseTo(13 * (10 / 12));
  });

  it('need a level above, and say how to add one', () => {
    const query = playSession([{ pickItem: 'stairs.straight' }, { tool: { type: 'pointerMove', point: p(2, 2) } }]);

    expect(query.canPlaceStairs()).toBe(false);
    expect(query.itemPreview()).toBeNull();
    expect(query.activeTool()).toBe('select');
    expect(STAIRS_NEED_LEVEL_ABOVE).toMatch(/Add level above/);
    expect(playSession(twoLevels).canPlaceStairs()).toBe(true);
    // On the top floor there is nowhere to go.
    expect(playSession([...twoLevels, up]).canPlaceStairs()).toBe(false);
  });

  describe('cut a hole in the floor above, over their footprint', () => {
    const at = (turns: number) =>
      holes(
        playSession([
          ...twoLevels,
          { pickItem: 'stairs.straight' },
          ...Array.from({ length: turns }, (): SessionStep => ({ rotate: 90 })),
          { tool: { type: 'pointerMove', point: p(10, 10) } },
          { tool: { type: 'pointerUp', point: p(10, 10) } },
        ]),
      );

    it('going up toward the north', () => {
      expect(at(0)).toEqual([{ x: [8.5, 11.5], y: [3.75, 16.25] }]);
    });
    it('going up toward the west', () => {
      expect(at(1)).toEqual([{ x: [3.75, 16.25], y: [8.5, 11.5] }]);
    });
    it('going up toward the south', () => {
      expect(at(2)).toEqual([{ x: [8.5, 11.5], y: [3.75, 16.25] }]);
    });
    it('going up toward the east', () => {
      expect(at(3)).toEqual([{ x: [3.75, 16.25], y: [8.5, 11.5] }]);
    });

    it('and none in the level they stand on', () => {
      const query = playSession([...twoLevels, ...placeItem('stairs.straight', p(10, 10))]);
      expect(query.floorHoles()).toEqual([]);
    });
  });

  it('cut the hole out of the room floor above, clipped to the room', () => {
    // The upper room spans x 0.25..20.25, y 0.25..10.25 inside; the stairs run y 3.75..16.25.
    const query = playSession([
      addAbove,
      ...drawRoom(p(0, 0), p(20.5, 10.5)),
      down,
      ...placeItem('stairs.straight', p(10, 10)),
    ]);
    const above = query.levelStack()[1]!.id;

    const [floor] = query.roomFloors(above);
    const hole = floor!.holes[0]!;
    const ys = hole.map((q) => q.y);
    const xs = hole.map((q) => q.x);
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([8.5, 11.5]);
    expect([Math.min(...ys), Math.max(...ys)]).toEqual([3.75, 10.25]);
  });

  it('change width and direction from the side panel', () => {
    const placed = [...twoLevels, ...placeItem('stairs.straight', p(10, 10))];
    const select = selectStairs(playSession(placed));
    const query = playSession([
      ...placed,
      select,
      { size: 'stairWidth', typed: `4'` },
      'enter',
      { command: { type: 'setStairDirection', itemId: stairs(playSession(placed)).itemId, direction: 'east' } },
    ]);

    expect(query.selection()).toMatchObject({
      kind: 'item',
      name: 'Stairs',
      stairs: { width: `4'`, direction: 'east', steps: 16 },
    });
    expect(stairs(query)).toMatchObject({ width: 4, rotationDeg: 270 });
    expect(holes(query)).toEqual([{ x: [3.75, 16.25], y: [8, 12] }]);
  });

  it('refuse a width that is too narrow', () => {
    const placed = [...twoLevels, ...placeItem('stairs.straight', p(10, 10))];
    const query = playSession([...placed, selectStairs(playSession(placed)), { size: 'stairWidth', typed: `1'` }]);
    expect(query.sizeEdit()?.error).toBeTruthy();
    expect(stairs(query).width).toBe(3);
  });

  it('turn only in 90° steps', () => {
    const placed = [...twoLevels, ...placeItem('stairs.straight', p(10, 10))];
    const query = playSession([...placed, selectStairs(playSession(placed)), { rotate: -45 }]);
    expect(stairs(query).rotationDeg).toBe(270);
  });

  it('are undone and redone, hole and all', () => {
    const placed = [...twoLevels, ...placeItem('stairs.straight', p(10, 10))];
    expect(holes(playSession([...placed, 'undo']))).toEqual([]);
    expect(holes(playSession([...placed, 'undo', 'redo']))).toEqual([{ x: [8.5, 11.5], y: [3.75, 16.25] }]);

    const select = selectStairs(playSession(placed));
    const widened = [...placed, select, { size: 'stairWidth', typed: `4'` } as SessionStep, 'enter' as SessionStep];
    expect(stairs(playSession([...widened, 'undo'])).width).toBe(3);
    expect(stairs(playSession([...widened, 'undo', 'redo'])).width).toBe(4);
  });
});
