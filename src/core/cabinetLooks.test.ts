import { describe, expect, it } from 'vitest';
import type { CabinetLook } from './cabinetLooks';
import type { Vec2 } from './model';
import { placeItem, playSession, type SessionStep } from './testing/session';

const p = (x: number, y: number): Vec2 => ({ x, y });

// Three cabinets standing apart on the ground level: two base cabinets and an upper.
const kitchen: SessionStep[] = [
  ...placeItem('cabinet.base', p(2, 6)),
  ...placeItem('cabinet.base', p(8, 6)),
  ...placeItem('cabinet.upper', p(14, 6)),
];
const ids = (steps: SessionStep[]) => playSession(steps).items().map((i) => i.itemId);
const [first, second, upper] = ids(kitchen) as [string, string, string];

const forKitchen = (itemId: string, look: Partial<CabinetLook>): SessionStep => ({
  command: { type: 'setCabinetLook', itemId, look },
});
const forThisCabinet = (itemId: string, look: Partial<CabinetLook>): SessionStep => ({
  command: { type: 'setCabinetLook', itemId, look, justThisCabinet: true },
});
const matchKitchen = (itemId: string): SessionStep => ({ command: { type: 'matchKitchen', itemId } });

describe('a whole-kitchen change', () => {
  it('starts every cabinet as white shaker with nickel bar pulls', () => {
    const query = playSession(kitchen);

    expect(query.cabinetLook(first)).toEqual({
      doorStyle: 'shaker',
      color: 'cab.white',
      hardware: 'bar-pull',
      hardwareFinish: 'nickel',
      own: [],
    });
    expect(query.kitchenLook()).toMatchObject({ hardwareFinish: 'nickel' });
  });

  it('applies to every cabinet on the level, picked from any one of them', () => {
    const query = playSession([...kitchen, forKitchen(second, { color: 'cab.sage', hardware: 'knob', hardwareFinish: 'brass' })]);

    for (const id of [first, second, upper]) {
      expect(query.cabinetLook(id)).toMatchObject({ color: 'cab.sage', hardware: 'knob', hardwareFinish: 'brass', own: [] });
    }
    expect(query.kitchenLook()).toMatchObject({ color: 'cab.sage', hardwareFinish: 'brass' });
  });

  it('gives cabinets placed later the kitchen’s look', () => {
    const steps = [...kitchen, forKitchen(first, { doorStyle: 'slab', color: 'cab.walnut' }), ...placeItem('cabinet.drawer-base', p(2, 10))];
    const query = playSession(steps);
    const added = query.items()[3]!;

    expect(query.cabinetLook(added.itemId)).toMatchObject({ doorStyle: 'slab', color: 'cab.walnut' });
    expect(added.cabinetLook).toMatchObject({ doorStyle: 'slab', color: 'cab.walnut' });
  });
});

describe('just this cabinet', () => {
  const island = [...kitchen, forThisCabinet(second, { color: 'cab.navy' })];

  it('gives one cabinet its own color and leaves the rest', () => {
    const query = playSession(island);

    expect(query.cabinetLook(second)).toMatchObject({ color: 'cab.navy', own: ['color'] });
    expect(query.cabinetLook(first)).toMatchObject({ color: 'cab.white', own: [] });
    expect(query.kitchenLook().color).toBe('cab.white');
  });

  it('keeps its own setting through a later whole-kitchen change, and takes the kitchen’s other choices', () => {
    const query = playSession([...island, forKitchen(first, { color: 'cab.sage', hardwareFinish: 'black' })]);

    expect(query.cabinetLook(second)).toMatchObject({ color: 'cab.navy', hardwareFinish: 'black' });
    expect(query.cabinetLook(first)).toMatchObject({ color: 'cab.sage', hardwareFinish: 'black' });
  });

  it('keeps its own setting when the whole-kitchen change is picked from that cabinet', () => {
    const query = playSession([...island, forKitchen(second, { color: 'cab.sage' })]);

    expect(query.cabinetLook(second)?.color).toBe('cab.navy');
    expect(query.cabinetLook(upper)?.color).toBe('cab.sage');
  });
});

