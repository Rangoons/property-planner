import { describe, expect, it } from 'vitest';
import { catalogCategory } from './catalog';
import { COUNTERTOPS } from './swatches';
import type { Vec2 } from './model';
import { drawRoom, placeItem, playSession, type SessionStep } from './testing/session';

const p = (x: number, y: number): Vec2 => ({ x, y });
const inches = (n: number) => n / 12;

// A room with inside faces at x = 0.25 and 16.25, y = 0.25 and 12.25.
const room: SessionStep[] = drawRoom(p(0, 0), p(16.5, 12.5));

describe('the kitchen catalog', () => {
  it('offers base, upper, tall, corner base, drawer base and sink base cabinets, and sinks for them', () => {
    expect(catalogCategory('kitchen').map((e) => e.name)).toEqual([
      'Base cabinet',
      'Drawer base',
      'Sink base',
      'Corner base',
      'Upper cabinet',
      'Tall pantry',
      'Single sink',
      'Double sink',
    ]);
  });
});

describe('placing a cabinet', () => {
  it('sizes a base cabinet 24" deep and 34.5" tall', () => {
    const query = playSession(placeItem('cabinet.base', p(8, 6)));

    expect(query.items()[0]).toMatchObject({ depth: 2, height: inches(34.5), elevation: 0 });
  });

  it('turns its back to the wall it is pushed against and sits flush', () => {
    // Against the south wall, facing north into the room.
    const query = playSession([...room, ...placeItem('cabinet.base', p(8, 1.5))]);

    expect(query.items()[0]).toMatchObject({ position: p(8, 1.25), rotationDeg: 180 });
  });
});

describe('cabinet sizes', () => {
  const placed = placeItem('cabinet.base', p(8, 6));

  it('snaps a typed width to the nearest 3" step', () => {
    const query = playSession([...placed, { size: 'itemWidth', typed: '20"' }, 'enter']);

    expect(query.items()[0]?.width).toBe(inches(21));
    expect(query.selection()).toMatchObject({ kind: 'item', width: `1' 9"` });
  });

  it('keeps widths between 9" and 48"', () => {
    expect(playSession([...placed, { size: 'itemWidth', typed: '4"' }, 'enter']).items()[0]?.width).toBe(inches(9));
    expect(playSession([...placed, { size: 'itemWidth', typed: `5'` }, 'enter']).items()[0]?.width).toBe(inches(48));
  });

  it('previews a typed width until Enter, and Escape puts it back', () => {
    const typed: SessionStep[] = [...placed, { size: 'itemWidth', typed: '30' }];

    expect(playSession([...typed, { size: 'itemWidth', typed: '30"' }]).items()[0]?.width).toBe(inches(30));
    expect(playSession([...typed, { size: 'itemWidth', typed: '30"' }, 'escape']).items()[0]?.width).toBe(2);
  });

  it('gently refuses text that is not a size', () => {
    const query = playSession([...placed, { size: 'itemWidth', typed: 'wide' }]);

    expect(query.sizeEdit()?.error).not.toBeNull();
    expect(query.items()[0]?.width).toBe(2);
  });

  it('keeps the cabinet’s left end where it was, seen from the front', () => {
    // Against the south wall, facing north: seen from the front, its left end is to the east.
    const query = playSession([...room, ...placeItem('cabinet.base', p(8, 1.5)), { size: 'itemWidth', typed: '36"' }, 'enter']);

    expect(query.items()[0]).toMatchObject({ position: p(7.5, 1.25), width: 3 });
  });

  it('offers no width field for furniture', () => {
    const query = playSession([...placeItem('furniture.sofa', p(8, 6)), { size: 'itemWidth', typed: '36"' }, 'enter']);

    expect(query.items()[0]?.width).toBe(7);
    expect(query.selection()).toMatchObject({ width: null });
  });

  it('lets uppers be 30", 36" or 42" tall, and tall cabinets 84", 90" or 96"', () => {
    const upper = playSession(placeItem('cabinet.upper', p(8, 6)));
    expect(upper.selection()).toMatchObject({ height: 3, heights: [2.5, 3, 3.5] });
    const id = upper.items()[0]!.itemId;

    const query = playSession([...placeItem('cabinet.upper', p(8, 6)), { command: { type: 'setItemSize', itemId: id, height: inches(42) } }]);
    expect(query.items()[0]).toMatchObject({ height: inches(42), elevation: inches(54) });

    const tall = playSession(placeItem('cabinet.tall', p(8, 6)));
    expect(tall.selection()).toMatchObject({ height: 7.5, heights: [7, 7.5, 8] });
  });

  it('keeps base cabinets at counter height', () => {
    const query = playSession(placed);
    const id = query.items()[0]!.itemId;

    expect(query.selection()).toMatchObject({ heights: null });
    expect(playSession([...placed, { command: { type: 'setItemSize', itemId: id, height: 3 } }]).items()[0]?.height).toBe(inches(34.5));
  });
});

