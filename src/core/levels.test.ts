import { describe, expect, it } from 'vitest';
import { NOT_A_SIZE, SIZE_DOES_NOT_FIT, type Queries } from './editor';
import { drawRoom, drawWall, placeItem, playSession, type SessionStep } from './testing/session';

const p = (x: number, y: number) => ({ x, y });

const addAbove: SessionStep = { command: { type: 'addLevel', where: 'above' } };
const addBelow: SessionStep = { command: { type: 'addLevel', where: 'below' } };

/** Each level, bottom to top, as `name @ elevation`. */
const stack = (query: Queries) => query.levelStack().map((l) => `${l.name} @ ${l.elevation}`);

describe('level heights', () => {
  it('puts the ground level at 0, a basement below it and an upper floor above it', () => {
    const query = playSession([addBelow, addAbove]);

    // Basement: 9' ceiling under the main floor's 1' slab. Upper floor: on its
    // own 1' slab over the main floor's 9' ceiling.
    expect(stack(query)).toEqual(['Basement @ -10', 'Main floor @ 0', 'Upper floor @ 10']);
    expect(query.levelStack().map((l) => l.underground)).toEqual([true, false, false]);
  });
});

/** Room names on each level, by level name. */
const roomsByLevel = (query: Queries) =>
  Object.fromEntries(query.levelStack().map((l) => [l.name, query.roomLabels(l.id).map((r) => r.name)]));

describe('the current level', () => {
  it('starts on the ground level', () => {
    expect(playSession([]).currentLevel().name).toBe('Main floor');
  });

  it('is the level just added', () => {
    expect(playSession([addAbove]).currentLevel().name).toBe('Upper floor');
    expect(playSession([addBelow]).currentLevel().name).toBe('Basement');
  });

  it('is where the tools draw rooms, walls and items', () => {
    const query = playSession([
      addAbove,
      ...drawRoom(p(0, 0), p(12.5, 10.5)),
      ...drawWall(p(20, 0), p(30, 0)),
      ...placeItem('furniture.desk', p(5, 5)),
    ]);
    const [main, upper] = query.levelStack();

    expect(roomsByLevel(query)).toEqual({ 'Main floor': [], 'Upper floor': ['Room 1'] });
    expect(query.wallSolids(main!.id)).toEqual([]);
    expect(query.wallSolids(upper!.id)).toHaveLength(5);
    expect(query.items(main!.id)).toEqual([]);
    expect(query.items(upper!.id)).toHaveLength(1);
  });
});

const up: SessionStep = { command: { type: 'levelUp' } };
const down: SessionStep = { command: { type: 'levelDown' } };

describe('switching levels', () => {
  it('steps up and down one level at a time, stopping at the top and bottom', () => {
    const steps = [addBelow, addAbove];
    expect(playSession([...steps, down]).currentLevel().name).toBe('Main floor');
    expect(playSession([...steps, down, down]).currentLevel().name).toBe('Basement');
    expect(playSession([...steps, down, down, down]).currentLevel().name).toBe('Basement');
    expect(playSession([...steps, down, down, up, up, up]).currentLevel().name).toBe('Upper floor');
  });

  it('says whether there is a level above or below', () => {
    const query = playSession([addAbove]);
    expect([query.canGoUp(), query.canGoDown()]).toEqual([false, true]);
    expect(playSession([addAbove, down]).canGoUp()).toBe(true);
    expect(playSession([]).canGoDown()).toBe(false);
  });

  it('switches straight to a chosen level', () => {
    const query = playSession([addAbove]);
    const ground = query.groundLevel().id;

    expect(playSession([addAbove, { command: { type: 'switchLevel', levelId: ground } }]).currentLevel().name).toBe(
      'Main floor',
    );
  });

  it('is not a change that undo takes back', () => {
    const query = playSession([addAbove, down, 'undo']);

    expect(stack(query)).toEqual(['Main floor @ 0']);
    expect(query.canUndo()).toBe(false);
  });

  it('drops the selection, which belongs to the level left behind', () => {
    const steps: SessionStep[] = [...drawRoom(p(0, 0), p(12.5, 10.5)), addAbove, down];
    const roomId = playSession(steps).roomLabels()[0]!.roomId;
    const query = playSession([...steps, { selectTool: 'select' }, { tool: { type: 'click', target: { kind: 'room', roomId } } }, up]);

    expect(query.selection()).toBeNull();
  });
});

const ceiling = (typed: string): SessionStep[] => [{ size: 'ceilingHeight', typed }, 'enter'];

