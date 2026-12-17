import { describe, expect, it } from 'vitest';
import { drawRoom, drawWall, playSession } from './testing/session';

const p = (x: number, y: number) => ({ x, y });

/** Each wall as `x1,y1 → x2,y2`, smaller end first, sorted, for easy comparison. */
function wallLines(query: ReturnType<typeof playSession>): string[] {
  return query
    .wallSolids()
    .map(({ start, end }) => {
      const [a, b] = [start, end].sort((u, v) => u.x - v.x || u.y - v.y);
      return `${a!.x},${a!.y} → ${b!.x},${b!.y}`;
    })
    .sort();
}

describe('dragging with the Wall tool', () => {
  it('shows a preview with the live length while dragging', () => {
    const query = playSession([
      { selectTool: 'wall' },
      { tool: { type: 'pointerDown', point: p(0, 0) } },
      { tool: { type: 'pointerMove', point: p(12.5, 0) } },
    ]);

    expect(query.wallToolPreview()).toMatchObject({ from: p(0, 0), to: p(12.5, 0), label: `12' 6"` });
  });

  it('has no preview before or after the drag', () => {
    expect(playSession([{ selectTool: 'wall' }]).wallToolPreview()).toBeNull();
    expect(playSession(drawWall(p(0, 0), p(10, 0))).wallToolPreview()).toBeNull();
  });

  it('draws one wall that encloses nothing and makes no room', () => {
    const query = playSession(drawWall(p(0, 0), p(10, 0)));

    expect(wallLines(query)).toEqual(['0,0 → 10,0']);
    expect(query.roomLabels()).toEqual([]);
  });
});

describe('snapping a wall', () => {
  it('snaps a nearly level drag to 0°', () => {
    expect(wallLines(playSession(drawWall(p(0, 0), p(10.2, 1.3))))).toEqual(['0,0 → 10,0']);
  });

  it('snaps a nearly upright drag to 90°', () => {
    expect(wallLines(playSession(drawWall(p(0, 0), p(-1.2, 8.1))))).toEqual(['0,0 → 0,8']);
  });

  it('snaps a slanted drag to 45°, with both ends on the grid', () => {
    expect(wallLines(playSession(drawWall(p(0, 0), p(7.1, -5.8))))).toEqual(['0,0 → 6.5,-6.5']);
  });

  it('snaps the preview while dragging too', () => {
    const query = playSession([
      { selectTool: 'wall' },
      { tool: { type: 'pointerDown', point: p(0.1, 0.2) } },
      { tool: { type: 'pointerMove', point: p(3.1, 2.9) } },
    ]);

    expect(query.wallToolPreview()).toMatchObject({ from: p(0, 0), to: p(3, 3), label: `4' 3"` });
  });
});

describe('snapping onto existing walls', () => {
  const base = drawWall(p(0, 0), p(10, 0));

  it('ends on a nearby corner, even off the 45° lines', () => {
    const query = playSession([...base, ...drawWall(p(3, 5), p(9.8, 0.3))]);

    expect(wallLines(query)).toEqual(['0,0 → 10,0', '3,5 → 10,0']);
  });

  it('starts on a nearby corner', () => {
    const query = playSession([...base, ...drawWall(p(10.3, 0.2), p(10, 6))]);

    expect(wallLines(query)).toEqual(['0,0 → 10,0', '10,0 → 10,6']);
  });

  it('ends on a nearby wall, splitting it where they meet', () => {
    const query = playSession([...base, ...drawWall(p(4, 5), p(4.1, 0.4))]);

    expect(wallLines(query)).toEqual(['0,0 → 4,0', '4,0 → 10,0', '4,0 → 4,5']);
  });

  it('ends on a nearby wall along its 45° line', () => {
    const query = playSession([...base, ...drawWall(p(0, 5), p(4.6, 0.3))]);

    expect(wallLines(query)).toEqual(['0,0 → 5,0', '0,5 → 5,0', '5,0 → 10,0']);
  });

  it('starts on a nearby wall', () => {
    const query = playSession([...base, ...drawWall(p(4.1, 0.3), p(4, 6))]);

    expect(wallLines(query)).toEqual(['0,0 → 4,0', '4,0 → 10,0', '4,0 → 4,6']);
  });

  it('does not snap back onto the wall it starts from', () => {
    const query = playSession([...base, ...drawWall(p(4, 0), p(4.6, 0.4))]);

    expect(wallLines(query)).toEqual(['0,0 → 4,0', '4,0 → 10,0', '4,0 → 4.5,0.5']);
  });

  it('snaps the preview onto walls too', () => {
    const query = playSession([
      ...base,
      { selectTool: 'wall' },
      { tool: { type: 'pointerDown', point: p(4, 5) } },
      { tool: { type: 'pointerMove', point: p(4.1, 0.4) } },
    ]);

    expect(query.wallToolPreview()).toMatchObject({ to: p(4, 0), label: `5'` });
  });
});