/** The ids of the placed items, in the order they were placed. */
const ids = (steps: SessionStep[]) => playSession(steps).items().map((i) => i.itemId);

describe('snapping cabinets together', () => {
  it('pulls a cabinet flush against the side of its neighbor', () => {
    // The first lands in the corner, x 0.25 to 2.25; the second is dropped 3" short of it.
    const query = playSession([
      ...room,
      ...placeItem('cabinet.base', p(1.5, 1.5)),
      ...placeItem('cabinet.base', p(3.5, 1.5)),
    ]);

    expect(query.items().map((i) => i.position)).toEqual([p(1.25, 1.25), p(3.25, 1.25)]);
  });

  it('pushes a cabinet dropped overlapping its neighbor out to its side', () => {
    const query = playSession([
      ...room,
      ...placeItem('cabinet.base', p(1.5, 1.5)),
      ...placeItem('cabinet.base', p(3, 1.5)),
    ]);

    expect(query.items()[1]?.position).toEqual(p(3.25, 1.25));
  });

  it('lines up the fronts of freestanding cabinets', () => {
    const query = playSession([
      ...placeItem('cabinet.base', p(8, 6)),
      ...placeItem('cabinet.drawer-base', p(10, 6.5)),
    ]);

    // An 18" drawer base beside a 24" base from x 7 to 9, its front on the same line.
    expect(query.items()[1]).toMatchObject({ position: p(9.75, 6), rotationDeg: 0 });
  });

  it('lines up the fronts however far out of line it was dropped, as long as the sides meet', () => {
    const query = playSession([...placeItem('cabinet.base', p(8, 6)), ...placeItem('cabinet.base', p(10, 7.5))]);

    expect(query.items()[1]?.position).toEqual(p(10, 6));
  });

  it('leaves furniture alone', () => {
    const query = playSession([...placeItem('cabinet.base', p(8, 6)), ...placeItem('furniture.armchair', p(10.5, 6))]);

    expect(query.items()[1]?.position).toEqual(p(10.5, 6));
  });

  it('does not pull uppers against base cabinets below them', () => {
    const query = playSession([...placeItem('cabinet.base', p(8, 6)), ...placeItem('cabinet.upper', p(10.5, 6))]);

    expect(query.items()[1]?.position).toEqual(p(10.5, 6));
  });
});

describe('finding runs', () => {
  const alongWall: SessionStep[] = [
    ...room,
    ...placeItem('cabinet.base', p(1.5, 1.5)),
    ...placeItem('cabinet.sink-base', p(4, 1.5)),
    ...placeItem('cabinet.drawer-base', p(6, 1.5)),
  ];

  it('finds a line of cabinets side by side along a wall', () => {
    const query = playSession(alongWall);

    expect(query.cabinetRuns()).toEqual([
      expect.objectContaining({ itemIds: ids(alongWall), band: 'floor', island: false }),
    ]);
  });

  it('keeps cabinets with a gap between them in separate runs', () => {
    const steps: SessionStep[] = [...room, ...placeItem('cabinet.base', p(1.5, 1.5)), ...placeItem('cabinet.base', p(8, 1.5))];
    const [a, b] = ids(steps);

    expect(playSession(steps).cabinetRuns().map((r) => r.itemIds)).toEqual([[a], [b]]);
  });

  it('keeps upper cabinets in runs of their own', () => {
    const steps: SessionStep[] = [
      ...room,
      ...placeItem('cabinet.base', p(1.5, 1.5)),
      ...placeItem('cabinet.upper', p(1.5, 1)),
      ...placeItem('cabinet.upper', p(4, 1)),
    ];
    const [base, upper1, upper2] = ids(steps);

    expect(playSession(steps).cabinetRuns()).toEqual([
      expect.objectContaining({ itemIds: [base], band: 'floor' }),
      expect.objectContaining({ itemIds: [upper1, upper2], band: 'wall' }),
    ]);
  });
});

// Cabinets along the south wall, x 0.25 to 4.25, and one on the west wall
// that butts against the front of the corner cabinet: an L.
const lShape: SessionStep[] = [
  ...room,
  ...placeItem('cabinet.base', p(1.5, 1.5)),
  ...placeItem('cabinet.base', p(3.5, 1.5)),
  ...placeItem('cabinet.base', p(1.5, 3.5)),
];

// Two base cabinets standing free, x 9 to 13 and y 5 to 7, facing south.
const island: SessionStep[] = [...room, ...placeItem('cabinet.base', p(10, 6)), ...placeItem('cabinet.base', p(12.5, 6))];

