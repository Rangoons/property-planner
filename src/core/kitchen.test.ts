import { describe, expect, it } from 'vitest';
import { catalogCategory } from './catalog';
import { createEditor } from './editor';
import type { Project, Vec2 } from './model';
import { BACKSPLASHES } from './swatches';
import { click, drawRoom, placeItem, playSession, sequentialIds, type SessionStep } from './testing/session';

const p = (x: number, y: number): Vec2 => ({ x, y });
const inches = (n: number) => n / 12;

// A room with inside faces at x = 0.25 and 16.25, y = 0.25 and 12.25.
const room: SessionStep[] = drawRoom(p(0, 0), p(16.5, 12.5));
const ids = (steps: SessionStep[]) => playSession(steps).items().map((i) => i.itemId);

describe('the appliance catalog', () => {
  it('offers a refrigerator, range, cooktop, wall oven, dishwasher, microwave and range hood', () => {
    expect(catalogCategory('appliance').map((e) => e.name)).toEqual([
      'Refrigerator',
      'Range',
      'Cooktop',
      'Wall oven',
      'Dishwasher',
      'Microwave',
      'Range hood',
    ]);
  });

  it('comes in stainless, black or white, stainless to start', () => {
    for (const entry of catalogCategory('appliance')) {
      const finish = entry.options.find((o) => o.id === 'finish');
      expect(finish?.choices.map((c) => c.name)).toEqual(['Stainless', 'Black', 'White']);
      expect(finish?.default).toBe('finish.stainless');
    }
  });

  it('places appliances at standard sizes', () => {
    const size = (id: string) => {
      const item = playSession(placeItem(id, p(8, 6))).items()[0]!;
      return [item.width, item.depth, item.height, item.elevation].map((n) => Math.round(n * 120) / 10);
    };
    expect(size('appliance.refrigerator')).toEqual([36, 30, 70, 0]);
    expect(size('appliance.range')).toEqual([30, 25, 36, 0]);
    expect(size('appliance.dishwasher')).toEqual([24, 24, 34.5, 0]);
    expect(size('appliance.wall-oven')).toEqual([30, 24, 84, 0]);
    expect(size('appliance.cooktop')).toEqual([30, 24, 34.5, 0]);
    expect(size('appliance.microwave')).toEqual([30, 15, 17, 66]);
    expect(size('appliance.range-hood')).toEqual([30, 20, 36, 66]);
  });
});

describe('an appliance’s finish', () => {
  const placed = placeItem('appliance.refrigerator', p(8, 6));
  const id = ids(placed)[0]!;
  const setFinish = (choice: string): SessionStep => ({ command: { type: 'setItemOption', itemId: id, option: 'finish', choice } });

  it('changes to black or white', () => {
    expect(playSession([...placed, setFinish('finish.black')]).items()[0]?.options.finish).toBe('finish.black');
  });

  it('ignores a choice the appliance doesn’t offer', () => {
    expect(playSession([...placed, setFinish('wood.oak')]).items()[0]?.options.finish).toBe('finish.stainless');
  });

  it('undoes and redoes a finish change', () => {
    const changed = [...placed, setFinish('finish.white')];
    expect(playSession([...changed, 'undo']).items()[0]?.options.finish).toBe('finish.stainless');
    expect(playSession([...changed, 'undo', 'redo']).items()[0]?.options.finish).toBe('finish.white');
  });
});

