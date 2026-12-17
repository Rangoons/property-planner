import { describe, expect, it } from 'vitest';
import type { Queries } from './editor';
import type { Vec2 } from './model';
import type { WallSolid } from './walls';
import { click, drawRoom, drawWall, playSession, type SessionStep } from './testing/session';

const p = (x: number, y: number) => ({ x, y });
const same = (u: Vec2, v: Vec2) => u.x === v.x && u.y === v.y;

function wallBetween(query: Queries, a: Vec2, b: Vec2): WallSolid {
  const solid = query
    .wallSolids()
    .find((w) => (same(w.start, a) && same(w.end, b)) || (same(w.start, b) && same(w.end, a)));
  if (!solid) throw new Error(`No wall from ${a.x},${a.y} to ${b.x},${b.y}`);
  return solid;
}

/** The face of a wall that looks toward `point`, worked out from the plan with x east and y north. */
function faceToward(wall: WallSolid, point: Vec2): 'left' | 'right' {
  const d = { x: wall.end.x - wall.start.x, y: wall.end.y - wall.start.y };
  const v = { x: point.x - wall.start.x, y: point.y - wall.start.y };
  return d.x * v.y - d.y * v.x > 0 ? 'left' : 'right';
}

const otherFace = (face: 'left' | 'right') => (face === 'left' ? 'right' : 'left');

/** The paint on the face of the wall from a to b that looks toward `point`. */
function paintToward(query: Queries, a: Vec2, b: Vec2, point: Vec2): string | undefined {
  const wall = wallBetween(query, a, b);
  return wall[faceToward(wall, point)].paint;
}

function paintAway(query: Queries, a: Vec2, b: Vec2, point: Vec2): string | undefined {
  const wall = wallBetween(query, a, b);
  return wall[otherFace(faceToward(wall, point))].paint;
}

/** Clicking the face of the wall from a to b that looks toward `point`. */
function clickWall(query: Queries, a: Vec2, b: Vec2, point: Vec2, modifier = false): SessionStep {
  const wall = wallBetween(query, a, b);
  return click({ kind: 'wall', wallId: wall.wallId, face: faceToward(wall, point) }, { modifier });
}

function roomAt(query: Queries, point: Vec2): string {
  const label = query
    .roomLabels()
    .find((r) => Math.abs(r.position.x - point.x) < 3 && Math.abs(r.position.y - point.y) < 3);
  if (!label) throw new Error(`No room near ${point.x},${point.y}`);
  return label.roomId;
}

function floorOf(query: Queries, roomId: string): string | undefined {
  return query.roomFloors().find((f) => f.roomId === roomId)?.floor;
}

// A 12 × 10 room; its corners on the wall centerlines.
const A = p(0, 0);
const B = p(12, 0);
const C = p(12, 10);
const D = p(0, 10);
const inside = p(6, 5);
const room: SessionStep[] = [...drawRoom(A, C), { selectTool: 'select' }];
const sage = 'paint.sage';

describe('painting walls', () => {
  it('paints the room-facing side of every wall around the clicked room', () => {
    const before = playSession(room);

    const query = playSession([...room, { pickSwatch: sage }, clickWall(before, A, B, inside)]);

    for (const [a, b] of [[A, B], [B, C], [C, D], [D, A]] as const) {
      expect(paintToward(query, a, b, inside)).toBe(sage);
      expect(paintAway(query, a, b, inside)).toBeUndefined();
    }
  });
});

describe('painting an accent wall', () => {
  it('paints only the clicked face while the modifier key is held', () => {
    const before = playSession(room);

    const query = playSession([...room, { pickSwatch: sage }, clickWall(before, A, B, inside, true)]);

    expect(paintToward(query, A, B, inside)).toBe(sage);
    expect(paintToward(query, B, C, inside)).toBeUndefined();
    expect(paintToward(query, D, A, inside)).toBeUndefined();
  });

  it('paints only the clicked face with "just this wall" on', () => {
    const before = playSession(room);

    const query = playSession([...room, { pickSwatch: sage }, { justThisWall: true }, clickWall(before, C, D, inside)]);

    expect(paintToward(query, C, D, inside)).toBe(sage);
    expect(paintToward(query, A, B, inside)).toBeUndefined();
    expect(query.justThisWall()).toBe(true);
  });

  it('paints over the room color on one wall', () => {
    const before = playSession(room);

    const query = playSession([
      ...room,
      { pickSwatch: 'paint.warm-white' },
      clickWall(before, A, B, inside),
      { pickSwatch: 'paint.navy' },
      clickWall(before, B, C, inside, true),
    ]);

    expect(paintToward(query, A, B, inside)).toBe('paint.warm-white');
    expect(paintToward(query, B, C, inside)).toBe('paint.navy');
  });
});

