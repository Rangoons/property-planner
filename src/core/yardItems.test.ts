import { describe, expect, it } from 'vitest';
import { catalogCategory, catalogEntry } from './catalog';
import { createEditor } from './editor';
import { migrateProject, ProjectFileError } from './migrations';
import { SCHEMA_VERSION } from './model';
import {
  click,
  dragYardItem,
  drawRoom,
  play,
  placeItem,
  playSession,
  selectYardItem,
  sequentialIds,
  type SessionStep,
} from './testing/session';

const p = (x: number, y: number) => ({ x, y });

const TREES = ['tree.deciduous', 'tree.evergreen', 'tree.fruit', 'tree.ornamental', 'tree.shrub'];

/** The ids of the yard items, in the order they were placed. */
const ids = (query: ReturnType<typeof playSession>) => query.yardItems().map((v) => v.itemId);

describe('the Yard catalog', () => {
  it('has five tree shapes and a raised bed', () => {
    expect(catalogCategory('yard').map((e) => e.name)).toEqual([
      'Deciduous tree',
      'Evergreen tree',
      'Fruit tree',
      'Ornamental tree',
      'Shrub',
      'Raised bed',
    ]);
  });

  it('gives each tree shape its mature size, canopy width then height', () => {
    const sizes = Object.fromEntries(TREES.map((id) => [id, catalogEntry(id)!.defaultSize]));

    expect(sizes).toEqual({
      'tree.deciduous': { width: 30, depth: 30, height: 40 },
      'tree.evergreen': { width: 15, depth: 15, height: 40 },
      'tree.fruit': { width: 15, depth: 15, height: 15 },
      'tree.ornamental': { width: 12, depth: 12, height: 15 },
      'tree.shrub': { width: 4, depth: 4, height: 4 },
    });
  });

  it('belongs to the Yard tab alone', () => {
    const editor = createEditor({ newId: sequentialIds() });

    editor.pickItem('tree.deciduous');
    expect(editor.query.activeTool()).toBe('select');

    editor.setMode('decorate');
    editor.pickItem('tree.deciduous');
    expect(editor.query.activeTool()).toBe('select');

    editor.setMode('yard');
    editor.pickItem('tree.deciduous');
    expect(editor.query.activeTool()).toBe('place');
  });

  it('keeps the house catalog out of the Yard tab', () => {
    const editor = createEditor({ newId: sequentialIds() });
    editor.setMode('yard');

    editor.pickItem('furniture.sofa');

    expect(editor.query.activeTool()).toBe('select');
  });

  it('opens the Yard tab when a yard item is picked in a session', () => {
    expect(playSession([{ pickItem: 'bed.raised' }]).mode()).toBe('yard');
  });
});

describe('placing a yard item', () => {
  it('puts a tree down at its mature size, on the 1 ft grid', () => {
    const query = playSession(placeItem('tree.deciduous', p(20.4, 30.6)));

    expect(query.yardItems()).toMatchObject([
      { catalogId: 'tree.deciduous', name: 'Deciduous tree', position: p(20, 31), width: 30, depth: 30, height: 40, footprint: 'round' },
    ]);
  });

  it('puts a raised bed down at its starting size', () => {
    const query = playSession(placeItem('bed.raised', p(5, 5)));

    expect(query.yardItems()).toMatchObject([{ catalogId: 'bed.raised', width: 4, depth: 8, footprint: 'rectangle' }]);
  });

  it('shows a preview where it would land while the pointer moves, and none after', () => {
    const editor = createEditor({ newId: sequentialIds() });
    play(editor, [{ pickItem: 'tree.fruit' }, { tool: { type: 'pointerMove', point: p(3.2, 4.7) } }]);

    expect(editor.query.itemPreview()).toMatchObject({ catalogId: 'tree.fruit', position: p(3, 5) });

    play(editor, [{ tool: { type: 'pointerUp', point: p(3.2, 4.7) } }]);
    expect(editor.query.itemPreview()).toBeNull();
  });

  it('can be turned before it is dropped', () => {
    const editor = createEditor({ newId: sequentialIds() });
    play(editor, [{ pickItem: 'bed.raised' }, { rotate: 90 }, ...placeItemPointer(p(5, 5))]);

    expect(editor.query.yardItems()[0]!.rotationDeg).toBe(90);
  });

  it('selects the new item', () => {
    const query = playSession(placeItem('tree.shrub', p(1, 1)));

    expect(query.selection()).toMatchObject({ kind: 'yardItem', id: ids(query)[0], name: 'Shrub' });
  });

  it('is one undo step, and redo brings it back', () => {
    const steps = placeItem('tree.fruit', p(8, 8));

    expect(playSession([...steps, 'undo']).yardItems()).toEqual([]);
    expect(playSession([...steps, 'undo', 'redo']).yardItems()).toHaveLength(1);
  });

  it('does not belong to a level', () => {
    const query = playSession([...drawRoom(p(0, 0), p(10, 10)), ...placeItem('tree.fruit', p(30, 30))]);

    expect(query.items()).toEqual([]);
    expect(query.yardItems()).toHaveLength(1);
  });

  it('is the same on every level', () => {
    const editor = createEditor({ newId: sequentialIds() });
    play(editor, placeItem('tree.fruit', p(8, 8)));
    editor.dispatch({ type: 'addLevel', where: 'above' });

    expect(editor.query.yardItems()).toHaveLength(1);
  });

  it('is left out while working below ground level, with the rest of the yard', () => {
    const editor = createEditor({ newId: sequentialIds() });
    play(editor, placeItem('tree.fruit', p(8, 8)));
    editor.dispatch({ type: 'addLevel', where: 'below' });

    expect(editor.query.yardItems()).toEqual([]);
  });

  it('cannot be dropped while working below ground level', () => {
    const editor = createEditor({ newId: sequentialIds() });
    editor.dispatch({ type: 'addLevel', where: 'below' });
    play(editor, placeItem('tree.fruit', p(8, 8)));

    expect(editor.query.yardItems()).toEqual([]);
    editor.dispatch({ type: 'levelUp' });
    expect(editor.query.yardItems()).toEqual([]);
  });
});

