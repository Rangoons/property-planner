import { describe, expect, it } from 'vitest';
import type { Queries } from './editor';
import { SIZE_DOES_NOT_FIT } from './editor';
import type { Vec2 } from './model';
import { click, drag, drawRoom, drawWall, placeItem, playSession, type SessionStep } from './testing/session';
import { shownWalls } from './walls';

const p = (x: number, y: number): Vec2 => ({ x, y });

// A 12' × 10' room on wall centerlines; walls are 6" thick and 9' tall.
// Its inside faces are at x = 0.25 and 11.75, y = 0.25 and 9.75.
const room: SessionStep[] = drawRoom(p(0, 0), p(12, 10));

const centers = (query: Queries) => query.openings().map((o) => o.center);

/** Pressing on an opening and dragging it with the Select tool. */
function dragOpening(query: Queries, from: Vec2, to: Vec2): SessionStep[] {
  const opening = query.openings().find((o) => o.center.x === from.x && o.center.y === from.y);
  if (!opening) throw new Error(`No opening at ${from.x},${from.y}`);
  return [
    { tool: { type: 'pointerDown', point: from, target: { kind: 'opening', openingId: opening.openingId } } },
    { tool: { type: 'pointerMove', point: to } },
    { tool: { type: 'pointerUp', point: to } },
  ];
}

/** The id of the wall running from a to b. */
function wallId(query: Queries, a: Vec2, b: Vec2): string {
  const same = (u: Vec2, v: Vec2) => u.x === v.x && u.y === v.y;
  const solid = query.wallSolids().find((w) => (same(w.start, a) && same(w.end, b)) || (same(w.start, b) && same(w.end, a)));
  if (!solid) throw new Error(`No wall from ${a.x},${a.y} to ${b.x},${b.y}`);
  return solid.wallId;
}

describe('placing an opening', () => {
  it('snaps a door dropped near a wall into the wall', () => {
    const query = playSession([...room, ...placeItem('door.interior', p(6.2, 0.8))]);

    expect(query.openings()).toEqual([
      expect.objectContaining({
        style: 'door.interior',
        kind: 'door',
        name: 'Interior door',
        center: p(6, 0),
        width: 2.5,
        height: 6 + 8 / 12,
        sillHeight: 0,
        thickness: 0.5,
        flip: false,
      }),
    ]);
  });

  it('shows the opening in the wall it would snap to before it is dropped', () => {
    const query = playSession([...room, { pickItem: 'window.single' }, { tool: { type: 'pointerMove', point: p(11.6, 4.1) } }]);

    expect(query.openingPreview()).toMatchObject({ style: 'window.single', center: p(12, 4), sillHeight: 3 });
    expect(query.openings()).toEqual([]);
  });

  it('selects the new opening and goes back to the select tool', () => {
    const query = playSession([...room, ...placeItem('window.double', p(6, 10))]);

    expect(query.selection()).toMatchObject({
      kind: 'opening',
      name: 'Double window',
      width: `5'`,
      height: `4'`,
      sillHeight: `3'`,
      canFlip: false,
    });
    expect(query.activeTool()).toBe('select');
  });

  it('places nothing when dropped away from every wall', () => {
    const query = playSession([...room, { pickItem: 'door.exterior' }, { tool: { type: 'pointerMove', point: p(6, 5) } }]);

    expect(query.openingPreview()).toBeNull();
    expect(query.pickedOpening()).toBe('door.exterior');
    expect(query.isMovingOpening()).toBe(true);
    expect(playSession([...room, ...placeItem('door.exterior', p(6, 5))]).openings()).toEqual([]);
  });

  it("keeps the opening within the wall's ends, clear of the corners", () => {
    expect(centers(playSession([...room, ...placeItem('door.interior', p(0.6, 0.3))]))).toEqual([p(1.5, 0)]);
    expect(centers(playSession([...room, ...placeItem('door.interior', p(11.9, -0.2))]))).toEqual([p(10.5, 0)]);
  });

  it('slides a new opening clear of one already there', () => {
    const query = playSession([
      ...room,
      ...placeItem('door.interior', p(6, 0)),
      ...placeItem('door.interior', p(6.4, 0)),
    ]);

    expect(centers(query)).toEqual([p(6, 0), p(8.5, 0)]);
  });

  it('places nothing when the wall has no room left', () => {
    // The south wall leaves 6' 6" between corners: room for one 6' picture window.
    const narrow = drawRoom(p(0, 0), p(7, 10));
    const query = playSession([
      ...narrow,
      ...placeItem('window.picture', p(3.5, 0)),
      ...placeItem('window.picture', p(3.5, 0.3)),
    ]);

    expect(centers(query)).toEqual([p(3.5, 0)]);
  });
});