describe('ceiling heights', () => {
  it('start at 9 ft over a 1 ft floor', () => {
    const [level] = playSession([]).levelStack();

    expect(level).toMatchObject({ ceilingHeight: 9, floorThickness: 1, ceilingText: `9'` });
  });

  it('are what the level’s walls stand up to', () => {
    const query = playSession([...drawRoom(p(0, 0), p(12.5, 10.5)), ...ceiling(`10' 6"`)]);

    expect(query.wallSolids().map((w) => w.height)).toEqual([10.5, 10.5, 10.5, 10.5]);
  });

  it('are typed for the current level and lift the levels above it', () => {
    const query = playSession([addBelow, addAbove, down, ...ceiling(`12'`)]);

    expect(stack(query)).toEqual(['Basement @ -10', 'Main floor @ 0', 'Upper floor @ 13']);
    expect(query.levelStack()[1]).toMatchObject({ ceilingHeight: 12, ceilingText: `12'` });
  });

  it('move a basement’s floor, as the ground level stays put', () => {
    const query = playSession([addBelow, ...ceiling(`8'`)]);

    expect(stack(query)).toEqual(['Basement @ -9', 'Main floor @ 0']);
  });

  it('preview while typing, and Escape puts them back', () => {
    const typing = playSession([...drawRoom(p(0, 0), p(12.5, 10.5)), { size: 'ceilingHeight', typed: `11'` }]);
    expect(typing.wallSolids()[0]!.height).toBe(11);

    const cancelled = playSession([...drawRoom(p(0, 0), p(12.5, 10.5)), { size: 'ceilingHeight', typed: `11'` }, 'escape']);
    expect(cancelled.wallSolids()[0]!.height).toBe(9);
  });

  it('ask again for text that isn’t a size or a height that won’t fit a room', () => {
    expect(playSession([{ size: 'ceilingHeight', typed: 'tall' }]).sizeEdit()?.error).toBe(NOT_A_SIZE);
    expect(playSession([{ size: 'ceilingHeight', typed: `2'` }]).sizeEdit()?.error).toBe(SIZE_DOES_NOT_FIT);
    expect(playSession([{ size: 'ceilingHeight', typed: `2'` }, 'enter']).levelStack()[0]!.ceilingHeight).toBe(9);
  });

  it('are undone and redone', () => {
    const steps = [addAbove, down, ...ceiling(`12'`)];
    expect(stack(playSession([...steps, 'undo']))).toEqual(['Main floor @ 0', 'Upper floor @ 10']);
    expect(stack(playSession([...steps, 'undo', 'redo']))).toEqual(['Main floor @ 0', 'Upper floor @ 13']);
  });
});

const levelId = (steps: SessionStep[], name: string) => {
  const level = playSession(steps).levelStack().find((l) => l.name === name);
  if (!level) throw new Error(`No level named ${name}`);
  return level.id;
};
const remove = (steps: SessionStep[], name: string): SessionStep => ({
  command: { type: 'deleteLevel', levelId: levelId(steps, name) },
});