describe('finding runs around corners and on islands', () => {
  it('turns the corner when a cabinet butts against the front of another', () => {
    const query = playSession(lShape);

    expect(query.items()[2]).toMatchObject({ position: p(1.25, 3.25), rotationDeg: 90 });
    expect(query.cabinetRuns()).toEqual([expect.objectContaining({ itemIds: ids(lShape), island: false })]);
  });

  it('finds an island: a run on the floor that no wall touches', () => {
    const query = playSession(island);

    expect(query.cabinetRuns()).toEqual([expect.objectContaining({ itemIds: ids(island), band: 'floor', island: true })]);
  });
});

/** The plan area a countertop's pieces cover. */
const area = (pieces: { width: number; depth: number }[]) => pieces.reduce((sum, piece) => sum + piece.width * piece.depth, 0);

/** The pieces' bounds on the plan, for pieces turned by quarter turns. */
function bounds(pieces: { center: Vec2; rotationDeg: number; width: number; depth: number }[]) {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const piece of pieces) {
    const [hx, hy] = piece.rotationDeg % 180 === 0 ? [piece.width / 2, piece.depth / 2] : [piece.depth / 2, piece.width / 2];
    xs.push(piece.center.x - hx, piece.center.x + hx);
    ys.push(piece.center.y - hy, piece.center.y + hy);
  }
  return rounded({ x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) });
}

/** Bounds to a ten-thousandth of a foot, to compare without floating-point noise. */
const rounded = (b: Record<'x0' | 'x1' | 'y0' | 'y1', number>) =>
  Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Math.round(v * 1e4) / 1e4]));

describe('countertops', () => {
  it('covers a run along a wall, 1.5" thick on top of the cabinets, overhanging the front by 1"', () => {
    const steps: SessionStep[] = [...room, ...placeItem('cabinet.base', p(1.5, 1.5)), ...placeItem('cabinet.sink-base', p(4, 1.5))];
    const [top] = playSession(steps).countertops();

    expect(top).toMatchObject({ material: 'countertop.white-quartz', bottom: inches(34.5), thickness: inches(1.5) });
    expect(top!.bottom + top!.thickness).toBe(3);
    expect(bounds(top!.pieces)).toEqual(rounded({ x0: 0.25, x1: 5.25, y0: 0.25, y1: 2.25 + inches(1) }));
    expect(top!.pieces).toHaveLength(1);
  });

  it('turns the corner of an L without doubling up where the legs meet', () => {
    const [top] = playSession(lShape).countertops();

    expect(bounds(top!.pieces)).toEqual({ x0: 0.25, x1: 4.25, y0: 0.25, y1: 4.25 });
    // The south leg is 4' × 25" deep; the west leg is 25" deep and runs 23" north of it.
    expect(area(top!.pieces)).toBeCloseTo(4 * inches(25) + inches(25) * inches(23), 4);
  });

  it('gives an island a 12" seating overhang at the back by default', () => {
    const [top] = playSession(island).countertops();

    // Facing south: the front overhang is to the south, the seating to the north.
    expect(bounds(top!.pieces)).toEqual(rounded({ x0: 9, x1: 13, y0: 5 - inches(1), y1: 8 }));
    expect(playSession(island).cabinetRuns()[0]?.seatingOverhang).toBe(1);
  });

  it('stops at a tall cabinet and starts again past it', () => {
    const steps: SessionStep[] = [
      ...room,
      ...placeItem('cabinet.base', p(1.5, 1.5)),
      ...placeItem('cabinet.tall', p(3.5, 1.5)),
      ...placeItem('cabinet.base', p(5.5, 1.5)),
    ];
    const [left, tall, right] = ids(steps);
    const query = playSession(steps);

    expect(query.cabinetRuns()).toHaveLength(1);
    expect(query.countertops().map((t) => t.itemIds)).toEqual([[left], [right]]);
    expect(query.countertops().flatMap((t) => t.itemIds)).not.toContain(tall);
  });

  it('puts no countertop on upper cabinets', () => {
    expect(playSession([...room, ...placeItem('cabinet.upper', p(2, 1))]).countertops()).toEqual([]);
  });
});