describe('moving an opening', () => {
  const placed = playSession([...room, ...placeItem('door.interior', p(6, 0))]);
  const withDoor = [...room, ...placeItem('door.interior', p(6, 0))];

  it('slides along the wall, on the grid', () => {
    expect(centers(playSession([...withDoor, ...dragOpening(placed, p(6, 0), p(8.9, 0.4))]))).toEqual([p(9, 0)]);
  });

  it("stops at the wall's end", () => {
    expect(centers(playSession([...withDoor, ...dragOpening(placed, p(6, 0), p(11.8, -0.3))]))).toEqual([p(10.5, 0)]);
  });

  it('can move onto another wall', () => {
    const query = playSession([...withDoor, ...dragOpening(placed, p(6, 0), p(11.5, 5))]);

    expect(query.openings()).toEqual([expect.objectContaining({ center: p(12, 5), angle: Math.PI / 2 })]);
  });

  it('cannot overlap another opening', () => {
    const steps = [...withDoor, ...placeItem('door.interior', p(3, 0))];
    const query = playSession([...steps, ...dragOpening(playSession(steps), p(6, 0), p(3.5, 0))]);

    expect(centers(query)).toEqual([p(5.5, 0), p(3, 0)]);
  });

  it('shows the opening where it would land while dragging, and selects it', () => {
    const [down, move] = dragOpening(placed, p(6, 0), p(8, 0));
    const query = playSession([...withDoor, click({ kind: 'ground' }), down!, move!]);

    expect(centers(query)).toEqual([p(8, 0)]);
    expect(query.isDraggingItem()).toBe(true);
    expect(query.selection()).toMatchObject({ kind: 'opening' });
  });

  it('is undone in one step', () => {
    const query = playSession([...withDoor, ...dragOpening(placed, p(6, 0), p(9, 0)), 'undo']);

    expect(centers(query)).toEqual([p(6, 0)]);
  });
});

describe('typing an opening’s size', () => {
  const door = [...room, ...placeItem('door.interior', p(6, 0))];
  const window = [...room, ...placeItem('window.single', p(6, 0))];

  it('sets the width, growing about its center', () => {
    const query = playSession([...door, { size: 'openingWidth', typed: '36"' }, 'enter']);

    expect(query.openings()[0]).toMatchObject({ width: 3, center: p(6, 0) });
    expect(query.selection()).toMatchObject({ width: `3'` });
  });

  it('previews a size until Enter, and Escape puts it back', () => {
    expect(playSession([...door, { size: 'openingHeight', typed: `7'` }]).openings()[0]?.height).toBe(7);
    expect(playSession([...door, { size: 'openingHeight', typed: `7'` }, 'escape']).openings()[0]?.height).toBeCloseTo(6.667, 3);
  });

  it('sets a window’s sill height', () => {
    const query = playSession([...window, { size: 'openingSill', typed: `2' 6"` }, 'enter']);

    expect(query.openings()[0]).toMatchObject({ sillHeight: 2.5, height: 4 });
  });

  it('has no sill height for a door', () => {
    expect(playSession(door).selection()).toMatchObject({ sillHeight: null });
    expect(playSession([...door, { size: 'openingSill', typed: `2'` }, 'enter']).openings()[0]?.sillHeight).toBe(0);
  });

  it('slides along the wall to make room for a wider opening near an end', () => {
    const nearEnd = [...room, ...placeItem('door.interior', p(1, 0))];

    expect(centers(playSession([...nearEnd, { size: 'openingWidth', typed: `4'` }, 'enter']))).toEqual([p(2.25, 0)]);
  });

  it('refuses a size that does not fit the wall', () => {
    const tooWide = playSession([...door, { size: 'openingWidth', typed: `20'` }]);
    const tooTall = playSession([...window, { size: 'openingHeight', typed: `7'` }]);

    expect(tooWide.sizeEdit()?.error).toBe(SIZE_DOES_NOT_FIT);
    expect(tooTall.sizeEdit()?.error).toBe(SIZE_DOES_NOT_FIT);
    expect(tooTall.openings()[0]?.height).toBe(4);
  });

  it('refuses a width that would overlap another opening', () => {
    const two = [...door, ...placeItem('door.interior', p(9, 0)), { size: 'openingWidth', typed: `6'` } as SessionStep];

    expect(playSession(two).sizeEdit()?.error).toBe(SIZE_DOES_NOT_FIT);
  });

  it('is undone and redone in one step', () => {
    const typed = [...door, { size: 'openingWidth', typed: `3'` } as SessionStep, 'enter' as const];

    expect(playSession([...typed, 'undo']).openings()[0]?.width).toBe(2.5);
    expect(playSession([...typed, 'undo', 'redo']).openings()[0]?.width).toBe(3);
  });
});

