import { describe, expect, it } from 'vitest';
import type { Vec2 } from './model';
import { cameraFacing } from './camera';
import { drawRoom, playSession } from './testing/session';
import { shownWalls } from './walls';

const p = (x: number, y: number) => ({ x, y });

/** The walls cut away when looking along `facing`, as `x1,y1 → x2,y2` lines. */
function cutLines(query: ReturnType<typeof playSession>, facing: Vec2): string[] {
  const cut = new Set(query.cutawayWalls(facing));
  return query
    .wallSolids()
    .filter((solid) => cut.has(solid.wallId))
    .map(({ start, end }) => {
      const [a, b] = [start, end].sort((u, v) => u.x - v.x || u.y - v.y);
      return `${a!.x},${a!.y} → ${b!.x},${b!.y}`;
    })
    .sort();
}

describe('cutaway walls of a single room', () => {
  const room = playSession(drawRoom(p(0, 0), p(12, 10)));

  it('cuts the south wall when looking north', () => {
    expect(cutLines(room, p(0, 1))).toEqual(['0,0 → 12,0']);
  });

  it('cuts the north wall when looking south', () => {
    expect(cutLines(room, p(0, -1))).toEqual(['0,10 → 12,10']);
  });

  it('cuts the west wall when looking east', () => {
    expect(cutLines(room, p(1, 0))).toEqual(['0,0 → 0,10']);
  });

  it('cuts the east wall when looking west', () => {
    expect(cutLines(room, p(-1, 0))).toEqual(['12,0 → 12,10']);
  });
});

describe('cutaway walls between two rooms', () => {
  const rooms = playSession([...drawRoom(p(0, 0), p(12, 10)), ...drawRoom(p(12, 0), p(24, 10))]);

  it('cuts the shared wall when it is on the camera side of the far room', () => {
    expect(cutLines(rooms, p(1, 0))).toEqual(['0,0 → 0,10', '12,0 → 12,10']);
    expect(cutLines(rooms, p(-1, 0))).toEqual(['12,0 → 12,10', '24,0 → 24,10']);
  });

  it('keeps the shared wall up when the camera looks along it', () => {
    expect(cutLines(rooms, p(0, 1))).toEqual(['0,0 → 12,0', '12,0 → 24,0']);
  });

  it('cuts the two near sides of each room from a corner view', () => {
    // Looking north-east, the camera is to the south-west.
    expect(cutLines(rooms, p(Math.SQRT1_2, Math.SQRT1_2))).toEqual([
      '0,0 → 0,10',
      '0,0 → 12,0',
      '12,0 → 12,10',
      '12,0 → 24,0',
    ]);
  });
});

describe('a level with no rooms', () => {
  it('cuts nothing', () => {
    expect(playSession([]).cutawayWalls(p(0, 1))).toEqual([]);
  });
});

describe('wall modes', () => {
  const room = playSession(drawRoom(p(0, 0), p(12, 10)));
  const facingNorth = p(0, 1);
  const heights = (mode: 'up' | 'cutaway' | 'down') =>
    Object.fromEntries(
      shownWalls(room.wallSolids(), mode, room.cutawayWalls(facingNorth)).map((s) => {
        const [a, b] = [s.start, s.end].sort((u, v) => u.x - v.x || u.y - v.y);
        return [`${a!.x},${a!.y} → ${b!.x},${b!.y}`, s.height];
      }),
    );

  it('shows every wall at full height when up', () => {
    expect(Object.values(heights('up'))).toEqual([9, 9, 9, 9]);
  });

  it('drops only the cut-away walls to a 1 ft stub in cutaway', () => {
    expect(heights('cutaway')).toEqual({
      '0,0 → 12,0': 1,
      '12,0 → 12,10': 9,
      '0,10 → 12,10': 9,
      '0,0 → 0,10': 9,
    });
  });

  it('shows every wall as a stub when down', () => {
    expect(Object.values(heights('down'))).toEqual([1, 1, 1, 1]);
  });
});

describe('which way the camera faces', () => {
  it('faces north at no turn, and turns counterclockwise from above', () => {
    const at = (yawDeg: number) => {
      const f = cameraFacing(yawDeg);
      // `+ 0` turns -0 into 0.
      return [Math.round(f.x * 1000) / 1000 + 0, Math.round(f.y * 1000) / 1000 + 0];
    };
    expect(at(0)).toEqual([0, 1]);
    expect(at(90)).toEqual([-1, 0]);
    expect(at(180)).toEqual([0, -1]);
    expect(at(45)).toEqual([-0.707, 0.707]);
  });
});