describe('painting next to another room', () => {
  // A second room east of the first, sharing the wall B–C.
  const E = p(20, 0);
  const F = p(20, 10);
  const east = p(16, 5);
  const twoRooms: SessionStep[] = [...drawRoom(A, C), ...drawRoom(B, F), { selectTool: 'select' }];

  it('paints the shared wall only on the clicked room’s side', () => {
    const before = playSession(twoRooms);

    const query = playSession([...twoRooms, { pickSwatch: sage }, clickWall(before, A, B, inside)]);

    expect(paintToward(query, B, C, inside)).toBe(sage);
    expect(paintToward(query, B, C, east)).toBeUndefined();
    expect(paintToward(query, E, F, east)).toBeUndefined();
  });

  it('paints the other room from its side of the shared wall', () => {
    const before = playSession(twoRooms);

    const query = playSession([...twoRooms, { pickSwatch: sage }, clickWall(before, B, C, east)]);

    expect(paintToward(query, B, C, east)).toBe(sage);
    expect(paintToward(query, E, F, east)).toBe(sage);
    expect(paintToward(query, B, C, inside)).toBeUndefined();
    expect(paintToward(query, A, B, inside)).toBeUndefined();
  });

  it('does not paint an outside face, which siding covers', () => {
    const before = playSession(room);
    const outside = p(6, -5);

    const query = playSession([...room, { pickSwatch: sage }, clickWall(before, A, B, outside)]);

    expect(paintToward(query, A, B, outside)).toBeUndefined();
    expect(paintToward(query, A, B, inside)).toBeUndefined();
    expect(paintToward(query, B, C, inside)).toBeUndefined();
  });
});

describe('the paint and floor tools', () => {
  it('picking a paint swatch switches to the paint tool', () => {
    const query = playSession([...room, { pickSwatch: sage }]);

    expect(query.activeTool()).toBe('paint');
    expect(query.pickedSwatch()).toBe(sage);
  });

  it('picking a floor swatch switches to the floor tool', () => {
    const query = playSession([...room, { pickSwatch: 'floor.walnut' }]);

    expect(query.activeTool()).toBe('floor');
    expect(query.pickedSwatch()).toBe('floor.walnut');
  });

  it('ignores an unknown swatch', () => {
    const query = playSession([...room, { pickSwatch: 'paint.no-such-color' }]);

    expect(query.activeTool()).toBe('select');
  });

  it('does not select what it paints', () => {
    const before = playSession(room);

    const query = playSession([...room, { pickSwatch: sage }, clickWall(before, A, B, inside)]);

    expect(query.selection()).toBeNull();
  });
});

describe('setting a floor', () => {
  it('sets the clicked room’s floor', () => {
    const id = roomAt(playSession(room), inside);

    const query = playSession([...room, { pickSwatch: 'floor.walnut' }, click({ kind: 'room', roomId: id })]);

    expect(floorOf(query, id)).toBe('floor.walnut');
  });

  it('does nothing when the paint tool clicks a room', () => {
    const id = roomAt(playSession(room), inside);
    const original = floorOf(playSession(room), id);

    const query = playSession([...room, { pickSwatch: sage }, click({ kind: 'room', roomId: id })]);

    expect(floorOf(query, id)).toBe(original);
    // Nothing was recorded, so one undo takes away the room itself.
    expect(playSession([...room, { pickSwatch: sage }, click({ kind: 'room', roomId: id }), 'undo']).wallSolids()).toEqual([]);
  });
});