describe('appliances in runs', () => {
  /** A base cabinet, the appliance, then another base cabinet along the south wall. */
  const between = (catalogId: string): SessionStep[] => [
    ...room,
    ...placeItem('cabinet.base', p(1.5, 1.5)),
    ...placeItem(catalogId, p(3.75, 1.5)),
    ...placeItem('cabinet.base', p(6, 1.5)),
  ];

  it.each(['appliance.dishwasher', 'appliance.cooktop'])('carries the countertop over a %s', (catalogId) => {
    const steps = between(catalogId);
    const query = playSession(steps);

    expect(query.cabinetRuns().map((r) => r.itemIds)).toEqual([ids(steps)]);
    expect(query.countertops().map((t) => t.itemIds)).toEqual([ids(steps)]);
  });

  it.each(['appliance.range', 'appliance.refrigerator', 'appliance.wall-oven'])('stops the countertop at a %s', (catalogId) => {
    const steps = between(catalogId);
    const [left, , right] = ids(steps);
    const query = playSession(steps);

    expect(query.cabinetRuns().map((r) => r.itemIds)).toEqual([ids(steps)]);
    expect(query.countertops().map((t) => t.itemIds)).toEqual([[left], [right]]);
  });

  it('hangs the microwave and range hood with the upper cabinets', () => {
    const steps: SessionStep[] = [
      ...room,
      ...placeItem('cabinet.upper', p(1.5, 1)),
      ...placeItem('appliance.range-hood', p(3.75, 1)),
      ...placeItem('appliance.microwave', p(6, 1)),
    ];
    const query = playSession(steps);

    expect(query.cabinetRuns()).toEqual([expect.objectContaining({ band: 'wall', itemIds: ids(steps) })]);
    expect(query.countertops()).toEqual([]);
  });

  it('draws a cooktop on a base cabinet in the kitchen’s cabinet look', () => {
    const steps: SessionStep[] = [
      ...room,
      ...placeItem('appliance.cooktop', p(1.5, 1.5)),
    ];
    const [cooktop] = ids(steps);
    const query = playSession([
      ...steps,
      { command: { type: 'setCabinetLook', itemId: cooktop!, look: { color: 'cab.navy' } } },
    ]);

    expect(query.items()[0]?.cabinetLook).toMatchObject({ color: 'cab.navy' });
    expect(query.items()[0]?.height).toBe(inches(34.5));
  });
});

describe('sinks', () => {
  // A base cabinet in the corner and a 36" sink base beside it, x 2.25 to 5.25.
  const kitchen: SessionStep[] = [
    ...room,
    ...placeItem('cabinet.base', p(1.5, 1.5)),
    ...placeItem('cabinet.sink-base', p(3.75, 1.5)),
  ];
  const [base, sinkBase] = ids(kitchen) as [string, string];

  it('drops into a sink base', () => {
    const query = playSession([...kitchen, ...placeItem('sink.double', p(3.5, 1.2))]);

    expect(query.items()).toHaveLength(2);
    expect(query.items()[1]?.sink).toMatchObject({ catalogId: 'sink.double', basins: 2, width: inches(33), depth: inches(19) });
    expect(query.selection()).toMatchObject({ kind: 'item', id: sinkBase });
  });

  it('only goes into a sink base: not another cabinet, and not the floor', () => {
    for (const at of [p(1.5, 1.2), p(8, 6)]) {
      const query = playSession([...kitchen, ...placeItem('sink.single', at)]);
      expect(query.items().map((i) => i.sink)).toEqual([undefined, undefined]);
    }
    const direct = playSession([
      ...kitchen,
      { command: { type: 'placeItem', levelId: playSession(kitchen).currentLevel().id, catalogId: 'sink.single', position: p(8, 6), rotationDeg: 0 } },
    ]);
    expect(direct.items()).toHaveLength(2);
  });

  it('shows where it would drop only while over a sink base', () => {
    const over = playSession([...kitchen, { pickItem: 'sink.single' }, { tool: { type: 'pointerMove', point: p(3.5, 1.2) } }]);
    expect(over.itemPreview()).toMatchObject({ catalogId: 'cabinet.sink-base', itemId: sinkBase, sink: { basins: 1 } });

    const off = playSession([...kitchen, { pickItem: 'sink.single' }, { tool: { type: 'pointerMove', point: p(8, 6) } }]);
    expect(off.itemPreview()).toBeNull();
  });

  it('swaps a single basin for a double, and can be taken out', () => {
    const single = [...kitchen, ...placeItem('sink.single', p(3.5, 1.2))];
    expect(playSession([...single, ...placeItem('sink.double', p(3.5, 1.2))]).items()[1]?.sink?.basins).toBe(2);
    expect(playSession([...single, { command: { type: 'setSink', itemId: sinkBase, sink: null } }]).items()[1]?.sink).toBeUndefined();
    expect(playSession([...kitchen, { command: { type: 'setSink', itemId: base, sink: 'sink.single' } }]).items()[0]?.sink).toBeUndefined();
  });

  it('is cut into the countertop', () => {
    const [top] = playSession([...kitchen, ...placeItem('sink.single', p(3.5, 1.2))]).countertops();
    const area = top!.pieces.reduce((sum, piece) => sum + piece.width * piece.depth, 0);

    // 5' × 25" of countertop, less a 30" × 18" hole centered over the sink base.
    expect(area).toBeCloseTo(5 * inches(25) - inches(30) * inches(18), 4);
    const sinkCenter = p(3.75, 1.25);
    const covers = (piece: { center: Vec2; width: number; depth: number }) =>
      Math.abs(piece.center.x - sinkCenter.x) < piece.width / 2 && Math.abs(piece.center.y - sinkCenter.y) < piece.depth / 2;
    expect(top!.pieces.some(covers)).toBe(false);
  });

  it('gives the faucet the kitchen’s hardware finish', () => {
    const withSink = [...kitchen, ...placeItem('sink.single', p(3.5, 1.2))];
    expect(playSession(withSink).items()[1]?.sink?.faucetFinish).toBe('nickel');

    const brass = playSession([...withSink, { command: { type: 'setCabinetLook', itemId: base, look: { hardwareFinish: 'brass' } } }]);
    expect(brass.items()[1]?.sink?.faucetFinish).toBe('brass');
    expect(brass.kitchenLook().hardwareFinish).toBe('brass');
  });

  it('undoes and redoes dropping a sink in', () => {
    const withSink = [...kitchen, ...placeItem('sink.double', p(3.5, 1.2))];

    expect(playSession([...withSink, 'undo']).items()[1]?.sink).toBeUndefined();
    expect(playSession([...withSink, 'undo', 'redo']).items()[1]?.sink?.basins).toBe(2);
  });
});

