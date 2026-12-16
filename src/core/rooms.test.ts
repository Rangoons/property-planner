import { describe, expect, it } from 'vitest';
import { drawRoom, playSession } from './testing/session';

const p = (x: number, y: number) => ({ x, y });

describe('dragging with the Room tool', () => {
  it('shows a preview with the inside width × length while dragging', () => {
    const query = playSession([
      { selectTool: 'room' },
      { tool: { type: 'pointerDown', point: p(0, 0) } },
      { tool: { type: 'pointerMove', point: p(13, 10.5) } },
    ]);

    // 13 ft between wall centers, less half a 6" wall on each side.
    expect(query.roomToolPreview()?.label).toBe(`12' 6" × 10'`);
  });

  it('has no preview before or after the drag', () => {
    expect(playSession([{ selectTool: 'room' }]).roomToolPreview()).toBeNull();
    expect(playSession(drawRoom(p(0, 0), p(13, 10.5))).roomToolPreview()).toBeNull();
  });
});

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

describe('drawing one room', () => {
  it('makes four walls around the rectangle', () => {
    const query = playSession(drawRoom(p(0, 0), p(12.5, 10.5)));

    expect(wallLines(query)).toEqual([
      '0,0 → 0,10.5',
      '0,0 → 12.5,0',
      '0,10.5 → 12.5,10.5',
      '12.5,0 → 12.5,10.5',
    ]);
  });

  it('makes each wall 6" thick and as tall as the ceiling', () => {
    const query = playSession(drawRoom(p(0, 0), p(12.5, 10.5)));

    for (const solid of query.wallSolids()) {
      expect(solid.thickness).toBe(0.5);
      expect(solid.height).toBe(9);
    }
  });

  it('snaps the corners to a 6" grid', () => {
    const query = playSession(drawRoom(p(0.2, -0.1), p(12.3, 10.6)));

    expect(wallLines(query)).toEqual([
      '0,0 → 0,10.5',
      '0,0 → 12.5,0',
      '0,10.5 → 12.5,10.5',
      '12.5,0 → 12.5,10.5',
    ]);
  });

  it('makes no walls for a drag too small to hold a room', () => {
    expect(playSession(drawRoom(p(0, 0), p(0, 0))).wallSolids()).toEqual([]);
    expect(playSession(drawRoom(p(0, 0), p(10, 0))).wallSolids()).toEqual([]);
    expect(playSession(drawRoom(p(0, 0), p(10, 0.5))).wallSolids()).toEqual([]);
  });
});

describe('drawing a room against an existing one', () => {
  it('shares a wall of the same length instead of doubling it', () => {
    const query = playSession([...drawRoom(p(0, 0), p(12.5, 10.5)), ...drawRoom(p(12.5, 0), p(23, 10.5))]);

    expect(wallLines(query)).toEqual([
      '0,0 → 0,10.5',
      '0,0 → 12.5,0',
      '0,10.5 → 12.5,10.5',
      '12.5,0 → 12.5,10.5',
      '12.5,0 → 23,0',
      '12.5,10.5 → 23,10.5',
      '23,0 → 23,10.5',
    ]);
  });

  it('splits a longer wall where the new room’s corner meets it', () => {
    const query = playSession([...drawRoom(p(0, 0), p(12.5, 10.5)), ...drawRoom(p(12.5, 0), p(23, 8.5))]);

    expect(wallLines(query)).toEqual([
      '0,0 → 0,10.5',
      '0,0 → 12.5,0',
      '0,10.5 → 12.5,10.5',
      '12.5,0 → 12.5,8.5',
      '12.5,0 → 23,0',
      '12.5,8.5 → 12.5,10.5',
      '12.5,8.5 → 23,8.5',
      '23,0 → 23,8.5',
    ].sort());
  });

  it('splits the new room’s wall where it runs past an existing corner', () => {
    const query = playSession([...drawRoom(p(0, 0), p(12.5, 8.5)), ...drawRoom(p(12.5, 0), p(23, 10.5))]);

    expect(wallLines(query)).toContain('12.5,0 → 12.5,8.5');
    expect(wallLines(query)).toContain('12.5,8.5 → 12.5,10.5');
    expect(wallLines(query)).toHaveLength(8);
  });
});

describe('finding rooms', () => {
  it('finds a room inside a drawn rectangle, with a default name and its inside area', () => {
    const query = playSession(drawRoom(p(0, 0), p(12.5, 10.5)));

    expect(query.roomLabels().map((r) => r.text)).toEqual(['Room 1\n120 sq ft']);
  });

  it('finds two rooms on either side of a shared wall, numbered in order', () => {
    const query = playSession([...drawRoom(p(0, 0), p(12.5, 10.5)), ...drawRoom(p(12.5, 0), p(23, 8.5))]);

    expect(query.roomLabels().map((r) => [r.name, r.area])).toEqual([
      ['Room 1', 120],
      ['Room 2', 80],
    ]);
  });

  it('places the label in the middle of the room', () => {
    const query = playSession(drawRoom(p(0, 0), p(12, 10)));

    expect(query.roomLabels()[0]?.position).toEqual(p(6, 5));
  });

  it('keeps a room’s identity when a neighbor is drawn against it', () => {
    const before = playSession(drawRoom(p(0, 0), p(12.5, 10.5))).roomLabels()[0];
    const after = playSession([...drawRoom(p(0, 0), p(12.5, 10.5)), ...drawRoom(p(12.5, 0), p(23, 8.5))]);

    expect(after.roomLabels()[0]?.roomId).toBe(before?.roomId);
  });

  it('gives the name to the larger piece when a room is split', () => {
    // A smaller room drawn inside the right end of a big room splits it in two.
    const big = drawRoom(p(0, 0), p(20, 10));

    const leftLarger = playSession([...big, ...drawRoom(p(14, 0), p(20, 10))]);
    expect(leftLarger.roomLabels().map((r) => [r.name, r.position.x])).toEqual([
      ['Room 1', 7],
      ['Room 2', 17],
    ]);

    const rightLarger = playSession([...big, ...drawRoom(p(6, 0), p(20, 10))]);
    expect(rightLarger.roomLabels().map((r) => [r.name, r.position.x])).toEqual([
      ['Room 1', 13],
      ['Room 2', 3],
    ]);
  });

  it('finds the pieces when a room is drawn across another', () => {
    const query = playSession([...drawRoom(p(0, 0), p(10, 10)), ...drawRoom(p(5, 5), p(15, 15))]);

    expect(query.roomLabels()).toHaveLength(3);
    expect(query.roomLabels()[0]?.name).toBe('Room 1');
  });
});
