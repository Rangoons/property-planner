import { describe, expect, it } from 'vitest';
import type { Queries } from './editor';
import type { Vec2 } from './model';
import { click, drawRoom, drawWall, playSession, type SessionStep } from './testing/session';

const p = (x: number, y: number): Vec2 => ({ x, y });

/** The id of the wall running from a to b. */
function wallId(query: Queries, a: Vec2, b: Vec2): string {
  const same = (u: Vec2, v: Vec2) => u.x === v.x && u.y === v.y;
  const solid = query
    .wallSolids()
    .find((w) => (same(w.start, a) && same(w.end, b)) || (same(w.start, b) && same(w.end, a)));
  if (!solid) throw new Error(`No wall from ${a.x},${a.y} to ${b.x},${b.y}`);
  return solid.wallId;
}

function roomId(query: Queries, name: string): string {
  const label = query.roomLabels().find((r) => r.name === name);
  if (!label) throw new Error(`No room named ${name}`);
  return label.roomId;
}

/** Each wall as `x,y → x,y`, west (then south) end first, sorted, for comparing layouts. */
function wallLines(query: Queries): string[] {
  const order = (a: Vec2, b: Vec2) => a.x - b.x || a.y - b.y;
  return query
    .wallSolids()
    .map(({ start, end }) => [start, end].sort(order).map((q) => `${q.x},${q.y}`).join(' → '))
    .sort();
}

/** Each room's name and area in whole square feet. */
function rooms(query: Queries): string[] {
  return query.roomLabels().map((r) => `${r.name}: ${Math.round(r.area * 100) / 100}`);
}

const selectRoom = (name: string) => (steps: SessionStep[]): SessionStep[] => [
  ...steps,
  { selectTool: 'select' },
  click({ kind: 'room', roomId: roomId(playSession(steps), name) }),
];

const selectWall = (a: Vec2, b: Vec2) => (steps: SessionStep[]): SessionStep[] => [
  ...steps,
  { selectTool: 'select' },
  click({ kind: 'wall', wallId: wallId(playSession(steps), a, b), face: 'left' }),
];

// Centerlines 12.5 × 10.5, so 12' × 10' inside.
const oneRoom = drawRoom(p(0, 0), p(12.5, 10.5));
// A second room east of the first, sharing the wall at x = 12.5.
const twoRooms = [...oneRoom, ...drawRoom(p(12.5, 0), p(22.5, 10.5))];

describe('the side panel for a room', () => {
  it('shows a rectangular room’s inside width and length, and its area', () => {
    const query = playSession(selectRoom('Room 1')(oneRoom));

    expect(query.selection()).toMatchObject({
      kind: 'room',
      name: 'Room 1',
      area: '120 sq ft',
      size: { width: `12'`, length: `10'` },
    });
  });

  it('shows only the area of a room that isn’t rectangular', () => {
    // Two rooms, then the wall between part of them taken out, leaves an L.
    const steps: SessionStep[] = [
      ...drawRoom(p(0, 0), p(10.5, 10.5)),
      ...drawRoom(p(10.5, 0), p(20.5, 5.5)),
    ];
    const lShape: SessionStep[] = [
      ...steps,
      { command: { type: 'deleteWall', wallId: wallId(playSession(steps), p(10.5, 0), p(10.5, 5.5)) } },
    ];

    const query = playSession(selectRoom('Room 1')(lShape));

    expect(query.selection()).toMatchObject({ kind: 'room', size: null });
    expect(query.selection()).toHaveProperty('area');
  });
});

