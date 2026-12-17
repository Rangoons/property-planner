import { describe, expect, it } from 'vitest';
import type { Queries } from './editor';
import type { Vec2, WallSide } from './model';
import { DEFAULT_SIDING, SIDING, swatchSetOf } from './swatches';
import type { WallSolid } from './walls';
import { click, drawRoom, playSession, type SessionStep } from './testing/session';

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
function faceToward(wall: WallSolid, point: Vec2): WallSide {
  const d = { x: wall.end.x - wall.start.x, y: wall.end.y - wall.start.y };
  const v = { x: point.x - wall.start.x, y: point.y - wall.start.y };
  return d.x * v.y - d.y * v.x > 0 ? 'left' : 'right';
}

/** The outside faces of a level, as `wallId:side`, sorted. */
function outsideFaces(query: Queries): string[] {
  return query
    .outsideWallFaces()
    .map((f) => `${f.wallId}:${f.side}`)
    .sort();
}

/** The faces of the walls from a to b that look toward each `point`, as `wallId:side`, sorted. */
function facesToward(query: Queries, ...walls: [Vec2, Vec2, Vec2][]): string[] {
  return walls
    .map(([a, b, point]) => {
      const wall = wallBetween(query, a, b);
      return `${wall.wallId}:${faceToward(wall, point)}`;
    })
    .sort();
}

/** The siding on the face of the wall from a to b that looks toward `point`. */
function sidingToward(query: Queries, a: Vec2, b: Vec2, point: Vec2): string | undefined {
  const wall = wallBetween(query, a, b);
  const side = faceToward(wall, point);
  return query.outsideWallFaces().find((f) => f.wallId === wall.wallId && f.side === side)?.siding;
}

/** Clicking the face of the wall from a to b that looks toward `point`. */
function clickWall(query: Queries, a: Vec2, b: Vec2, point: Vec2, modifier = false): SessionStep {
  const wall = wallBetween(query, a, b);
  return click({ kind: 'wall', wallId: wall.wallId, face: faceToward(wall, point) }, { modifier });
}

// A 12 × 10 room; its corners on the wall centerlines.
const A = p(0, 0);
const B = p(12, 0);
const C = p(12, 10);
const D = p(0, 10);
const room: SessionStep[] = [...drawRoom(A, C), { selectTool: 'select' }];
const south = p(6, -5);
const north = p(6, 15);
const west = p(-5, 5);
const eastOfRoom = p(17, 5);

describe('outside wall faces', () => {
  it('are the faces of a single room’s walls that look away from it', () => {
    const query = playSession(room);

    expect(outsideFaces(query)).toEqual(
      facesToward(query, [A, B, south], [B, C, eastOfRoom], [C, D, north], [D, A, west]),
    );
  });

  it('leave out both faces of a wall between two rooms', () => {
    // A second room east of the first, sharing the wall B–C.
    const E = p(20, 0);
    const F = p(20, 10);
    const query = playSession([...drawRoom(A, C), ...drawRoom(B, F), { selectTool: 'select' }]);

    expect(outsideFaces(query)).toEqual(
      facesToward(
        query,
        [A, B, south],
        [B, E, p(16, -5)],
        [E, F, p(25, 5)],
        [F, C, p(16, 15)],
        [C, D, north],
        [D, A, west],
      ),
    );
  });

  it('follow an L-shaped room around its inside corner', () => {
    // The room, and a smaller one off the south half of its east side;
    // deleting the wall between them makes one L-shaped room.
    const E = p(20, 0);
    const F = p(20, 5);
    const G = p(12, 5);
    const twoRooms = playSession([...drawRoom(A, C), ...drawRoom(B, F), { selectTool: 'select' }]);
    const between = wallBetween(twoRooms, B, G).wallId;

    const query = playSession([
      ...drawRoom(A, C),
      ...drawRoom(B, F),
      { selectTool: 'select' },
      { command: { type: 'deleteWall', wallId: between } },
    ]);

    expect(query.roomLabels()).toHaveLength(1);
    expect(outsideFaces(query)).toEqual(
      facesToward(
        query,
        [A, B, south],
        [B, E, p(16, -5)],
        [E, F, p(25, 2)],
        [F, G, p(16, 10)],
        [G, C, eastOfRoom],
        [C, D, north],
        [D, A, west],
      ),
    );
  });
});

describe('the default siding', () => {
  it('is vertical wood board and batten on every outside face', () => {
    const query = playSession(room);

    const sidings = query.outsideWallFaces().map((f) => f.siding);
    expect(sidings).toHaveLength(4);
    for (const siding of sidings) {
      expect(swatchSetOf(siding)?.id).toBe('siding');
      const group = SIDING.groups.find((g) => g.swatches.some((s) => s.id === siding));
      expect(group?.name).toMatch(/^Board and batten/);
    }
  });
});

const brick = 'siding.brick-red';
const inside = p(6, 5);

describe('siding the whole level', () => {
  it('changes every outside face of the level when an outside wall is clicked', () => {
    const before = playSession(room);

    const query = playSession([...room, { pickSwatch: brick }, clickWall(before, A, B, south)]);

    expect(query.activeTool()).toBe('siding');
    expect(query.outsideWallFaces().map((f) => f.siding)).toEqual([brick, brick, brick, brick]);
  });

  it('does nothing when an inside face is clicked', () => {
    const before = playSession(room);

    const query = playSession([...room, { pickSwatch: brick }, clickWall(before, A, B, inside), 'undo']);

    // Nothing was recorded, so one undo takes away the room itself.
    expect(query.wallSolids()).toEqual([]);
  });

  it('leaves the inside faces’ paint alone', () => {
    const before = playSession(room);

    const query = playSession([...room, { pickSwatch: brick }, clickWall(before, A, B, south)]);

    for (const wall of query.wallSolids()) {
      const insideSide = faceToward(wall, inside);
      expect(wall[insideSide]).toEqual({});
    }
  });
});