describe('walls that cross', () => {
  it('splits both walls where they cross', () => {
    const query = playSession([...drawWall(p(0, 0), p(10, 0)), ...drawWall(p(4, -3), p(4, 3))]);

    expect(wallLines(query)).toEqual(['0,0 → 4,0', '4,-3 → 4,0', '4,0 → 10,0', '4,0 → 4,3']);
  });

  it('splits walls crossing at 45°, off the grid', () => {
    const query = playSession([...drawWall(p(0, 0), p(4, 4)), ...drawWall(p(0, 3), p(3, 0))]);

    expect(wallLines(query)).toEqual(['0,0 → 1.5,1.5', '0,3 → 1.5,1.5', '1.5,1.5 → 3,0', '1.5,1.5 → 4,4']);
  });
});

describe('rooms and walls', () => {
  const room = drawRoom(p(0, 0), p(20, 10));

  it('splits a room in two when a wall is drawn across it; the larger piece keeps the room', () => {
    const before = playSession(room).roomLabels()[0]!;
    const query = playSession([...room, ...drawWall(p(14, -2), p(14, 12))]);

    // 14' and 6' between wall centers: 13.5' x 9.5' and 5.5' x 9.5' inside.
    expect(query.roomLabels().map((r) => [r.roomId === before.roomId, r.name, r.area])).toEqual([
      [true, 'Room 1', 128.25],
      [false, 'Room 2', 52.25],
    ]);
  });

  it('gives the room to the larger piece whichever side it is on', () => {
    const query = playSession([...room, ...drawWall(p(6, 0), p(6, 10))]);

    expect(query.roomLabels().map((r) => [r.name, r.position.x])).toEqual([
      ['Room 1', 13],
      ['Room 2', 3],
    ]);
  });

  it('finds an L-shaped room with its inside area', () => {
    // An L: a 20' x 10' room with its top-right 10' x 5' corner closed off by two walls.
    const query = playSession([...room, ...drawWall(p(10, 10), p(10, 5)), ...drawWall(p(10, 5), p(20, 5))]);

    // Inside the L: a 19.5' x 4.5' strip along the bottom plus a 9.5' x 5' leg (87.75 + 47.5).
    // The closed-off corner is 9.5' x 4.5' inside.
    expect(query.roomLabels().map((r) => [r.name, r.area])).toEqual([
      ['Room 1', 135.25],
      ['Room 2', 42.75],
    ]);
  });

  it('allows a wall that sticks into a room without changing it', () => {
    const query = playSession([...room, ...drawWall(p(10, 0), p(10, 6))]);

    expect(query.roomLabels().map((r) => [r.name, r.area])).toEqual([['Room 1', 185.25]]);
  });

  it('undoes and redoes a wall that splits a room', () => {
    const split = [...room, ...drawWall(p(14, -2), p(14, 12))];

    const undone = playSession([...split, 'undo']);
    expect(undone.wallSolids()).toHaveLength(4);
    expect(undone.roomLabels().map((r) => [r.name, r.area])).toEqual([['Room 1', 185.25]]);

    const redone = playSession([...split, 'undo', 'redo']);
    expect(redone.wallSolids()).toHaveLength(9);
    expect(redone.roomLabels().map((r) => r.name)).toEqual(['Room 1', 'Room 2']);
  });
});

describe('a wall overlapping an existing wall at both ends', () => {
  it('splits the existing wall once per meeting point, keeping every wall', () => {
    const query = playSession([
      ...drawWall(p(0, 0), p(10, 0)),
      ...drawWall(p(2, 0), p(4, 0)),
    ]);

    expect(wallLines(query)).toEqual(['0,0 → 2,0', '2,0 → 4,0', '4,0 → 10,0']);
    const ids = query.wallSolids().map((w) => w.wallId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('shares the wall when a closet is drawn against it with the Room tool', () => {
    const query = playSession([
      ...drawRoom(p(0, 0), p(10, 10)),
      ...drawRoom(p(2, 0), p(4, -3)),
    ]);

    expect(wallLines(query)).toEqual([
      '0,0 → 0,10', '0,0 → 2,0', '0,10 → 10,10', '10,0 → 10,10',
      '2,-3 → 2,0', '2,-3 → 4,-3', '2,0 → 4,0', '4,-3 → 4,0', '4,0 → 10,0',
    ]);
    const ids = query.wallSolids().map((w) => w.wallId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(query.roomLabels()).toHaveLength(2);
  });
});