describe('match kitchen', () => {
  it('removes a cabinet’s own settings so it shows the kitchen’s look again', () => {
    const steps = [
      ...kitchen,
      forThisCabinet(second, { color: 'cab.navy', hardware: 'cup-pull' }),
      forKitchen(first, { color: 'cab.sage' }),
      matchKitchen(second),
    ];
    const query = playSession(steps);

    expect(query.cabinetLook(second)).toMatchObject({ color: 'cab.sage', hardware: 'bar-pull', own: [] });
  });

  it('is not an undoable change when the cabinet already matches', () => {
    const query = playSession([...kitchen, forKitchen(first, { color: 'cab.sage' }), matchKitchen(first), 'undo']);

    expect(query.cabinetLook(first)?.color).toBe('cab.white');
  });
});

describe('undo and redo', () => {
  it('undoes and redoes a whole-kitchen change', () => {
    const changed = [...kitchen, forKitchen(first, { hardwareFinish: 'chrome' })];

    expect(playSession([...changed, 'undo']).cabinetLook(upper)?.hardwareFinish).toBe('nickel');
    expect(playSession([...changed, 'undo', 'redo']).cabinetLook(upper)?.hardwareFinish).toBe('chrome');
  });

  it('undoes and redoes a single-cabinet setting and match kitchen', () => {
    const own = [...kitchen, forThisCabinet(second, { doorStyle: 'raised-panel' })];

    expect(playSession([...own, 'undo']).cabinetLook(second)).toMatchObject({ doorStyle: 'shaker', own: [] });
    expect(playSession([...own, 'undo', 'redo']).cabinetLook(second)).toMatchObject({ doorStyle: 'raised-panel', own: ['doorStyle'] });
    expect(playSession([...own, matchKitchen(second), 'undo']).cabinetLook(second)?.doorStyle).toBe('raised-panel');
  });

  it('records no change when the kitchen already has the look', () => {
    const query = playSession([...kitchen, forKitchen(first, { color: 'cab.sage' }), forKitchen(first, { color: 'cab.sage' }), 'undo']);

    expect(query.cabinetLook(first)?.color).toBe('cab.white');
  });
});

describe('door styles', () => {
  it('puts glass fronts on the uppers only when picked for the whole kitchen', () => {
    const query = playSession([...kitchen, forKitchen(first, { doorStyle: 'slab' }), forKitchen(upper, { doorStyle: 'glass' })]);

    expect(query.cabinetLook(upper)?.doorStyle).toBe('glass');
    expect(query.cabinetLook(first)?.doorStyle).toBe('slab');
  });

  it('puts another style back on every cabinet, uppers included', () => {
    const query = playSession([...kitchen, forKitchen(upper, { doorStyle: 'glass' }), forKitchen(first, { doorStyle: 'raised-panel' })]);

    expect(query.cabinetLook(upper)?.doorStyle).toBe('raised-panel');
  });

  it('gives a single upper glass fronts, but not a base cabinet', () => {
    const query = playSession([...kitchen, forThisCabinet(upper, { doorStyle: 'glass' }), forThisCabinet(first, { doorStyle: 'glass' })]);

    expect(query.cabinetLook(upper)?.doorStyle).toBe('glass');
    expect(query.cabinetLook(first)).toMatchObject({ doorStyle: 'shaker', own: [] });
  });

  it('refuses colors that aren’t cabinet colors', () => {
    const query = playSession([...kitchen, forKitchen(first, { color: 'paint.sage' }), forThisCabinet(first, { color: 'paint.sage' })]);

    expect(query.cabinetLook(first)).toMatchObject({ color: 'cab.white', own: [] });
  });
});

describe('the kitchen is per level', () => {
  it('leaves cabinets on other levels alone', () => {
    const steps: SessionStep[] = [
      ...kitchen,
      { command: { type: 'addLevel', where: 'above' } },
      { command: { type: 'levelUp' } },
      ...placeItem('cabinet.base', p(2, 6)),
    ];
    const upstairs = playSession(steps).items()[0]!.itemId;
    const query = playSession([...steps, forKitchen(upstairs, { color: 'cab.cherry' })]);

    expect(query.cabinetLook(upstairs)?.color).toBe('cab.cherry');
    expect(query.cabinetLook(first)?.color).toBe('cab.white');
  });
});