describe('adding, renaming and removing levels', () => {
  it('adds as many levels above and below as you like, each with its own name', () => {
    const query = playSession([addAbove, addAbove, addBelow, addBelow]);

    expect(stack(query)).toEqual([
      'Basement 2 @ -20',
      'Basement @ -10',
      'Main floor @ 0',
      'Upper floor @ 10',
      'Upper floor 2 @ 20',
    ]);
  });

  it('renames a level, keeping the old name when the new one is blank', () => {
    const rename = (name: string): SessionStep => ({
      command: { type: 'renameLevel', levelId: levelId([], 'Main floor'), name },
    });

    expect(playSession([rename('  Ground floor ')]).currentLevel().name).toBe('Ground floor');
    expect(playSession([rename('  ')]).currentLevel().name).toBe('Main floor');
  });

  it('removes a level with everything on it, leaving the current level on the one below', () => {
    const steps = [addBelow, addAbove, ...drawRoom(p(0, 0), p(12.5, 10.5))];
    const query = playSession([...steps, remove(steps, 'Upper floor')]);

    expect(stack(query)).toEqual(['Basement @ -10', 'Main floor @ 0']);
    expect(query.currentLevel().name).toBe('Main floor');
  });

  it('makes the level above the ground level when the ground level is removed', () => {
    const steps = [addBelow, addAbove];
    const query = playSession([...steps, remove(steps, 'Main floor')]);

    expect(stack(query)).toEqual(['Basement @ -10', 'Upper floor @ 0']);
    expect(query.groundLevel().name).toBe('Upper floor');
  });

  it('makes the level below the ground level when there is none above', () => {
    const query = playSession([addBelow, remove([addBelow], 'Main floor')]);

    expect(stack(query)).toEqual(['Basement @ 0']);
    expect(query.currentLevel().name).toBe('Basement');
  });

  it('never removes the last level', () => {
    expect(playSession([]).canDeleteLevel()).toBe(false);
    expect(playSession([addAbove]).canDeleteLevel()).toBe(true);

    const query = playSession([remove([], 'Main floor')]);
    expect(stack(query)).toEqual(['Main floor @ 0']);
    expect(query.canUndo()).toBe(false);
  });

  it('undoes and redoes adding a level, going back to the ground level when it goes', () => {
    const undone = playSession([addAbove, 'undo']);
    expect(stack(undone)).toEqual(['Main floor @ 0']);
    expect(undone.currentLevel().name).toBe('Main floor');

    expect(stack(playSession([addAbove, 'undo', 'redo']))).toEqual(['Main floor @ 0', 'Upper floor @ 10']);
  });

  it('undoes and redoes removing a level with its rooms', () => {
    const steps = [addAbove, ...drawRoom(p(0, 0), p(12.5, 10.5))];
    const removed = [...steps, remove(steps, 'Upper floor')];

    expect(roomsByLevel(playSession([...removed, 'undo']))).toEqual({ 'Main floor': [], 'Upper floor': ['Room 1'] });
    expect(stack(playSession([...removed, 'undo', 'redo']))).toEqual(['Main floor @ 0']);
  });

  it('undoes and redoes renaming a level', () => {
    const steps: SessionStep[] = [{ command: { type: 'renameLevel', levelId: levelId([], 'Main floor'), name: 'Ground' } }];

    expect(playSession([...steps, 'undo']).currentLevel().name).toBe('Main floor');
    expect(playSession([...steps, 'undo', 'redo']).currentLevel().name).toBe('Ground');
  });

  it('changes only the plan being worked on', () => {
    const today = playSession([]).activePlan().id;
    const query = playSession([
      { command: { type: 'duplicatePlan', planId: today } },
      addAbove,
      { command: { type: 'switchPlan', planId: today } },
    ]);

    expect(stack(query)).toEqual(['Main floor @ 0']);
    expect(query.currentLevel().name).toBe('Main floor');
  });
});

describe('what is shown', () => {
  /** The shown levels, bottom to top, with the current one starred. */
  const shown = (query: Queries) => query.shownLevels().map((l) => (l.current ? `*${l.name}` : l.name));

  it('hides the levels above the current one and shows the ones below', () => {
    const steps = [addBelow, addAbove, addAbove];
    expect(shown(playSession([...steps, down]))).toEqual(['Basement', 'Main floor', '*Upper floor']);
    expect(shown(playSession([...steps, down, down]))).toEqual(['Basement', '*Main floor']);
    expect(shown(playSession([...steps, down, down, down]))).toEqual(['*Basement']);
  });

  it('hides the ground while you work below it', () => {
    expect(playSession([]).groundShown()).toBe(true);
    expect(playSession([addAbove]).groundShown()).toBe(true);
    expect(playSession([addBelow]).groundShown()).toBe(false);
    expect(playSession([addBelow, up]).groundShown()).toBe(true);
  });
});

describe('working on a level other than the ground level', () => {
  const room = drawRoom(p(0, 0), p(12.5, 10.5));
  const twoFloors = [...room, addAbove, ...room];
  const upperRoom = () => playSession(twoFloors).roomLabels()[0]!.roomId;
  const selectUpperRoom = (): SessionStep[] => [
    { selectTool: 'select' },
    { tool: { type: 'click', target: { kind: 'room', roomId: upperRoom() } } },
  ];

  it('selects a room on the current level', () => {
    expect(playSession([...twoFloors, ...selectUpperRoom()]).selection()).toMatchObject({ kind: 'room', area: '120 sq ft' });
  });

  it('resizes only the current level’s room', () => {
    const query = playSession([...twoFloors, ...selectUpperRoom(), { size: 'roomWidth', typed: `15'` }, 'enter']);
    const [main, upper] = query.levelStack();

    expect(query.roomLabels(upper!.id).map((r) => r.area)).toEqual([150]);
    expect(query.roomLabels(main!.id).map((r) => r.area)).toEqual([120]);
  });

  it('deletes only the current level’s room', () => {
    const query = playSession([...twoFloors, ...selectUpperRoom(), { command: { type: 'deleteSelection' } }]);

    expect(roomsByLevel(query)).toEqual({ 'Main floor': ['Room 1'], 'Upper floor': [] });
  });
});