describe('siding just this wall', () => {
  it('changes only the clicked outside face with "just this wall" on', () => {
    const before = playSession(room);

    const query = playSession([...room, { pickSwatch: brick }, { justThisWall: true }, clickWall(before, C, D, north)]);

    expect(sidingToward(query, C, D, north)).toBe(brick);
    expect(sidingToward(query, A, B, south)).toBe(DEFAULT_SIDING);
    expect(sidingToward(query, B, C, eastOfRoom)).toBe(DEFAULT_SIDING);
  });

  it('changes only the clicked outside face while the modifier key is held', () => {
    const before = playSession(room);

    const query = playSession([...room, { pickSwatch: brick }, clickWall(before, B, C, eastOfRoom, true)]);

    expect(sidingToward(query, B, C, eastOfRoom)).toBe(brick);
    expect(sidingToward(query, D, A, west)).toBe(DEFAULT_SIDING);
  });

  it('is replaced when the whole level is sided again', () => {
    const before = playSession(room);
    const stucco = 'siding.stucco-sand';

    const query = playSession([
      ...room,
      { pickSwatch: brick },
      clickWall(before, B, C, eastOfRoom, true),
      { pickSwatch: stucco },
      clickWall(before, A, B, south),
    ]);

    expect(query.outsideWallFaces().map((f) => f.siding)).toEqual([stucco, stucco, stucco, stucco]);
  });
});

describe('siding a level by command', () => {
  it('sides only the level it names, and only with a siding swatch', () => {
    const levelId = playSession(room).groundLevel().id;

    const sided = playSession([...room, { command: { type: 'sideLevel', levelId, siding: brick } }]);
    const elsewhere = playSession([...room, { command: { type: 'sideLevel', levelId: 'no-such-level', siding: brick } }]);
    const painted = playSession([...room, { command: { type: 'sideLevel', levelId, siding: 'paint.sage' } }]);

    expect(sided.outsideWallFaces().map((f) => f.siding)).toEqual([brick, brick, brick, brick]);
    expect(elsewhere.outsideWallFaces().map((f) => f.siding)).toEqual(Array(4).fill(DEFAULT_SIDING));
    expect(painted.outsideWallFaces().map((f) => f.siding)).toEqual(Array(4).fill(DEFAULT_SIDING));
  });
});

describe('siding on more than one level', () => {
  it('changes only the clicked wall’s level', () => {
    const twoLevels: SessionStep[] = [
      ...room,
      { command: { type: 'addLevel', where: 'above' } },
      ...drawRoom(A, C),
      { selectTool: 'select' },
    ];
    const before = playSession(twoLevels);
    const upper = before.currentLevel().id;
    const ground = before.groundLevel().id;

    const query = playSession([...twoLevels, { pickSwatch: brick }, clickWall(before, A, B, south)]);

    expect(query.outsideWallFaces(upper).map((f) => f.siding)).toEqual([brick, brick, brick, brick]);
    expect(query.outsideWallFaces(ground).map((f) => f.siding)).toEqual(Array(4).fill(DEFAULT_SIDING));
  });
});

describe('undoing siding', () => {
  it('undoes and redoes siding the whole level', () => {
    const before = playSession(room);
    const sided: SessionStep[] = [...room, { pickSwatch: brick }, clickWall(before, A, B, south)];

    const undone = playSession([...sided, 'undo']);
    expect(undone.outsideWallFaces().map((f) => f.siding)).toEqual(Array(4).fill(DEFAULT_SIDING));
    expect(undone.wallSolids()).toHaveLength(4);

    const redone = playSession([...sided, 'undo', 'redo']);
    expect(redone.outsideWallFaces().map((f) => f.siding)).toEqual([brick, brick, brick, brick]);
  });

  it('undoes and redoes siding one wall', () => {
    const before = playSession(room);
    const sided: SessionStep[] = [...room, { pickSwatch: brick }, clickWall(before, C, D, north, true)];

    expect(sidingToward(playSession([...sided, 'undo']), C, D, north)).toBe(DEFAULT_SIDING);
    expect(sidingToward(playSession([...sided, 'undo', 'redo']), C, D, north)).toBe(brick);
  });

  it('records nothing when the outside already shows the siding', () => {
    const before = playSession(room);

    const query = playSession([...room, { pickSwatch: DEFAULT_SIDING }, clickWall(before, A, B, south), 'undo']);

    // Nothing was recorded, so one undo takes away the room itself.
    expect(query.wallSolids()).toEqual([]);
  });
});

describe('the paint tool on an outside face', () => {
  it('does nothing, as siding covers the face, and leaves no undo step', () => {
    const before = playSession(room);

    const query = playSession([
      ...room,
      { pickSwatch: 'paint.sage' },
      clickWall(before, A, B, south),
      'undo',
    ]);

    expect(query.wallSolids()).toEqual([]);
  });

  it('still paints an inside face', () => {
    const before = playSession(room);

    const query = playSession([
      ...room,
      { pickSwatch: 'paint.sage' },
      clickWall(before, A, B, p(6, 5), true),
      'undo',
    ]);

    expect(query.wallSolids()).toHaveLength(4);
  });
});
