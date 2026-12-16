import { describe, expect, it } from 'vitest';
import type { Queries } from './editor';
import { click, drawRoom, playSession, type SessionStep } from './testing/session';

const p = (x: number, y: number) => ({ x, y });

/** The id of the wall running from a to b. */
function wallId(query: Queries, a: { x: number; y: number }, b: { x: number; y: number }): string {
  const same = (u: { x: number; y: number }, v: { x: number; y: number }) => u.x === v.x && u.y === v.y;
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

const oneRoom: SessionStep[] = [...drawRoom(p(0, 0), p(12.5, 10.5)), { selectTool: 'select' }];

describe('selecting', () => {
  it('selects a clicked wall and shows its length', () => {
    const id = wallId(playSession(oneRoom), p(0, 0), p(12.5, 0));

    const query = playSession([...oneRoom, click({ kind: 'wall', wallId: id, face: 'left' })]);

    expect(query.selection()).toEqual({ kind: 'wall', id, size: `12' 6"` });
  });

  it('selects a clicked room and shows its name and inside size', () => {
    const id = roomId(playSession(oneRoom), 'Room 1');

    const query = playSession([...oneRoom, click({ kind: 'room', roomId: id })]);

    expect(query.selection()).toEqual({
      kind: 'room',
      id,
      name: 'Room 1',
      area: '120 sq ft',
      size: { width: `12'`, length: `10'` },
    });
  });

  it('clears the selection when the ground is clicked', () => {
    const id = roomId(playSession(oneRoom), 'Room 1');

    const query = playSession([...oneRoom, click({ kind: 'room', roomId: id }), click({ kind: 'ground' })]);

    expect(query.selection()).toBeNull();
  });
});

describe('selection edge cases', () => {
  it('drops the selection when undo removes the selected room, even after redo', () => {
    const id = roomId(playSession(oneRoom), 'Room 1');
    const selected: SessionStep[] = [...oneRoom, click({ kind: 'room', roomId: id })];

    expect(playSession([...selected, 'undo']).selection()).toBeNull();
    expect(playSession([...selected, 'undo', 'redo']).selection()).toBeNull();
  });

  it('ignores clicks while a drawing tool is picked', () => {
    const id = roomId(playSession(oneRoom), 'Room 1');

    const query = playSession([...oneRoom, { selectTool: 'room' }, click({ kind: 'room', roomId: id })]);

    expect(query.selection()).toBeNull();
  });

  it('clears the selection when a drawing tool is picked', () => {
    const id = roomId(playSession(oneRoom), 'Room 1');

    const query = playSession([...oneRoom, click({ kind: 'room', roomId: id }), { selectTool: 'room' }]);

    expect(query.selection()).toBeNull();
  });
});

describe('room floors', () => {
  it('gives each room’s floor inside the walls, to click and highlight', () => {
    const query = playSession(drawRoom(p(0, 0), p(12.5, 10.5)));

    const [floor] = query.roomFloors();
    expect(floor?.roomId).toBe(roomId(query, 'Room 1'));
    const sorted = [...(floor?.outline ?? [])].sort((a, b) => a.x - b.x || a.y - b.y);
    expect(sorted).toEqual([p(0.25, 0.25), p(0.25, 10.25), p(12.25, 0.25), p(12.25, 10.25)]);
  });
});

describe('renaming a room', () => {
  const renamed = (name: string): SessionStep[] => {
    const id = roomId(playSession(oneRoom), 'Room 1');
    return [...oneRoom, click({ kind: 'room', roomId: id }), { command: { type: 'renameRoom', roomId: id, name } }];
  };

  it('changes the name in the side panel and on the label', () => {
    const query = playSession(renamed('Kitchen'));

    expect(query.selection()).toMatchObject({ kind: 'room', name: 'Kitchen' });
    expect(query.roomLabels()[0]?.text).toBe('Kitchen\n120 sq ft');
  });

  it('ignores a blank name', () => {
    expect(playSession(renamed('  ')).roomLabels()[0]?.name).toBe('Room 1');
  });

  it('can be undone and redone', () => {
    const undone = playSession([...renamed('Kitchen'), 'undo']);
    expect(undone.roomLabels()[0]?.name).toBe('Room 1');

    const redone = playSession([...renamed('Kitchen'), 'undo', 'redo']);
    expect(redone.roomLabels()[0]?.name).toBe('Kitchen');
  });
});

/** Each wall as `x1,y1 → x2,y2`, smaller end first, sorted. */
function wallLines(query: Queries): string[] {
  return query
    .wallSolids()
    .map(({ start, end }) => {
      const [a, b] = [start, end].sort((u, v) => u.x - v.x || u.y - v.y);
      return `${a!.x},${a!.y} → ${b!.x},${b!.y}`;
    })
    .sort();
}

// Room 1 (12' × 10', 120 sq ft) beside a smaller Room 2 (7' 6" × 10', 75 sq ft).
const twoRooms: SessionStep[] = [
  ...drawRoom(p(0, 0), p(12.5, 10.5)),
  ...drawRoom(p(12.5, 0), p(20.5, 10.5)),
  { selectTool: 'select' },
];
const sharedWall = (query: Queries) => wallId(query, p(12.5, 0), p(12.5, 10.5));

describe('deleting a wall', () => {
  const deleteShared = (setup: SessionStep[]): SessionStep[] => [
    ...setup,
    click({ kind: 'wall', wallId: sharedWall(playSession(setup)), face: 'right' }),
    { command: { type: 'deleteSelection' } },
  ];

  it('removes the selected wall and clears the selection', () => {
    const query = playSession(deleteShared(twoRooms));

    expect(wallLines(query)).not.toContain('12.5,0 → 12.5,10.5');
    expect(query.wallSolids()).toHaveLength(6);
    expect(query.selection()).toBeNull();
  });

  it('merges the rooms on either side, keeping the larger room', () => {
    const before = playSession(twoRooms);

    const query = playSession(deleteShared(twoRooms));

    expect(query.roomLabels().map((r) => [r.roomId, r.name, r.area])).toEqual([
      [roomId(before, 'Room 1'), 'Room 1', 200],
    ]);
  });

  it('keeps the name of the larger room when it was drawn second', () => {
    const smallFirst: SessionStep[] = [
      ...drawRoom(p(0, 0), p(8.5, 10.5)),
      ...drawRoom(p(8.5, 0), p(20.5, 10.5)),
      { selectTool: 'select' },
    ];
    const id = wallId(playSession(smallFirst), p(8.5, 0), p(8.5, 10.5));

    const query = playSession([
      ...smallFirst,
      click({ kind: 'wall', wallId: id, face: 'left' }),
      { command: { type: 'deleteSelection' } },
    ]);

    expect(query.roomLabels().map((r) => r.name)).toEqual(['Room 2']);
  });

  it('removes a wall by id with the deleteWall command', () => {
    const query = playSession([...twoRooms, { command: { type: 'deleteWall', wallId: sharedWall(playSession(twoRooms)) } }]);

    expect(query.roomLabels()).toHaveLength(1);
  });

  it('can be undone and redone', () => {
    const undone = playSession([...deleteShared(twoRooms), 'undo']);
    expect(undone.wallSolids()).toHaveLength(7);
    expect(undone.roomLabels().map((r) => r.name)).toEqual(['Room 1', 'Room 2']);

    const redone = playSession([...deleteShared(twoRooms), 'undo', 'redo']);
    expect(redone.wallSolids()).toHaveLength(6);
    expect(redone.roomLabels().map((r) => r.name)).toEqual(['Room 1']);
  });
});

describe('deleting a room', () => {
  const deleteRoom1: SessionStep[] = [
    ...twoRooms,
    click({ kind: 'room', roomId: roomId(playSession(twoRooms), 'Room 1') }),
    { command: { type: 'deleteSelection' } },
  ];

  it('removes only the walls no other room uses', () => {
    const query = playSession(deleteRoom1);

    expect(wallLines(query)).toEqual([
      '12.5,0 → 12.5,10.5',
      '12.5,0 → 20.5,0',
      '12.5,10.5 → 20.5,10.5',
      '20.5,0 → 20.5,10.5',
    ]);
    expect(query.roomLabels().map((r) => r.name)).toEqual(['Room 2']);
    expect(query.selection()).toBeNull();
  });

  it('removes all its walls when it shares none', () => {
    const id = roomId(playSession(oneRoom), 'Room 1');

    const query = playSession([...oneRoom, click({ kind: 'room', roomId: id }), { command: { type: 'deleteSelection' } }]);

    expect(query.wallSolids()).toEqual([]);
    expect(query.roomLabels()).toEqual([]);
    expect(query.groundLevel().corners).toEqual([]);
  });

  it('can be undone and redone', () => {
    const undone = playSession([...deleteRoom1, 'undo']);
    expect(undone.wallSolids()).toHaveLength(7);
    expect(undone.roomLabels().map((r) => r.name)).toEqual(['Room 1', 'Room 2']);

    const redone = playSession([...deleteRoom1, 'undo', 'redo']);
    expect(redone.wallSolids()).toHaveLength(4);
    expect(redone.roomLabels().map((r) => r.name)).toEqual(['Room 2']);
  });
});

describe('deleting with nothing selected', () => {
  it('changes nothing and adds no undo step', () => {
    const query = playSession([...oneRoom, 'undo', { command: { type: 'deleteSelection' } }]);

    expect(query.wallSolids()).toEqual([]);
    expect(query.canRedo()).toBe(true);
  });
});