describe('choices per run', () => {
  const twoRuns: SessionStep[] = [...lShape, ...placeItem('cabinet.base', p(10, 6))];
  const [corner, , , islandCabinet] = ids(twoRuns);
  const setCountertop = (itemId: string, countertop: string): SessionStep => ({
    command: { type: 'setRunCountertop', itemId, countertop },
  });

  it('gives the whole run of the chosen cabinet its own countertop material', () => {
    const query = playSession([...twoRuns, setCountertop(corner!, 'countertop.butcher-block')]);

    expect(query.cabinetRuns().map((r) => r.countertop)).toEqual(['countertop.butcher-block', 'countertop.white-quartz']);
    expect(query.countertops().map((t) => t.material)).toEqual(['countertop.butcher-block', 'countertop.white-quartz']);
  });

  it('offers white quartz, marble, butcher block, dark granite, concrete and soapstone', () => {
    const names = COUNTERTOPS.groups.flatMap((g) => g.swatches.map((s) => s.name));
    expect(names.sort()).toEqual(['Butcher block', 'Concrete', 'Dark granite', 'Marble', 'Soapstone', 'White quartz']);
  });

  it('ignores a swatch that is not a countertop', () => {
    const query = playSession([...twoRuns, setCountertop(corner!, 'paint.sage')]);

    expect(query.cabinetRuns()[0]?.countertop).toBe('countertop.white-quartz');
  });

  it('keeps the material of the run’s first cabinet when another cabinet joins it', () => {
    const query = playSession([...twoRuns, setCountertop(corner!, 'countertop.marble'), ...placeItem('cabinet.base', p(5.5, 1.5))]);

    expect(query.cabinetRuns()[0]).toMatchObject({ countertop: 'countertop.marble' });
    expect(query.cabinetRuns()[0]?.itemIds).toHaveLength(4);
  });

  it('changes or removes an island’s seating overhang', () => {
    const deeper = playSession([...twoRuns, { command: { type: 'setRunSeating', itemId: islandCabinet!, inches: 15 } }]);
    expect(deeper.cabinetRuns()[1]?.seatingOverhang).toBe(inches(15));
    expect(bounds(deeper.countertops()[1]!.pieces).y1).toBe(7 + inches(15));

    const none = playSession([...twoRuns, { command: { type: 'setRunSeating', itemId: islandCabinet!, inches: 0 } }]);
    expect(none.cabinetRuns()[1]?.seatingOverhang).toBe(0);
    expect(bounds(none.countertops()[1]!.pieces).y1).toBe(7);
  });

  it('gives runs against a wall no seating overhang', () => {
    const query = playSession([...twoRuns, { command: { type: 'setRunSeating', itemId: corner!, inches: 12 } }]);

    expect(query.cabinetRuns()[0]?.seatingOverhang).toBe(0);
  });
});

describe('undo and redo', () => {
  const placed: SessionStep[] = [...room, ...placeItem('cabinet.base', p(1.5, 1.5))];
  const id = ids(placed)[0]!;

  it('undoes and redoes a countertop change', () => {
    const changed: SessionStep[] = [...placed, { command: { type: 'setRunCountertop', itemId: id, countertop: 'countertop.concrete' } }];

    expect(playSession([...changed, 'undo']).countertops()[0]?.material).toBe('countertop.white-quartz');
    expect(playSession([...changed, 'undo', 'redo']).countertops()[0]?.material).toBe('countertop.concrete');
  });

  it('undoes and redoes a width change in one step', () => {
    const widened: SessionStep[] = [...placed, { size: 'itemWidth', typed: '30' }, { size: 'itemWidth', typed: '30"' }, 'enter'];

    expect(playSession([...widened, 'undo']).items()[0]?.width).toBe(2);
    expect(playSession([...widened, 'undo', 'redo']).items()[0]?.width).toBe(inches(30));
  });

  it('undoes and redoes a height change', () => {
    const upper: SessionStep[] = [...room, ...placeItem('cabinet.upper', p(2, 1))];
    const upperId = ids(upper)[0]!;
    const taller: SessionStep[] = [...upper, { command: { type: 'setItemSize', itemId: upperId, height: inches(42) } }];

    expect(playSession([...taller, 'undo']).items()[0]?.height).toBe(3);
    expect(playSession([...taller, 'undo', 'redo']).items()[0]?.height).toBe(inches(42));
  });

  it('undoes and redoes adding a cabinet to a run', () => {
    const added: SessionStep[] = [...placed, ...placeItem('cabinet.base', p(3.5, 1.5))];

    expect(playSession([...added, 'undo']).cabinetRuns()[0]?.itemIds).toHaveLength(1);
    expect(playSession([...added, 'undo', 'redo']).cabinetRuns()[0]?.itemIds).toHaveLength(2);
  });
});

describe('dragging a cabinet', () => {
  it('moves its countertop along with it before it is dropped', () => {
    const placed: SessionStep[] = [...room, ...placeItem('cabinet.base', p(8, 6))];
    const itemId = ids(placed)[0]!;

    const query = playSession([
      ...placed,
      { tool: { type: 'pointerDown', point: p(8, 6), target: { kind: 'item', itemId } } },
      { tool: { type: 'pointerMove', point: p(8, 1.5) } },
    ]);

    expect(query.items()[0]).toMatchObject({ position: p(8, 1.25), rotationDeg: 180 });
    expect(bounds(query.countertops()[0]!.pieces)).toEqual(rounded({ x0: 7, x1: 9, y0: 0.25, y1: 2.25 + inches(1) }));
    expect(query.cabinetRuns()[0]?.island).toBe(false);
  });
});