describe('door swing and type', () => {
  const door = [...room, ...placeItem('door.exterior', p(6, 0))];
  const id = (steps: SessionStep[]) => playSession(steps).openings()[0]!.openingId;

  it('flips which way a door swings, and back', () => {
    const flip: SessionStep = { command: { type: 'flipOpening', openingId: id(door) } };

    expect(playSession([...door, flip]).openings()[0]?.flip).toBe(true);
    expect(playSession([...door, flip]).selection()).toMatchObject({ canFlip: true, flip: true });
    expect(playSession([...door, flip, flip]).openings()[0]?.flip).toBe(false);
    expect(playSession([...door, flip, 'undo']).openings()[0]?.flip).toBe(false);
  });

  it('does not flip a window', () => {
    const window = [...room, ...placeItem('window.single', p(6, 0))];

    expect(playSession([...window, { command: { type: 'flipOpening', openingId: id(window) } }]).openings()[0]?.flip).toBe(false);
  });

  it('changes type, taking the new type’s size', () => {
    const query = playSession([...door, { command: { type: 'restyleOpening', openingId: id(door), style: 'window.double' } }]);

    expect(query.openings()[0]).toMatchObject({ style: 'window.double', kind: 'window', width: 5, height: 4, sillHeight: 3, center: p(6, 0) });
  });
});

describe('deleting', () => {
  const door = [...room, ...placeItem('door.interior', p(6, 0))];

  it('deletes the selected opening', () => {
    const query = playSession([...door, { command: { type: 'deleteSelection' } }]);

    expect(query.openings()).toEqual([]);
    expect(query.selection()).toBeNull();
    expect(query.wallSolids()).toHaveLength(4);
  });

  it('deletes a wall’s openings with the wall', () => {
    const query = playSession([...door, { command: { type: 'deleteWall', wallId: playSession(door).openings()[0]!.wallId } }]);

    expect(query.openings()).toEqual([]);
    expect(playSession([...door, { command: { type: 'deleteWall', wallId: playSession(door).openings()[0]!.wallId } }, 'undo']).openings()).toHaveLength(1);
  });

  it('selects an opening by clicking it', () => {
    const openingId = playSession(door).openings()[0]!.openingId;

    expect(playSession([...door, click({ kind: 'ground' }), click({ kind: 'opening', openingId })]).selection()).toMatchObject({
      kind: 'opening',
      id: openingId,
    });
  });
});

describe('undo and redo', () => {
  it('undoes and redoes placing an opening', () => {
    const placed = [...room, ...placeItem('door.french', p(6, 0))];

    expect(playSession([...placed, 'undo']).openings()).toEqual([]);
    expect(playSession([...placed, 'undo', 'redo']).openings()).toHaveLength(1);
  });
});

describe('wall solids around openings', () => {
  /** The boxes of the south wall, as `from–to along x, bottom–top`. */
  const southBoxes = (query: Queries, mode: 'up' | 'down' = 'up') => {
    const solid = shownWalls(query.wallSolids(), mode, []).find((s) => s.start.y === 0 && s.end.y === 0)!;
    const r = (n: number) => Math.round(n * 1000) / 1000;
    return solid.boxes.map((b) => `${r(b.center.x - b.length / 2)}–${r(b.center.x + b.length / 2)}, ${r(b.bottom)}–${r(b.bottom + b.height)}`);
  };

  it('is one full-height box for a wall with no openings, running past the corners', () => {
    expect(southBoxes(playSession(room))).toEqual(['-0.25–12.25, 0–9']);
  });

  it('splits a wall into boxes beside and above a door', () => {
    const query = playSession([...room, ...placeItem('door.interior', p(6, 0))]);

    expect(southBoxes(query)).toEqual(['-0.25–4.75, 0–9', '4.75–7.25, 6.667–9', '7.25–12.25, 0–9']);
  });

  it('splits a wall into boxes beside, below and above a window', () => {
    const query = playSession([...room, ...placeItem('window.single', p(6, 0))]);

    expect(southBoxes(query)).toEqual(['-0.25–4.5, 0–9', '4.5–7.5, 0–3', '4.5–7.5, 7–9', '7.5–12.25, 0–9']);
  });

  it('cuts the boxes down to a stub when walls are down', () => {
    const door = playSession([...room, ...placeItem('door.interior', p(6, 0))]);
    const window = playSession([...room, ...placeItem('window.single', p(6, 0))]);

    expect(southBoxes(door, 'down')).toEqual(['-0.25–4.75, 0–1', '7.25–12.25, 0–1']);
    expect(southBoxes(window, 'down')).toEqual(['-0.25–4.5, 0–1', '4.5–7.5, 0–1', '7.5–12.25, 0–1']);
  });
});