/** Where a backsplash piece runs along the south or north wall, as x from and to, with its bottom and top. */
const band = (piece: { start: Vec2; end: Vec2; bottom: number; top: number }) => ({
  x0: Math.round(Math.min(piece.start.x, piece.end.x) * 1e4) / 1e4,
  x1: Math.round(Math.max(piece.start.x, piece.end.x) * 1e4) / 1e4,
  y: Math.round(piece.start.y * 1e4) / 1e4,
  bottom: Math.round(piece.bottom * 1e4) / 1e4,
  top: Math.round(piece.top * 1e4) / 1e4,
});

describe('backsplash', () => {
  // A base cabinet in the corner and a sink base, x 0.25 to 5.25 against the south wall.
  const run: SessionStep[] = [
    ...room,
    ...placeItem('cabinet.base', p(1.5, 1.5)),
    ...placeItem('cabinet.sink-base', p(3.75, 1.5)),
  ];

  it('runs 18" up the wall behind a countertop run, from the countertop', () => {
    const [piece, ...rest] = playSession(run).backsplashes();

    expect(rest).toEqual([]);
    expect(band(piece!)).toEqual({ x0: 0.25, x1: 5.25, y: 0.25, bottom: 3, top: 4.5 });
    expect(piece).toMatchObject({ material: 'backsplash.subway-white', normal: { x: 0, y: 1 } });
  });

  it('reaches up to a range hood, and continues behind the range under it', () => {
    const steps: SessionStep[] = [
      ...run,
      ...placeItem('appliance.range', p(6.5, 1.5)),
      ...placeItem('cabinet.base', p(8.5, 1.5)),
      ...placeItem('appliance.range-hood', p(6.5, 1)),
    ];
    const pieces = playSession(steps).backsplashes().map(band).sort((a, b) => a.x0 - b.x0);

    // The range is x 5.25 to 7.75; the hood over it hangs 66" up.
    expect(pieces).toEqual([
      { x0: 0.25, x1: 5.25, y: 0.25, bottom: 3, top: 4.5 },
      { x0: 5.25, x1: 7.75, y: 0.25, bottom: 3, top: 5.5 },
      { x0: 7.75, x1: 9.75, y: 0.25, bottom: 3, top: 4.5 },
    ]);
  });

  it('reaches up to the upper cabinets above it, wherever they hang', () => {
    const steps: SessionStep[] = [...run, ...placeItem('cabinet.upper', p(1.5, 1))];
    const query = playSession(steps);
    const upperId = query.items()[2]!.itemId;
    // Uppers hang at 54" by default: the same 18" band. Hung 6" higher, the band follows them.
    expect(query.backsplashes().map(band)).toEqual([{ x0: 0.25, x1: 5.25, y: 0.25, bottom: 3, top: 4.5 }]);

    const project = raise(query.project(), upperId, 5);
    const raised = createEditor({ project, newId: sequentialIds() }).query;
    expect(raised.backsplashes().map(band).sort((a, b) => a.x0 - b.x0)).toEqual([
      { x0: 0.25, x1: 2.75, y: 0.25, bottom: 3, top: 5 },
      { x0: 2.75, x1: 5.25, y: 0.25, bottom: 3, top: 4.5 },
    ]);
  });

  it('leaves out islands and tall units such as the refrigerator', () => {
    const steps: SessionStep[] = [
      ...run,
      ...placeItem('appliance.refrigerator', p(7, 1.5)),
      ...placeItem('cabinet.base', p(10, 6)),
    ];

    expect(playSession(steps).backsplashes().map(band)).toEqual([{ x0: 0.25, x1: 5.25, y: 0.25, bottom: 3, top: 4.5 }]);
  });

  it('stops at a window over the counter', () => {
    const query = playSession(run);
    const wallId = query.backsplashes()[0]!.wallId;
    const levelId = query.currentLevel().id;
    const start = query.currentLevel().corners.find((c) => c.id === query.currentLevel().walls.find((w) => w.id === wallId)!.start)!;
    // A 3' window centered at x 3.75, sill at 3'.
    const offset = Math.abs(3.75 - start.position.x);
    const steps: SessionStep[] = [
      ...run,
      { command: { type: 'placeOpening', levelId, style: 'window.single', wallId, offset } },
    ];

    // The window, x 2.25 to 5.25 and 3' to 7' up, covers the band over the sink base.
    expect(playSession(steps).backsplashes().map(band)).toEqual([{ x0: 0.25, x1: 2.25, y: 0.25, bottom: 3, top: 4.5 }]);
  });

  it('offers white subway tile, zellige and a marble slab', () => {
    const names = BACKSPLASHES.groups.flatMap((g) => g.swatches.map((s) => s.name));

    expect(names).toEqual(expect.arrayContaining(['White subway tile', 'Zellige', 'Marble slab']));
  });

  // An L: cabinets along the south wall and up the west wall.
  const lShape: SessionStep[] = [...run, ...placeItem('cabinet.base', p(1.5, 3.5))];
  const southFace = () => {
    const piece = playSession(lShape).backsplashes()[0]!;
    return { kind: 'wall' as const, wallId: piece.wallId, face: piece.side };
  };

  it('changes every backsplash on the level with the backsplash tool', () => {
    const query = playSession([...lShape, { pickSwatch: 'backsplash.zellige-white' }, click(southFace())]);

    expect(query.backsplashes()).toHaveLength(2);
    expect(query.backsplashes().map((b) => b.material)).toEqual(['backsplash.zellige-white', 'backsplash.zellige-white']);
  });

  it('changes just one wall’s backsplash with “just this wall”', () => {
    const query = playSession([...lShape, { pickSwatch: 'backsplash.marble-slab' }, { justThisWall: true }, click(southFace())]);

    expect(query.backsplashes().map((b) => b.material)).toEqual(['backsplash.marble-slab', 'backsplash.subway-white']);
  });

  it('undoes and redoes a backsplash change', () => {
    const changed: SessionStep[] = [...lShape, { pickSwatch: 'backsplash.marble-slab' }, click(southFace())];

    expect(playSession([...changed, 'undo']).backsplashes()[0]?.material).toBe('backsplash.subway-white');
    expect(playSession([...changed, 'undo', 'redo']).backsplashes()[0]?.material).toBe('backsplash.marble-slab');
  });
});

/** The project with an item hung at a different height. */
function raise(project: Project, itemId: string, elevation: number): Project {
  return {
    ...project,
    plans: project.plans.map((plan) => ({
      ...plan,
      levels: plan.levels.map((level) => ({
        ...level,
        items: level.items.map((i) => (i.id === itemId ? { ...i, elevation } : i)),
      })),
    })),
  };
}