describe('typing a size', () => {
  const tree = placeItem('tree.deciduous', p(20, 20));
  const bed = placeItem('bed.raised', p(5, 5));

  it('changes a tree’s canopy width, keeping it round, and its height', () => {
    const query = playSession([...tree, { size: 'canopyWidth', typed: `20'` }, 'enter', { size: 'canopyHeight', typed: `25' 6"` }, 'enter']);

    expect(query.yardItems()[0]).toMatchObject({ width: 20, depth: 20, height: 25.5 });
  });

  it('shows the size while it is typed, and drops it on Escape', () => {
    const typing = playSession([...tree, { size: 'canopyWidth', typed: `10'` }]);
    expect(typing.yardItems()[0]).toMatchObject({ width: 10, depth: 10 });
    expect(typing.sizeEdit()).toMatchObject({ field: 'canopyWidth', error: null });

    const escaped = playSession([...tree, { size: 'canopyWidth', typed: `10'` }, 'escape']);
    expect(escaped.yardItems()[0]).toMatchObject({ width: 30, depth: 30 });
  });

  it('is one undo step per size', () => {
    const steps: SessionStep[] = [...tree, { size: 'canopyWidth', typed: `20'` }, 'enter'];

    expect(playSession(steps).yardItems()[0]).toMatchObject({ width: 20 });
    expect(playSession([...steps, 'undo']).yardItems()[0]).toMatchObject({ width: 30 });
    expect(playSession([...steps, 'undo', 'redo']).yardItems()[0]).toMatchObject({ width: 20 });
  });

  it('refuses text that is not a size, or a size that makes no sense', () => {
    const bad = playSession([...tree, { size: 'canopyWidth', typed: 'wide' }]);
    expect(bad.sizeEdit()?.error).not.toBeNull();
    expect(bad.yardItems()[0]!.width).toBe(30);

    const zero = playSession([...tree, { size: 'canopyHeight', typed: `0'` }, 'enter']);
    expect(zero.yardItems()[0]!.height).toBe(40);
    expect(zero.sizeEdit()?.error).not.toBeNull();

    const huge = playSession([...tree, { size: 'canopyWidth', typed: `500'` }, 'enter']);
    expect(huge.yardItems()[0]!.width).toBe(30);
  });

  it('changes a raised bed’s width and length', () => {
    const query = playSession([...bed, { size: 'bedWidth', typed: `3'` }, 'enter', { size: 'bedLength', typed: `10'` }, 'enter']);

    expect(query.yardItems()[0]).toMatchObject({ width: 3, depth: 10, height: 1.5 });
  });

  it('only offers the fields that fit the item', () => {
    expect(playSession([...bed, { size: 'canopyWidth', typed: `20'` }]).sizeEdit()).toBeNull();
    expect(playSession([...tree, { size: 'bedLength', typed: `20'` }]).sizeEdit()).toBeNull();
    expect(playSession([...bed, { size: 'canopyHeight', typed: `20'` }]).sizeEdit()).toBeNull();
  });

  it('is shown in the side panel for the selection', () => {
    expect(playSession(tree).selection()).toMatchObject({ kind: 'yardItem', shape: 'tree', size: `30' × 30'`, width: `30'`, height: `40'` });
    expect(playSession(bed).selection()).toMatchObject({ kind: 'yardItem', shape: 'bed', size: `4' × 8'`, width: `4'`, length: `8'` });
  });
});

