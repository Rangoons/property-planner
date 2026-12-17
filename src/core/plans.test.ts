import { describe, expect, it } from 'vitest';
import type { Queries } from './editor';
import { drawFence, drawRoom, drawShape, drawSurface, placeItem, playSession, type SessionStep } from './testing/session';

const p = (x: number, y: number) => ({ x, y });
const today = () => playSession([]).activePlan().id;
const duplicate = (): SessionStep => ({ command: { type: 'duplicatePlan', planId: today() } });

const planNames = (query: Queries) => query.plans().map((plan) => plan.name);
const roomAreas = (query: Queries) => query.roomLabels().map((r) => r.area);

describe('duplicating a plan', () => {
  it('adds a copy named after the original and switches to it', () => {
    const query = playSession([...drawRoom(p(0, 0), p(12.5, 10.5)), duplicate()]);

    expect(planNames(query)).toEqual(['Today', 'Today copy']);
    expect(query.activePlan().name).toBe('Today copy');
    expect(roomAreas(query)).toEqual([120]);
  });

  it('gives each further copy its own name', () => {
    const query = playSession([duplicate(), duplicate()]);

    expect(planNames(query)).toEqual(['Today', 'Today copy', 'Today copy 2']);
  });
});

describe('switching plans', () => {
  it('shows the chosen plan', () => {
    const query = playSession([
      ...drawRoom(p(0, 0), p(12.5, 10.5)),
      duplicate(),
      { command: { type: 'switchPlan', planId: today() } },
    ]);

    expect(query.activePlan().name).toBe('Today');
  });

  it('ignores a plan that does not exist', () => {
    const query = playSession([duplicate(), { command: { type: 'switchPlan', planId: 'nope' } }]);

    expect(query.activePlan().name).toBe('Today copy');
  });

  it('steps to the next plan and wraps around to the first', () => {
    const next: SessionStep = { command: { type: 'switchToNextPlan' } };
    const query = playSession([duplicate(), duplicate()]);
    expect(query.activePlan().name).toBe('Today copy 2');

    expect(playSession([duplicate(), duplicate(), next]).activePlan().name).toBe('Today');
    expect(playSession([duplicate(), duplicate(), next, next]).activePlan().name).toBe('Today copy');
  });

  it('is not a change that undo takes back', () => {
    const query = playSession([duplicate(), { command: { type: 'switchPlan', planId: today() } }, 'undo']);

    expect(planNames(query)).toEqual(['Today']);
  });
});