describe('typing a room size', () => {
  it('previews a new width by moving the east wall, and keeps it on Enter', () => {
    const typed = [...selectRoom('Room 1')(oneRoom), { size: 'roomWidth', typed: `14' 6"` }] satisfies SessionStep[];

    const preview = playSession(typed);
    expect(preview.selection()).toMatchObject({ size: { width: `14' 6"`, length: `10'` } });
    expect(wallLines(preview)).toEqual(['0,0 → 0,10.5', '0,0 → 15,0', '0,10.5 → 15,10.5', '15,0 → 15,10.5']);
    expect(preview.movingWalls()).toEqual([wallId(preview, p(15, 0), p(15, 10.5))]);
    // Only a preview so far: nothing is saved or undoable yet.
    expect(preview.project()).toEqual(playSession(oneRoom).project());

    const kept = playSession([...typed, 'enter']);
    expect(wallLines(kept)).toEqual(wallLines(preview));
    expect(kept.project()).not.toEqual(playSession(oneRoom).project());
    expect(kept.movingWalls()).toEqual([]);
    expect(kept.sizeEdit()).toBeNull();
  });

  it('moves the south wall for a new length, keeping the north wall in place', () => {
    const query = playSession([...selectRoom('Room 1')(oneRoom), { size: 'roomLength', typed: '8' }, 'enter']);

    expect(query.selection()).toMatchObject({ size: { width: `12'`, length: `8'` } });
    expect(wallLines(query)).toEqual(['0,10.5 → 12.5,10.5', '0,2 → 0,10.5', '0,2 → 12.5,2', '12.5,2 → 12.5,10.5']);
  });

  it('puts things back on Escape', () => {
    const query = playSession([...selectRoom('Room 1')(oneRoom), { size: 'roomWidth', typed: '20' }, 'escape']);

    expect(wallLines(query)).toEqual(wallLines(playSession(oneRoom)));
    expect(query.sizeEdit()).toBeNull();
    expect(query.canUndo()).toBe(true); // drawing the room, nothing more
    expect(playSession([...selectRoom('Room 1')(oneRoom), { size: 'roomWidth', typed: '20' }, 'escape', 'undo']).wallSolids()).toEqual([]);
  });

  it('gently rejects text that isn’t a size, changing nothing', () => {
    const query = playSession([...selectRoom('Room 1')(oneRoom), { size: 'roomWidth', typed: '12 cows' }]);

    expect(query.sizeEdit()).toEqual({ field: 'roomWidth', text: '12 cows', error: expect.stringMatching(/12' 6"/) });
    expect(wallLines(query)).toEqual(wallLines(playSession(oneRoom)));
    expect(wallLines(playSession([...selectRoom('Room 1')(oneRoom), { size: 'roomWidth', typed: '12 cows' }, 'enter']))).toEqual(
      wallLines(playSession(oneRoom)),
    );
  });

  it('shows the last good preview while the text is being changed', () => {
    const query = playSession([
      ...selectRoom('Room 1')(oneRoom),
      { size: 'roomWidth', typed: '14' },
      { size: 'roomWidth', typed: `14'` },
      { size: 'roomWidth', typed: `14' 6"` },
    ]);

    expect(query.selection()).toMatchObject({ size: { width: `14' 6"` } });
    expect(query.sizeEdit()?.error).toBeNull();
  });

  it('resizes the room next door when the moved wall is shared', () => {
    const query = playSession([...selectRoom('Room 1')(twoRooms), { size: 'roomWidth', typed: '10' }, 'enter']);

    // The shared wall moves from x = 12.5 to 10.5: Room 2 grows by 2'.
    expect(rooms(query)).toEqual(['Room 1: 100', 'Room 2: 115']);
    expect(wallLines(query)).toContain('10.5,0 → 10.5,10.5');
  });

  it('previews the room next door changing as you type', () => {
    const query = playSession([...selectRoom('Room 1')(twoRooms), { size: 'roomWidth', typed: '10' }]);

    expect(rooms(query)).toEqual(['Room 1: 100', 'Room 2: 115']);
  });

  it('refuses a size that would push a wall through the room next door', () => {
    const query = playSession([...selectRoom('Room 1')(twoRooms), { size: 'roomWidth', typed: '30' }]);

    expect(query.sizeEdit()?.error).toMatch(/fit/);
    expect(rooms(query)).toEqual(['Room 1: 120', 'Room 2: 95']);
  });

  it('undoes and redoes a typed size in one step', () => {
    const typed: SessionStep[] = [...selectRoom('Room 1')(twoRooms), { size: 'roomWidth', typed: '10' }, 'enter'];

    expect(rooms(playSession([...typed, 'undo']))).toEqual(['Room 1: 120', 'Room 2: 95']);
    expect(rooms(playSession([...typed, 'undo', 'redo']))).toEqual(['Room 1: 100', 'Room 2: 115']);
  });
});

describe('typing a wall length', () => {
  it('moves the wall square to its east end, so the room gets wider', () => {
    const query = playSession([...selectWall(p(0, 0), p(12.5, 0))(oneRoom), { size: 'wallLength', typed: '15' }, 'enter']);

    expect(query.selection()).toMatchObject({ kind: 'wall', size: `15'` });
    expect(wallLines(query)).toEqual(['0,0 → 0,10.5', '0,0 → 15,0', '0,10.5 → 15,10.5', '15,0 → 15,10.5']);
  });

  it('moves the south end of a wall running north–south', () => {
    const query = playSession([...selectWall(p(12.5, 0), p(12.5, 10.5))(oneRoom), { size: 'wallLength', typed: `8' 6"` }]);

    expect(query.selection()).toMatchObject({ kind: 'wall', size: `8' 6"` });
    expect(wallLines(query)).toEqual(['0,10.5 → 12.5,10.5', '0,2 → 0,10.5', '0,2 → 12.5,2', '12.5,2 → 12.5,10.5']);
    expect(query.movingWalls()).toEqual([wallId(query, p(0, 2), p(12.5, 2))]);
  });

  it('stretches a wall with a free end', () => {
    const query = playSession([...selectWall(p(0, 0), p(10, 0))(drawWall(p(0, 0), p(10, 0))), { size: 'wallLength', typed: '6' }, 'enter']);

    expect(wallLines(query)).toEqual(['0,0 → 6,0']);
  });

  it('refuses a length too short for a wall', () => {
    const query = playSession([...selectWall(p(0, 0), p(10, 0))(drawWall(p(0, 0), p(10, 0))), { size: 'wallLength', typed: '1"' }]);

    expect(query.sizeEdit()?.error).toMatch(/fit/);
    expect(wallLines(query)).toEqual(['0,0 → 10,0']);
  });

  it('resizes the room next door through a shared end', () => {
    // Room 1's south wall ends where the shared wall meets the south side.
    const query = playSession([...selectWall(p(0, 0), p(12.5, 0))(twoRooms), { size: 'wallLength', typed: '14' }, 'enter']);

    expect(rooms(query)).toEqual(['Room 1: 135', 'Room 2: 80']);
  });

  it('undoes and redoes a typed wall length', () => {
    const typed: SessionStep[] = [...selectWall(p(0, 0), p(12.5, 0))(oneRoom), { size: 'wallLength', typed: '15' }, 'enter'];

    expect(wallLines(playSession([...typed, 'undo']))).toEqual(wallLines(playSession(oneRoom)));
    expect(wallLines(playSession([...typed, 'undo', 'redo']))).toEqual(wallLines(playSession(typed)));
  });

  it('ignores a room size typed while a wall is selected', () => {
    const query = playSession([...selectWall(p(0, 0), p(12.5, 0))(oneRoom), { size: 'roomWidth', typed: '15' }]);

    expect(query.sizeEdit()).toBeNull();
    expect(wallLines(query)).toEqual(wallLines(playSession(oneRoom)));
  });
});

/** Pressing on a wall, moving through `via`, and releasing at `to`, with the Select tool. */
function dragWall(query: Queries, a: Vec2, b: Vec2, from: Vec2, to: Vec2, ...via: Vec2[]): SessionStep[] {
  const target = { kind: 'wall', wallId: wallId(query, a, b), face: 'left' } as const;
  return [
    { tool: { type: 'pointerDown', point: from, target } },
    ...via.map((point): SessionStep => ({ tool: { type: 'pointerMove', point } })),
    { tool: { type: 'pointerMove', point: to } },
    { tool: { type: 'pointerUp', point: to } },
  ];
}

describe('dragging a wall', () => {
  const east = [p(12.5, 0), p(12.5, 10.5)] as const;
  const selected = selectWall(...east)(oneRoom);
  const dragEast = (to: Vec2, ...via: Vec2[]) => dragWall(playSession(selected), ...east, p(12.5, 5), to, ...via);

  it('slides the wall sideways on the grid, stretching the walls attached to it', () => {
    const query = playSession([...selected, ...dragEast(p(14.2, 7))]);

    expect(wallLines(query)).toEqual(['0,0 → 0,10.5', '0,0 → 14,0', '0,10.5 → 14,10.5', '14,0 → 14,10.5']);
    expect(query.selection()).toMatchObject({ kind: 'wall', size: `10' 6"` });
    expect(query.movingWalls()).toEqual([]);
  });

  it('previews the move while dragging', () => {
    const steps = [...selected, ...dragEast(p(14.2, 7))];
    const query = playSession(steps.slice(0, -1));

    expect(wallLines(query)).toContain('14,0 → 14,10.5');
    expect(query.movingWalls()).toEqual([wallId(query, p(14, 0), p(14, 10.5))]);
    expect(query.project()).toEqual(playSession(selected).project());
  });

  it('stops at the last place the wall fits', () => {
    const query = playSession([...selected, ...dragEast(p(-3, 5), p(3, 5))]);

    expect(wallLines(query)).toContain('3,0 → 3,10.5');
  });

  it('moves a shared wall, resizing the room next door', () => {
    const steps = selectWall(p(12.5, 0), p(12.5, 10.5))(twoRooms);
    const query = playSession([...steps, ...dragWall(playSession(steps), p(12.5, 0), p(12.5, 10.5), p(12.5, 3), p(15.5, 3))]);

    expect(rooms(query)).toEqual(['Room 1: 150', 'Room 2: 65']);
  });

  it('adds a short wall where the moved wall carried on in line', () => {
    // Room 2 is shorter, so Room 1's east side carries on past it.
    const steps = selectWall(p(10.5, 0), p(10.5, 5.5))([...drawRoom(p(0, 0), p(10.5, 10.5)), ...drawRoom(p(10.5, 0), p(20.5, 5.5))]);
    const query = playSession([...steps, ...dragWall(playSession(steps), p(10.5, 0), p(10.5, 5.5), p(10.5, 2), p(12.5, 2))]);

    expect(wallLines(query)).toEqual([
      '0,0 → 0,10.5',
      '0,0 → 12.5,0',
      '0,10.5 → 10.5,10.5',
      '10.5,5.5 → 10.5,10.5',
      '10.5,5.5 → 12.5,5.5',
      '12.5,0 → 12.5,5.5',
      '12.5,0 → 20.5,0',
      '12.5,5.5 → 20.5,5.5',
      '20.5,0 → 20.5,5.5',
    ]);
    expect(rooms(query)).toEqual(['Room 1: 110', 'Room 2: 37.5']);
  });

  it('only drags the selected wall', () => {
    const query = playSession([
      ...oneRoom,
      { selectTool: 'select' },
      ...dragWall(playSession(oneRoom), ...east, p(12.5, 5), p(16, 5)),
    ]);

    expect(wallLines(query)).toEqual(wallLines(playSession(oneRoom)));
  });

  it('undoes and redoes a drag in one step', () => {
    const dragged = [...selected, ...dragEast(p(14, 5), p(13, 5), p(13.5, 5))];

    expect(wallLines(playSession([...dragged, 'undo']))).toEqual(wallLines(playSession(oneRoom)));
    expect(wallLines(playSession([...dragged, 'undo', 'redo']))).toEqual(wallLines(playSession(dragged)));
  });

  it('drops a size being typed when another tool is picked', () => {
    const query = playSession([...selectRoom('Room 1')(oneRoom), { size: 'roomWidth', typed: '20' }, { selectTool: 'room' }]);

    expect(query.sizeEdit()).toBeNull();
    expect(wallLines(query)).toEqual(wallLines(playSession(oneRoom)));
  });

  it('makes no undo step for a press that doesn’t move the wall', () => {
    const query = playSession([...selected, ...dragEast(p(12.6, 5)), 'undo']);

    expect(query.wallSolids()).toEqual([]);
  });
});

describe('resizing in a copied plan', () => {
  it('changes only the plan being edited', () => {
    const today = playSession([]).activePlan().id;
    const copied: SessionStep[] = [...oneRoom, { command: { type: 'duplicatePlan', planId: today } }];
    const resized = playSession([...selectRoom('Room 1')(copied), { size: 'roomWidth', typed: '20' }, 'enter']);
    expect(resized.activePlan().id).not.toBe(today);
    expect(resized.selection()).toMatchObject({ size: { width: `20'` } });

    const original = playSession([
      ...selectRoom('Room 1')(copied),
      { size: 'roomWidth', typed: '20' },
      'enter',
      { command: { type: 'switchPlan', planId: today } },
    ]);
    expect(wallLines(original)).toEqual(wallLines(playSession(oneRoom)));
  });
});