describe('selecting a yard item', () => {
  const placed = [...placeItem('tree.fruit', p(5, 5)), ...placeItem('tree.shrub', p(20, 20))];
  const [fruitId, shrubId] = ids(playSession(placed));

  it('works in the Yard tab', () => {
    expect(playSession([...placed, ...selectYardItem(fruitId!)]).selection()).toMatchObject({ kind: 'yardItem', id: fruitId, name: 'Fruit tree' });
  });

  it('does nothing in Build or Decorate', () => {
    for (const mode of ['build', 'decorate'] as const) {
      const query = playSession([...placed, { mode }, click({ kind: 'yardItem', itemId: fruitId! })]);
      expect(query.selection()).toBeNull();
    }
  });

  it('lets go of the item when the Yard tab is left', () => {
    expect(playSession([...placed, ...selectYardItem(fruitId!), { mode: 'decorate' }]).selection()).toBeNull();
  });

  it('is dropped by clicking the ground', () => {
    expect(playSession([...placed, ...selectYardItem(fruitId!), click({ kind: 'ground' })]).selection()).toBeNull();
  });

  it('cannot happen below ground level', () => {
    const query = playSession([...placed, { command: { type: 'addLevel', where: 'below' } }, ...selectYardItem(fruitId!)]);

    expect(query.selection()).toBeNull();
  });

  it('is lost when undo takes the item away', () => {
    expect(playSession([...placed, 'undo']).selection()).toBeNull();
  });

  it('is not an undo step', () => {
    const query = playSession([...placed, ...selectYardItem(fruitId!)]);

    expect(query.canUndo()).toBe(true);
    expect(playSession([...placed, ...selectYardItem(fruitId!), 'undo']).yardItems()).toHaveLength(1);
    expect(shrubId).toBeDefined();
  });
});

describe('moving, turning and deleting a yard item', () => {
  const tree = placeItem('tree.fruit', p(5, 5));
  const [treeId] = ids(playSession(tree));

  it('drags it in whole feet, showing the move before it lands', () => {
    const editor = createEditor({ newId: sequentialIds() });
    play(editor, [...tree, { mode: 'yard' }, { tool: { type: 'pointerDown', point: p(5, 5), target: { kind: 'yardItem', itemId: treeId! } } }]);
    play(editor, [{ tool: { type: 'pointerMove', point: p(12.4, 9.6) } }]);

    expect(editor.query.isDraggingItem()).toBe(true);
    expect(editor.query.yardItems()[0]!.position).toEqual(p(12, 10));
    expect(editor.query.canUndo()).toBe(true);
    play(editor, ['undo']); // the placing, not a move that has not happened yet
    expect(editor.query.yardItems()).toEqual([]);
  });

  it('keeps the move as one undo step', () => {
    const moved = [...tree, ...dragYardItem(treeId!, p(5, 5), p(12.4, 9.6))];

    expect(playSession(moved).yardItems()[0]!.position).toEqual(p(12, 10));
    expect(playSession(moved).isDraggingItem()).toBe(false);
    expect(playSession([...moved, 'undo']).yardItems()[0]!.position).toEqual(p(5, 5));
    expect(playSession([...moved, 'undo', 'redo']).yardItems()[0]!.position).toEqual(p(12, 10));
  });

  it('keeps the spot it was grabbed at under the pointer', () => {
    const moved = [...tree, ...dragYardItem(treeId!, p(6, 5), p(16, 5))];

    expect(playSession(moved).yardItems()[0]!.position).toEqual(p(15, 5));
  });

  it('is no undo step when a press goes nowhere', () => {
    const query = playSession([...tree, ...dragYardItem(treeId!, p(5, 5), p(5.2, 5.1))]);

    expect(query.yardItems()[0]!.position).toEqual(p(5, 5));
    expect(playSession([...tree, ...dragYardItem(treeId!, p(5, 5), p(5.2, 5.1)), 'undo']).yardItems()).toEqual([]);
  });

  it('cannot be dragged outside the Yard tab', () => {
    const query = playSession([
      ...tree,
      { mode: 'decorate' },
      { tool: { type: 'pointerDown', point: p(5, 5), target: { kind: 'yardItem', itemId: treeId! } } },
      { tool: { type: 'pointerMove', point: p(15, 5) } },
      { tool: { type: 'pointerUp', point: p(15, 5) } },
    ]);

    expect(query.yardItems()[0]!.position).toEqual(p(5, 5));
  });

  it('turns the selected item, and the turn can be undone', () => {
    const turned = [...tree, { rotate: 90 }, { rotate: 45 }];

    expect(playSession(turned).yardItems()[0]!.rotationDeg).toBe(135);
    expect(playSession([...turned, 'undo']).yardItems()[0]!.rotationDeg).toBe(90);
  });

  it('does not turn when nothing is selected', () => {
    expect(playSession([...tree, click({ kind: 'ground' }), { rotate: 90 }]).yardItems()[0]!.rotationDeg).toBe(0);
  });

  it('deletes the selected item, and the delete can be undone', () => {
    const deleted = [...tree, { command: { type: 'deleteSelection' } } as SessionStep];

    expect(playSession(deleted).yardItems()).toEqual([]);
    expect(playSession(deleted).selection()).toBeNull();
    expect(playSession([...deleted, 'undo']).yardItems()).toHaveLength(1);
  });

  it('deletes only the one selected', () => {
    const query = playSession([...tree, ...placeItem('tree.shrub', p(30, 30)), { command: { type: 'deleteSelection' } }]);

    expect(query.yardItems().map((v) => v.catalogId)).toEqual(['tree.fruit']);
  });
});