describe('a duplicate', () => {
  it('can be changed without changing its original', () => {
    const query = playSession([
      ...drawRoom(p(0, 0), p(12.5, 10.5)),
      duplicate(),
      ...drawRoom(p(20, 0), p(28.5, 10.5)),
    ]);
    expect(roomAreas(query)).toEqual([120, 80]);

    const original = playSession([
      ...drawRoom(p(0, 0), p(12.5, 10.5)),
      duplicate(),
      ...drawRoom(p(20, 0), p(28.5, 10.5)),
      { command: { type: 'switchPlan', planId: today() } },
    ]);
    expect(original.activePlan().name).toBe('Today');
    expect(roomAreas(original)).toEqual([120]);
  });

  it('leaves the copy alone when the original changes', () => {
    const query = playSession([
      duplicate(),
      { command: { type: 'switchPlan', planId: today() } },
      ...drawRoom(p(0, 0), p(12.5, 10.5)),
      { command: { type: 'switchToNextPlan' } },
    ]);

    expect(query.activePlan().name).toBe('Today copy');
    expect(roomAreas(query)).toEqual([]);
  });

  describe('keeps its original intact when the copy', () => {
    // Room 1 beside Room 2, sharing the wall at x = 12.5. The copy has the same ids.
    const twoRooms = [...drawRoom(p(0, 0), p(12.5, 10.5)), ...drawRoom(p(12.5, 0), p(20.5, 10.5))];
    const copied = playSession([...twoRooms, duplicate()]);
    const room1 = copied.roomLabels().find((r) => r.name === 'Room 1')!.roomId;
    const room2 = copied.roomLabels().find((r) => r.name === 'Room 2')!.roomId;
    const sharedWall = copied.wallSolids().find((w) => w.start.x === 12.5 && w.end.x === 12.5)!.wallId;
    const backToToday: SessionStep = { command: { type: 'switchPlan', planId: today() } };
    const roomNames = (query: Queries) => query.roomLabels().map((r) => r.name).sort();

    it('renames a room', () => {
      const edit: SessionStep = { command: { type: 'renameRoom', roomId: room1, name: 'Kitchen' } };

      expect(roomNames(playSession([...twoRooms, duplicate(), edit]))).toEqual(['Kitchen', 'Room 2']);
      expect(roomNames(playSession([...twoRooms, duplicate(), edit, backToToday]))).toEqual(['Room 1', 'Room 2']);
    });

    it('deletes a room', () => {
      const edit: SessionStep = { command: { type: 'deleteRoom', roomId: room2 } };

      expect(roomAreas(playSession([...twoRooms, duplicate(), edit]))).toEqual([120]);
      expect(roomAreas(playSession([...twoRooms, duplicate(), edit, backToToday]))).toEqual([120, 75]);
    });

    it('deletes a wall', () => {
      const edit: SessionStep = { command: { type: 'deleteWall', wallId: sharedWall } };

      expect(playSession([...twoRooms, duplicate(), edit]).wallSolids()).toHaveLength(6);
      expect(playSession([...twoRooms, duplicate(), edit, backToToday]).wallSolids()).toHaveLength(7);
    });
  });

  it('shares the satellite image and its alignment with every plan', () => {
    const next: SessionStep = { command: { type: 'setupNext' } };
    const setup: SessionStep[] = [
      { command: { type: 'setupImage', imageId: 'img-1', width: 1000, height: 800 } },
      next,
      { command: { type: 'placeScalePoint', point: p(550, 400) } },
      { command: { type: 'placeScalePoint', point: p(650, 400) } },
      { typed: '52' },
      next,
      next,
      next,
    ];
    const realign: SessionStep[] = [
      { command: { type: 'openSetup' } },
      next,
      next,
      { command: { type: 'setSetupRotation', rotationDeg: 90 } },
      next,
    ];

    const query = playSession([...setup, duplicate(), ...realign, { command: { type: 'switchPlan', planId: today() } }]);

    expect(query.activePlan().name).toBe('Today');
    expect(query.groundImage()).toMatchObject({ imageId: 'img-1', rotationDeg: 90 });
  });
});

describe('deleting a plan', () => {
  const deleteToday: SessionStep = { command: { type: 'deletePlan', planId: today() } };

  it('removes the plan', () => {
    const query = playSession([duplicate(), duplicate(), deleteToday]);

    expect(planNames(query)).toEqual(['Today copy', 'Today copy 2']);
    expect(query.activePlan().name).toBe('Today copy 2');
  });

  it('switches to the next plan when the active one is deleted', () => {
    const query = playSession([
      duplicate(),
      duplicate(),
      { command: { type: 'switchPlan', planId: today() } },
      deleteToday,
    ]);

    expect(query.activePlan().name).toBe('Today copy');
  });

  it('switches to the one before when the last in the list is deleted', () => {
    const copyId = playSession([duplicate()]).activePlan().id;
    const query = playSession([duplicate(), { command: { type: 'deletePlan', planId: copyId } }]);

    expect(planNames(query)).toEqual(['Today']);
    expect(query.activePlan().name).toBe('Today');
  });

  it('never deletes the last remaining plan', () => {
    const query = playSession([...drawRoom(p(0, 0), p(12.5, 10.5)), deleteToday]);

    expect(planNames(query)).toEqual(['Today']);
    expect(roomAreas(query)).toEqual([120]);
    expect(query.canDeletePlan()).toBe(false);
    expect(playSession([duplicate()]).canDeletePlan()).toBe(true);
  });
});