describe('openings on walls that move', () => {
  const selectRoom = (query: Queries): SessionStep => click({ kind: 'room', roomId: query.roomLabels()[0]!.roomId });

  it('stay where they are on a wall that stretches, and move with a wall that slides', () => {
    // The north wall runs from its east end, so stretching the room moves its start.
    const steps = [...room, ...placeItem('door.interior', p(4, 10)), ...placeItem('window.single', p(12, 5))];
    const query = playSession([...steps, selectRoom(playSession(steps)), { size: 'roomWidth', typed: `17' 6"` }, 'enter']);

    expect(centers(query)).toEqual([p(4, 10), p(18, 5)]);
  });

  it('shrink to fit a wall that gets too short for them', () => {
    const steps = [...room, ...placeItem('window.picture', p(6, 0))];
    const query = playSession([...steps, selectRoom(playSession(steps)), { size: 'roomWidth', typed: `4'` }, 'enter']);

    expect(query.openings()).toEqual([expect.objectContaining({ center: p(2.25, 0), width: 4 })]);
  });

  it('stay on the wall when its length is typed', () => {
    const steps = [...room, ...placeItem('door.interior', p(10, 0))];
    const south = wallId(playSession(steps), p(0, 0), p(12, 0));
    const query = playSession([...steps, click({ kind: 'wall', wallId: south, face: 'left' }), { size: 'wallLength', typed: `8'` }, 'enter']);

    expect(centers(query)).toEqual([p(6.5, 0)]);
  });

  it('move onto the right piece when a new wall splits theirs', () => {
    const steps = [...room, ...placeItem('door.interior', p(9, 0))];
    const query = playSession([...steps, ...drawWall(p(6, 0), p(6, 10))]);
    const [door] = query.openings();

    expect(door?.center).toEqual(p(9, 0));
    expect(door?.wallId).toBe(wallId(query, p(6, 0), p(12, 0)));
  });

  it('slide along with a wall dragged sideways', () => {
    const steps = [...room, ...placeItem('door.interior', p(12, 5))];
    const east = wallId(playSession(steps), p(12, 0), p(12, 10));
    const query = playSession([
      ...steps,
      click({ kind: 'wall', wallId: east, face: 'left' }),
      { tool: { type: 'pointerDown', point: p(12, 2), target: { kind: 'wall', wallId: east, face: 'left' } } },
      ...drag(p(12, 2), p(15, 2)).slice(1),
    ]);

    expect(centers(query)).toEqual([p(15, 5)]);
  });
});

describe('openings on other levels', () => {
  const upstairs: SessionStep[] = [{ command: { type: 'addLevel', where: 'above' } }, ...room];

  it('places, previews and drags an opening on the current level, not the ground level', () => {
    const placed = playSession([...upstairs, ...placeItem('door.interior', p(6.2, 0.8))]);
    const upper = placed.currentLevel();
    const ground = placed.groundLevel();

    expect(upper.id).not.toBe(ground.id);
    expect(upper.openings).toHaveLength(1);
    expect(ground.openings).toEqual([]);
    expect(placed.openings(ground.id)).toEqual([]);
    expect(centers(placed)).toEqual([p(6, 0)]);
    expect(placed.selection()).toMatchObject({ kind: 'opening', name: 'Interior door' });

    const moved = playSession([...upstairs, ...placeItem('door.interior', p(6.2, 0.8)), ...dragOpening(placed, p(6, 0), p(4, 0))]);
    expect(centers(moved)).toEqual([p(4, 0)]);
  });

  it('snaps nothing on a level with no walls', () => {
    const query = playSession([
      ...room,
      { command: { type: 'addLevel', where: 'above' } },
      { pickItem: 'window.single' },
      { tool: { type: 'pointerMove', point: p(11.6, 4.1) } },
    ]);

    expect(query.openingPreview()).toBeNull();
  });
});