describe('yard items and plans', () => {
  const tree = placeItem('tree.fruit', p(5, 5));

  it('are copied when a plan is duplicated, and edited on their own after', () => {
    const editor = createEditor({ newId: sequentialIds() });
    play(editor, [...tree, { command: { type: 'duplicatePlan', planId: editor.query.activePlan().id } }, ...placeItem('bed.raised', p(20, 20))]);

    expect(editor.query.yardItems().map((v) => v.catalogId)).toEqual(['tree.fruit', 'bed.raised']);
    editor.dispatch({ type: 'switchToNextPlan' });
    expect(editor.query.yardItems().map((v) => v.catalogId)).toEqual(['tree.fruit']);
  });
});

describe('yard items in saved projects', () => {
  /** What the app saved before yard items: a yard with surfaces only. */
  function oldProject() {
    const project = playSession([]).project();
    return {
      ...project,
      schemaVersion: SCHEMA_VERSION - 1,
      plans: project.plans.map((plan) => ({ ...plan, yard: { surfaces: [] } })),
    };
  }

  it('survive being saved and opened again', () => {
    const editor = createEditor({ newId: sequentialIds() });
    play(editor, [...placeItem('tree.deciduous', p(5, 5)), { size: 'canopyWidth', typed: `20'` }, 'enter']);

    const reopened = createEditor({ project: migrateProject(JSON.parse(JSON.stringify(editor.query.project()))) });

    expect(reopened.query.yardItems()).toEqual(editor.query.yardItems());
  });

  it('open empty from a project saved before them', () => {
    const project = migrateProject(oldProject());

    expect(project.schemaVersion).toBe(SCHEMA_VERSION);
    expect(project.plans.map((plan) => plan.yard.items)).toEqual([[]]);
    expect(createEditor({ project }).query.yardItems()).toEqual([]);
  });

  it('keep the surfaces of a project saved before them', () => {
    const old = oldProject();
    const surface = { id: 's', material: 'surface.lawn', geometry: { kind: 'shape', outline: [p(0, 0), p(10, 0), p(10, 10)] } };
    const project = migrateProject({ ...old, plans: [{ ...old.plans[0], yard: { surfaces: [surface] } }] });

    expect(project.plans[0]!.yard.surfaces).toEqual([surface]);
  });

  it('can then be placed, with undo', () => {
    const editor = createEditor({ project: migrateProject(oldProject()), newId: sequentialIds() });

    play(editor, placeItem('tree.fruit', p(5, 5)));
    expect(editor.query.yardItems()).toHaveLength(1);
    play(editor, ['undo']);
    expect(editor.query.yardItems()).toEqual([]);
  });

  it('are damaged when the yard’s items make no sense', () => {
    const project = playSession(placeItem('tree.fruit', p(5, 5))).project();
    const [plan] = project.plans;
    const [item] = plan!.yard.items;
    const broken = (items: unknown) => () => migrateProject({ ...project, plans: [{ ...plan, yard: { ...plan!.yard, items } }] });

    expect(broken(undefined)).toThrow(ProjectFileError);
    expect(broken([{ ...item, position: 'here' }])).toThrow(ProjectFileError);
    expect(broken([{ ...item, catalogId: '' }])).toThrow(ProjectFileError);
    expect(broken([item])).not.toThrow();
  });
});

/** The pointer going down and up, as a user dropping a picked item. */
function placeItemPointer(at: { x: number; y: number }): SessionStep[] {
  return [
    { tool: { type: 'pointerMove', point: at } },
    { tool: { type: 'pointerUp', point: at } },
  ];
}