describe('undoing and redoing plan changes', () => {
  const rename: SessionStep = { command: { type: 'renamePlan', planId: today(), name: 'Before' } };
  const deleteToday: SessionStep = { command: { type: 'deletePlan', planId: today() } };

  it('undoes and redoes duplicating', () => {
    const undone = playSession([duplicate(), 'undo']);
    expect(planNames(undone)).toEqual(['Today']);
    expect(undone.activePlan().name).toBe('Today');

    const redone = playSession([duplicate(), 'undo', 'redo']);
    expect(planNames(redone)).toEqual(['Today', 'Today copy']);
    expect(redone.activePlan().name).toBe('Today copy');
  });

  it('undoes and redoes renaming', () => {
    expect(planNames(playSession([rename, 'undo']))).toEqual(['Today']);
    expect(planNames(playSession([rename, 'undo', 'redo']))).toEqual(['Before']);
  });

  it('undoes deleting, bringing back the plan with its rooms', () => {
    const steps = [...drawRoom(p(0, 0), p(12.5, 10.5)), duplicate(), deleteToday];

    const undone = playSession([...steps, 'undo', { command: { type: 'switchPlan', planId: today() } }]);
    expect(planNames(undone)).toEqual(['Today', 'Today copy']);
    expect(roomAreas(undone)).toEqual([120]);

    const redone = playSession([...steps, 'undo', 'redo']);
    expect(planNames(redone)).toEqual(['Today copy']);
  });
});

describe('the area summary', () => {
  // Inside the walls: 12' × 10' = 120 sq ft and 8' × 10' = 80 sq ft.
  const kitchen = drawRoom(p(0, 0), p(12.5, 10.5));
  const addition = drawRoom(p(12.5, 0), p(21, 10.5));

  it('totals the room area of each level', () => {
    const query = playSession([...kitchen, ...addition]);

    expect(query.areaSummary().levels).toEqual([
      expect.objectContaining({ name: 'Main floor', area: 200, text: '200 sq ft' }),
    ]);
  });

  it('is zero for a level with no rooms', () => {
    expect(playSession([]).areaSummary().levels).toEqual([
      expect.objectContaining({ area: 0, text: '0 sq ft', difference: null }),
    ]);
  });

  it('shows the difference from a chosen plan', () => {
    const query = playSession([...kitchen, duplicate(), ...addition]);

    const summary = query.areaSummary(today());
    expect(summary.levels).toEqual([
      expect.objectContaining({ area: 200, difference: 80, differenceText: '+80 sq ft vs Today' }),
    ]);
  });

  it('shows a smaller plan as a negative difference', () => {
    const copyId = playSession([...kitchen, duplicate()]).activePlan().id;
    const query = playSession([
      ...kitchen,
      duplicate(),
      ...addition,
      { command: { type: 'switchPlan', planId: today() } },
    ]);

    expect(query.areaSummary(copyId).levels[0]?.differenceText).toBe('-80 sq ft vs Today copy');
  });

  it('says when the areas are the same', () => {
    const query = playSession([...kitchen, duplicate()]);

    expect(query.areaSummary(today()).levels[0]?.differenceText).toBe('Same as Today');
  });

  it('has no difference when compared with itself or with no plan', () => {
    const query = playSession([...kitchen]);

    expect(query.areaSummary(today()).levels[0]?.difference).toBeNull();
    expect(query.areaSummary('nope').levels[0]?.difference).toBeNull();
    expect(query.areaSummary().levels[0]?.differenceText).toBeNull();
  });
});