describe('finishes through merges and splits', () => {
  const E = p(20, 0);
  const F = p(20, 10);
  const east = p(16, 5);

  it('keep the larger room’s floor and every wall’s paint when rooms merge', () => {
    const twoRooms: SessionStep[] = [...drawRoom(A, C), ...drawRoom(B, F), { selectTool: 'select' }];
    const before = playSession(twoRooms);
    const big = roomAt(before, inside);
    const small = roomAt(before, east);
    const finished: SessionStep[] = [
      ...twoRooms,
      { pickSwatch: 'floor.walnut' },
      click({ kind: 'room', roomId: big }),
      { pickSwatch: 'floor.tile-white' },
      click({ kind: 'room', roomId: small }),
      { pickSwatch: sage },
      clickWall(before, A, B, inside),
      { pickSwatch: 'paint.navy' },
      clickWall(before, E, F, east),
    ];
    const shared = wallBetween(before, B, C).wallId;

    const query = playSession([...finished, { command: { type: 'deleteWall', wallId: shared } }]);

    expect(query.roomFloors().map((f) => [f.roomId, f.floor])).toEqual([[big, 'floor.walnut']]);
    expect(paintToward(query, A, p(12, 0), inside)).toBe(sage);
    expect(paintToward(query, D, A, inside)).toBe(sage);
    expect(paintToward(query, E, F, east)).toBe('paint.navy');
  });

  it('keep the floor in both pieces and the paint on split walls when a wall splits a room', () => {
    const before = playSession(room);
    const id = roomAt(before, inside);
    const finished: SessionStep[] = [
      ...room,
      { pickSwatch: 'floor.walnut' },
      click({ kind: 'room', roomId: id }),
      { pickSwatch: sage },
      clickWall(before, A, B, inside),
    ];

    // A wall across the room, 4 ft from its west side.
    const query = playSession([...finished, ...drawWall(p(4, 0), p(4, 10))]);

    expect(query.roomFloors().map((f) => f.floor)).toEqual(['floor.walnut', 'floor.walnut']);
    expect(roomAt(query, p(8, 5))).toBe(id);
    const west = p(2, 5);
    const eastPiece = p(8, 5);
    expect(paintToward(query, A, p(4, 0), west)).toBe(sage);
    expect(paintToward(query, p(4, 0), B, eastPiece)).toBe(sage);
    expect(paintToward(query, D, A, west)).toBe(sage);
    // The new wall is unpainted on both sides.
    expect(paintToward(query, p(4, 0), p(4, 10), west)).toBeUndefined();
    expect(paintToward(query, p(4, 0), p(4, 10), eastPiece)).toBeUndefined();
  });
});

describe('undoing finishes', () => {
  it('undoes and redoes painting a room', () => {
    const before = playSession(room);
    const painted: SessionStep[] = [...room, { pickSwatch: sage }, clickWall(before, A, B, inside)];

    const undone = playSession([...painted, 'undo']);
    expect(paintToward(undone, A, B, inside)).toBeUndefined();
    expect(paintToward(undone, C, D, inside)).toBeUndefined();
    expect(undone.wallSolids()).toHaveLength(4);

    const redone = playSession([...painted, 'undo', 'redo']);
    expect(paintToward(redone, A, B, inside)).toBe(sage);
    expect(paintToward(redone, C, D, inside)).toBe(sage);
  });

  it('undoes and redoes setting a floor', () => {
    const id = roomAt(playSession(room), inside);
    const original = floorOf(playSession(room), id);
    const floored: SessionStep[] = [...room, { pickSwatch: 'floor.walnut' }, click({ kind: 'room', roomId: id })];

    expect(floorOf(playSession([...floored, 'undo']), id)).toBe(original);
    expect(floorOf(playSession([...floored, 'undo', 'redo']), id)).toBe('floor.walnut');
  });

  it('records nothing when the paint is already there', () => {
    const before = playSession(room);
    const once: SessionStep[] = [...room, { pickSwatch: sage }, clickWall(before, A, B, inside)];

    const query = playSession([...once, clickWall(before, A, B, inside), 'undo']);

    expect(paintToward(query, A, B, inside)).toBeUndefined();
  });
});