describe('the area summary for the yard', () => {
  const yardLines = (query: Queries, compareWith?: string) =>
    query.areaSummary(compareWith).yard.map((line) => [line.name, line.text, line.differenceText]);
  // A closed 100 × 50 ft loop is 300 ft of fence.
  const pasture = drawFence([p(0, 0), p(100, 0), p(100, 50), p(0, 50)], { style: 'board', end: 'close' });

  it('has no yard lines for an empty yard', () => {
    expect(playSession([]).areaSummary().yard).toEqual([]);
  });

  it('totals fence length by style', () => {
    const query = playSession([...pasture]);

    expect(yardLines(query)).toEqual([['Board fence', '300 ft', null]]);
  });

  it('counts a fence’s length less its gates and gaps', () => {
    const query = playSession([
      ...pasture,
      ...placeItem('gate.double', p(50, 0)),
      ...placeItem('gate.single', p(100, 25)),
      ...drawFence([p(0, 80), p(25, 80)], { style: 'stone' }),
      ...placeItem('gap.stone', p(12, 80)),
    ]);

    // 300 ft less a 6 ft and a 3 ft gate; 25 ft less a 3 ft gap.
    expect(yardLines(query)).toEqual([
      ['Board fence', '291 ft', null],
      ['Dry-stacked stone wall', '22 ft', null],
    ]);
  });

  it('adds up every fence of a style and keeps the styles apart', () => {
    const query = playSession([
      ...pasture,
      ...drawFence([p(0, 60), p(40, 60)], { style: 'board' }),
      ...drawFence([p(0, 80), p(25, 80)], { style: 'stone' }),
    ]);

    expect(yardLines(query)).toEqual([
      ['Board fence', '340 ft', null],
      ['Dry-stacked stone wall', '25 ft', null],
    ]);
  });

  it('totals surface area by material, adding each surface and not subtracting overlaps', () => {
    const query = playSession([
      ...drawSurface(p(0, 0), p(40, 50), 'surface.gravel'),
      ...drawSurface(p(30, 0), p(40, 10), 'surface.gravel'),
      ...drawShape([p(50, 0), p(60, 0), p(60, 10)], { material: 'surface.lawn' }),
    ]);

    expect(yardLines(query)).toEqual([
      ['Gravel', '2,100 sq ft', null],
      ['Lawn', '50 sq ft', null],
    ]);
  });

  it('lists fences before surfaces, below the level rows', () => {
    const query = playSession([...drawSurface(p(0, 0), p(10, 10), 'surface.gravel'), ...pasture]);

    expect(query.areaSummary().levels).toHaveLength(1);
    expect(query.areaSummary().yard.map((line) => line.kind)).toEqual(['fence', 'surface']);
  });

  it('shows the difference from a chosen plan', () => {
    const query = playSession([
      ...pasture,
      ...drawSurface(p(0, 0), p(10, 10), 'surface.gravel'),
      duplicate(),
      ...drawFence([p(0, 60), p(40, 60)], { style: 'board' }),
      ...drawSurface(p(20, 0), p(30, 10), 'surface.gravel'),
    ]);

    expect(yardLines(query, today())).toEqual([
      ['Board fence', '340 ft', '+40 ft vs Today'],
      ['Gravel', '200 sq ft', '+100 sq ft vs Today'],
    ]);
  });

  it('shows a smaller yard as a negative difference, and an equal one as the same', () => {
    const query = playSession([...pasture, ...drawSurface(p(0, 0), p(10, 10), 'surface.gravel'), duplicate()]);
    expect(yardLines(query, today())).toEqual([
      ['Board fence', '300 ft', 'Same as Today'],
      ['Gravel', '100 sq ft', 'Same as Today'],
    ]);

    const copyId = query.activePlan().id;
    const smaller = playSession([
      ...pasture,
      ...drawSurface(p(0, 0), p(10, 10), 'surface.gravel'),
      duplicate(),
      { command: { type: 'switchPlan', planId: today() } },
      ...drawFence([p(0, 60), p(40, 60)], { style: 'board' }),
    ]);
    expect(smaller.areaSummary(copyId).yard[0]?.differenceText).toBe('+40 ft vs Today copy');
  });

  it('lists a style or material only one of the plans has, as zero in the plan without it', () => {
    const steps: SessionStep[] = [
      ...pasture,
      duplicate(),
      ...drawFence([p(0, 80), p(25, 80)], { style: 'stone' }),
      ...drawSurface(p(20, 0), p(25, 10), 'surface.lawn'),
    ];
    const copy = playSession(steps);
    expect(yardLines(copy, today())).toEqual([
      ['Board fence', '300 ft', 'Same as Today'],
      ['Dry-stacked stone wall', '25 ft', '+25 ft vs Today'],
      ['Lawn', '50 sq ft', '+50 sq ft vs Today'],
    ]);

    const copyId = copy.activePlan().id;
    const original = playSession([...steps, { command: { type: 'switchPlan', planId: today() } }]);
    expect(yardLines(original, copyId)).toEqual([
      ['Board fence', '300 ft', 'Same as Today copy'],
      ['Dry-stacked stone wall', '0 ft', '-25 ft vs Today copy'],
      ['Lawn', '0 sq ft', '-50 sq ft vs Today copy'],
    ]);
  });

  it('leaves out styles and materials neither plan uses', () => {
    const query = playSession([...pasture, duplicate()]);

    expect(query.areaSummary(today()).yard.map((line) => line.name)).toEqual(['Board fence']);
  });

  it('has no difference when compared with itself or with no plan', () => {
    const query = playSession([...pasture]);

    expect(query.areaSummary(today()).yard[0]?.difference).toBeNull();
    expect(query.areaSummary('nope').yard[0]?.differenceText).toBeNull();
  });
});
