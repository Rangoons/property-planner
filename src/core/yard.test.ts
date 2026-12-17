import { describe, expect, it } from 'vitest';
import { createEditor, MODES } from './editor';
import { migrateProject, ProjectFileError } from './migrations';
import { SCHEMA_VERSION } from './model';
import { SURFACES } from './swatches';
import { drawSurface, dragSurface, play, playSession, selectSurface, sequentialIds, type SessionStep } from './testing/session';

const p = (x: number, y: number) => ({ x, y });

describe('the Yard tab', () => {
  it('sits next to Build and Decorate', () => {
    expect(MODES).toEqual(['build', 'decorate', 'yard']);
  });

  it('offers the Surface tool, and it opens the tab', () => {
    const query = playSession([{ selectTool: 'surface' }]);

    expect(query.mode()).toBe('yard');
    expect(query.activeTool()).toBe('surface');
  });

  it('has none of the house tools', () => {
    const editor = createEditor({ newId: sequentialIds() });
    editor.setMode('yard');

    editor.selectTool('room');
    editor.selectTool('paint');

    expect(editor.query.activeTool()).toBe('select');
  });

  it('keeps the Surface tool and its materials out of the other tabs', () => {
    const editor = createEditor({ newId: sequentialIds() });

    editor.selectTool('surface');
    editor.pickSwatch('surface.lawn');
    expect(editor.query.activeTool()).toBe('select');

    editor.setMode('decorate');
    editor.pickSwatch('surface.lawn');
    expect(editor.query.activeTool()).toBe('select');
  });

  it('leaves the Decorate swatches in the Decorate tab', () => {
    const editor = createEditor({ newId: sequentialIds() });
    editor.setMode('yard');

    editor.pickSwatch('paint.bright-white');

    expect(editor.query.activeTool()).toBe('select');
  });
});

describe('drawing a surface', () => {
  it('drags out a rectangle on the 1 ft grid, in the picked material', () => {
    const query = playSession(drawSurface(p(0.2, 0.3), p(40.4, 19.8), 'surface.gravel'));

    const [surface] = query.surfaces();
    expect(query.surfaces()).toHaveLength(1);
    expect(surface!.material).toBe('surface.gravel');
    expect(surface!.area).toBe(800);
    expect(surface!.label).toBe('Gravel · 800 sq ft');
  });

  it('works from any corner to the opposite one', () => {
    const query = playSession(drawSurface(p(40, 20), p(0, 0), 'surface.lawn'));

    expect(query.surfaces()[0]!.label).toBe('Lawn · 800 sq ft');
  });

  it('shows the rectangle and its area while dragging', () => {
    const query = playSession([
      { pickSwatch: 'surface.concrete' },
      { tool: { type: 'pointerDown', point: p(0, 0) } },
      { tool: { type: 'pointerMove', point: p(10.4, 5.2) } },
    ]);

    expect(query.surfaceToolPreview()).toMatchObject({ from: p(0, 0), to: p(10, 5), area: 50, label: "10' × 5' · 50 sq ft" });
    expect(query.surfaces()).toEqual([]);
  });

  it('uses the picked material for each new surface', () => {
    const query = playSession([
      ...drawSurface(p(0, 0), p(10, 10), 'surface.gravel'),
      ...drawSurface(p(20, 0), p(30, 10), 'surface.mulch'),
    ]);

    expect(query.surfaces().map((s) => s.material)).toEqual(['surface.gravel', 'surface.mulch']);
  });

  it('starts out with gravel picked', () => {
    const query = playSession(drawSurface(p(0, 0), p(10, 10)));

    expect(query.pickedSwatch()).toBe('surface.gravel');
    expect(query.surfaces()[0]!.material).toBe('surface.gravel');
  });

  it('ignores a rectangle with no width or no length', () => {
    expect(playSession(drawSurface(p(0, 0), p(0.3, 20))).surfaces()).toEqual([]);
    expect(playSession(drawSurface(p(5, 5), p(5, 5))).surfaces()).toEqual([]);
  });

  it('is one undo step', () => {
    const drawn = [...drawSurface(p(0, 0), p(10, 10)), ...drawSurface(p(20, 0), p(30, 10))];

    expect(playSession(drawn).surfaces()).toHaveLength(2);
    expect(playSession([...drawn, 'undo']).surfaces()).toHaveLength(1);
    expect(playSession([...drawn, 'undo', 'undo']).surfaces()).toEqual([]);
    expect(playSession([...drawn, 'undo', 'undo', 'redo']).surfaces()).toHaveLength(1);
  });
});

/** The ids of the surfaces, bottom to top. */
const stack = (query: ReturnType<typeof playSession>) => query.surfaces().map((s) => s.surfaceId);

const garden = drawSurface(p(0, 0), p(40, 20), 'surface.garden-soil');
const driveway = drawSurface(p(20, 10), p(60, 30), 'surface.gravel');

describe('overlapping surfaces', () => {
  it('draw the newest on top', () => {
    const query = playSession([...garden, ...driveway]);

    expect(query.surfaces().map((s) => s.material)).toEqual(['surface.garden-soil', 'surface.gravel']);
    expect(query.surfaces().map((s) => s.layer)).toEqual([0, 1]);
  });

  it('do not take area from each other', () => {
    const query = playSession([...garden, ...driveway]);

    expect(query.surfaces().map((s) => s.area)).toEqual([800, 800]);
  });

  it('can be sent to back, under the rest', () => {
    const drawn = [...garden, ...driveway, ...drawSurface(p(50, 0), p(70, 10), 'surface.lawn')];
    const before = stack(playSession(drawn));

    const after = stack(playSession([...drawn, { command: { type: 'sendSurfaceToBack', surfaceId: before[2]! } }]));

    expect(after).toEqual([before[2], before[0], before[1]]);
  });

  it('can be sent to back from the side panel after selecting, and undone', () => {
    const drawn = [...garden, ...driveway];
    const [first, second] = stack(playSession(drawn));
    const sent = [...drawn, { command: { type: 'sendSurfaceToBack', surfaceId: second! } } as SessionStep];

    expect(stack(playSession(sent))).toEqual([second, first]);
    expect(stack(playSession([...sent, 'undo']))).toEqual([first, second]);
    expect(stack(playSession([...sent, 'undo', 'redo']))).toEqual([second, first]);
  });

  it('is no change, and no undo step, for the surface that is already at the back', () => {
    const drawn = playSession([...garden, ...driveway]);
    const [first] = stack(drawn);

    const query = playSession([...garden, ...driveway, { command: { type: 'sendSurfaceToBack', surfaceId: first! } }, 'undo']);

    expect(query.surfaces()).toHaveLength(1);
  });
});

describe('selecting a surface', () => {
  const drawn = [...garden, ...driveway];
  const [gardenId, drivewayId] = stack(playSession(drawn));

  it('works in the Yard tab', () => {
    const query = playSession([...drawn, ...selectSurface(gardenId!)]);

    expect(query.selection()).toEqual({
      kind: 'surface',
      id: gardenId,
      name: '',
      material: 'surface.garden-soil',
      materialName: 'Garden soil',
      area: '800 sq ft',
      label: 'Garden soil · 800 sq ft',
      pathWidth: null,
    });
  });

  it('does nothing in Build or Decorate', () => {
    for (const mode of ['build', 'decorate'] as const) {
      const query = playSession([...drawn, { mode }, { tool: { type: 'click', target: { kind: 'surface', surfaceId: gardenId! } } }]);
      expect(query.selection()).toBeNull();
    }
  });

  it('lets go of the surface when the Yard tab is left', () => {
    const query = playSession([...drawn, ...selectSurface(gardenId!), { mode: 'build' }]);

    expect(query.selection()).toBeNull();
  });

  it('is dropped by clicking the ground', () => {
    const query = playSession([...drawn, ...selectSurface(gardenId!), { tool: { type: 'click', target: { kind: 'ground' } } }]);

    expect(query.selection()).toBeNull();
  });

  it('is not an undo step', () => {
    const query = playSession([...drawn, ...selectSurface(drivewayId!)]);

    expect(playSession([...drawn, ...selectSurface(drivewayId!), 'undo']).surfaces()).toHaveLength(1);
    expect(query.canUndo()).toBe(true);
  });

  it('is lost when undo takes the surface away', () => {
    const query = playSession([...drawn, ...selectSurface(drivewayId!), 'undo']);

    expect(query.selection()).toBeNull();
  });
});

describe('changing a surface', () => {
  const drawn = [...garden, ...driveway];
  const [gardenId, drivewayId] = stack(playSession(drawn));

  it('renames it, and the label shows the name', () => {
    const query = playSession([...drawn, { command: { type: 'renameSurface', surfaceId: gardenId!, name: ' Vegetable garden ' } }]);

    expect(query.surfaces()[0]!.label).toBe('Vegetable garden · 800 sq ft');
    expect(query.surfaces()[0]!.name).toBe('Vegetable garden');
  });

  it('shows the material again when the name is cleared', () => {
    const named = { command: { type: 'renameSurface', surfaceId: gardenId!, name: 'Veg' } } as const;
    const cleared = { command: { type: 'renameSurface', surfaceId: gardenId!, name: '  ' } } as const;

    expect(playSession([...drawn, named, cleared]).surfaces()[0]!.label).toBe('Garden soil · 800 sq ft');
  });

  it('changes its material', () => {
    const query = playSession([...drawn, { command: { type: 'setSurfaceMaterial', surfaceId: drivewayId!, material: 'surface.asphalt' } }]);

    expect(query.surfaces()[1]!.label).toBe('Asphalt · 800 sq ft');
  });

  it('refuses a material that is not a surface material', () => {
    const query = playSession([...drawn, { command: { type: 'setSurfaceMaterial', surfaceId: drivewayId!, material: 'floor.oak-light' } }]);

    expect(query.surfaces()[1]!.material).toBe('surface.gravel');
  });

  it('moves it in whole feet, keeping its size', () => {
    const query = playSession([...drawn, ...selectSurface(gardenId!), ...dragSurface(gardenId!, p(10, 5), p(14.6, 8.2))]);

    const moved = query.surfaces()[0]!;
    expect(moved.outline[0]).toEqual(p(5, 3));
    expect(moved.area).toBe(800);
    expect(query.selection()?.kind).toBe('surface');
  });

  it('shows the move while dragging, then keeps it as one undo step', () => {
    const dragging: SessionStep[] = [
      ...drawn,
      { mode: 'yard' },
      { tool: { type: 'pointerDown', point: p(10, 5), target: { kind: 'surface', surfaceId: gardenId! } } },
      { tool: { type: 'pointerMove', point: p(20, 5) } },
    ];

    expect(playSession(dragging).surfaces()[0]!.outline[0]).toEqual(p(10, 0));
    expect(playSession(dragging).isDraggingItem()).toBe(true);
    const dropped = [...dragging, { tool: { type: 'pointerUp', point: p(20, 5) } } as SessionStep];
    expect(playSession(dropped).isDraggingItem()).toBe(false);
    expect(playSession([...dropped, 'undo']).surfaces()[0]!.outline[0]).toEqual(p(0, 0));
    expect(playSession([...dropped, 'undo', 'redo']).surfaces()[0]!.outline[0]).toEqual(p(10, 0));
  });

  it('is not moved by a press that never goes anywhere', () => {
    const query = playSession([...drawn, ...dragSurface(gardenId!, p(10, 5), p(10.2, 5.1))]);

    expect(query.surfaces()[0]!.outline[0]).toEqual(p(0, 0));
    expect(query.canUndo()).toBe(true);
    expect(playSession([...drawn, ...dragSurface(gardenId!, p(10, 5), p(10.2, 5.1)), 'undo']).surfaces()).toHaveLength(1);
  });

  it('cannot be moved outside the Yard tab', () => {
    const query = playSession([
      ...drawn,
      { mode: 'decorate' },
      { tool: { type: 'pointerDown', point: p(10, 5), target: { kind: 'surface', surfaceId: gardenId! } } },
      { tool: { type: 'pointerMove', point: p(20, 5) } },
      { tool: { type: 'pointerUp', point: p(20, 5) } },
    ]);

    expect(query.surfaces()[0]!.outline[0]).toEqual(p(0, 0));
    expect(query.selection()).toBeNull();
  });

  it('deletes it, and the delete can be undone', () => {
    const deleted = [...drawn, ...selectSurface(drivewayId!), { command: { type: 'deleteSelection' } } as SessionStep];

    expect(stack(playSession(deleted))).toEqual([gardenId]);
    expect(playSession(deleted).selection()).toBeNull();
    expect(stack(playSession([...deleted, 'undo']))).toEqual([gardenId, drivewayId]);
    expect(stack(playSession([...deleted, 'undo', 'redo']))).toEqual([gardenId]);
  });

  it.each([
    ['renaming', { type: 'renameSurface', surfaceId: 'id-4', name: 'Patio' }],
    ['changing the material of', { type: 'setSurfaceMaterial', surfaceId: 'id-4', material: 'surface.lawn' }],
  ] as const)('%s a surface can be undone and redone', (_, command) => {
    const changed: SessionStep[] = [...garden, { command }];

    const before = playSession(garden).surfaces()[0]!.label;
    expect(playSession(changed).surfaces()[0]!.label).not.toBe(before);
    expect(playSession([...changed, 'undo']).surfaces()[0]!.label).toBe(before);
    expect(playSession([...changed, 'undo', 'redo']).surfaces()[0]!.label).not.toBe(before);
  });
});

describe('seeing the yard', () => {
  const drawn = [...garden];

  it('works in every mode', () => {
    for (const mode of ['build', 'decorate', 'yard'] as const) {
      expect(playSession([...drawn, { mode }]).surfaces()).toHaveLength(1);
    }
  });

  it('is hidden while working below ground level, with the ground', () => {
    const below: SessionStep = { command: { type: 'addLevel', where: 'below' } };

    const query = playSession([...drawn, below]);

    expect(query.groundShown()).toBe(false);
    expect(query.yardShown()).toBe(false);
    expect(query.surfaces()).toEqual([]);
    expect(playSession([...drawn, below, { command: { type: 'levelUp' } }]).surfaces()).toHaveLength(1);
  });

  it('cannot be drawn on or selected below ground level', () => {
    const below: SessionStep = { command: { type: 'addLevel', where: 'below' } };
    const [gardenId] = stack(playSession(drawn));

    const drew = playSession([below, ...drawSurface(p(0, 0), p(10, 10))]);
    expect(playSession([below, { command: { type: 'levelUp' } }]).surfaces()).toEqual([]);
    expect(drew.surfaces()).toEqual([]);
    expect(playSession([...drawn, below, ...selectSurface(gardenId!)]).selection()).toBeNull();
  });
});

describe('the yard and plans', () => {
  const today = () => playSession([]).activePlan().id;
  const duplicate: SessionStep = { command: { type: 'duplicatePlan', planId: today() } };
  const switchToToday: SessionStep = { command: { type: 'switchPlan', planId: today() } };
  const labels = (query: ReturnType<typeof playSession>) => query.surfaces().map((s) => s.label);

  it('starts empty in a new plan', () => {
    expect(playSession([]).surfaces()).toEqual([]);
  });

  it('is copied when a plan is duplicated', () => {
    const query = playSession([...garden, ...driveway, duplicate]);

    expect(query.activePlan().name).toBe('Today copy');
    expect(labels(query)).toEqual(['Garden soil · 800 sq ft', 'Gravel · 800 sq ft']);
  });

  it('is edited in each plan on its own', () => {
    const [gardenId] = stack(playSession(garden));
    const copyEdited = playSession([
      ...garden,
      duplicate,
      { command: { type: 'renameSurface', surfaceId: gardenId!, name: 'Orchard' } },
      ...drawSurface(p(50, 50), p(60, 60), 'surface.lawn'),
    ]);

    expect(labels(copyEdited)).toEqual(['Orchard · 800 sq ft', 'Lawn · 100 sq ft']);
    expect(labels(playSession([...garden, duplicate, switchToToday]))).toEqual(['Garden soil · 800 sq ft']);
    const original = playSession([
      ...garden,
      duplicate,
      { command: { type: 'renameSurface', surfaceId: gardenId!, name: 'Orchard' } },
      ...drawSurface(p(50, 50), p(60, 60), 'surface.lawn'),
      switchToToday,
    ]);
    expect(labels(original)).toEqual(['Garden soil · 800 sq ft']);
  });

  it('shows each plan its own yard when switching', () => {
    const query = playSession([...garden, duplicate, ...drawSurface(p(50, 50), p(60, 60), 'surface.lawn'), switchToToday]);

    expect(labels(query)).toEqual(['Garden soil · 800 sq ft']);
    expect(labels(playSession([{ command: { type: 'switchToNextPlan' } }]))).toEqual([]);
  });

  it('is not in the other plan after deleting a surface in one', () => {
    const [gardenId] = stack(playSession(garden));
    const query = playSession([...garden, duplicate, { command: { type: 'deleteSurface', surfaceId: gardenId! } }, switchToToday]);

    expect(labels(query)).toEqual(['Garden soil · 800 sq ft']);
  });
});

const flat = { surfaces: [], fences: [], items: [], terrain: { cellSize: 4, heights: {} } };

describe('a project saved before the yard', () => {
  /** What the app saved before: schema version 1, with no yard on its plans. */
  function oldProject() {
    const { yard: _, ...plan } = playSession([]).activePlan();
    return { ...playSession([]).project(), schemaVersion: 1, plans: [plan] };
  }

  it('opens with an empty yard', () => {
    const project = migrateProject(oldProject());

    expect(project.schemaVersion).toBe(SCHEMA_VERSION);
    expect(createEditor({ project }).query.surfaces()).toEqual([]);
  });

  it('opens with an empty yard in every plan', () => {
    const old = oldProject();
    const project = migrateProject({ ...old, plans: [old.plans[0], { ...old.plans[0], id: 'plan-2', name: 'Other' }] });

    expect(project.plans.map((plan) => plan.yard)).toEqual([flat, flat]);
  });

  it('can then be drawn on, with undo', () => {
    const editor = createEditor({ project: migrateProject(oldProject()), newId: sequentialIds() });

    play(editor, drawSurface(p(0, 0), p(10, 10)));
    expect(editor.query.surfaces()).toHaveLength(1);
    play(editor, ['undo']);
    expect(editor.query.surfaces()).toEqual([]);
  });

  it('is damaged when a plan has a yard that makes no sense', () => {
    const project = playSession([]).project();
    const [plan] = project.plans;
    const broken = (yard: unknown) => () => migrateProject({ ...project, plans: [{ ...plan, yard }] });

    expect(broken({})).toThrow(ProjectFileError);
    expect(broken({ surfaces: [] })).toThrow(ProjectFileError);
    expect(broken({ surfaces: [{ id: 's', material: 'surface.lawn', geometry: { kind: 'shape', outline: [{ x: 0, y: 0 }] } }] })).toThrow(ProjectFileError);
    expect(broken({ surfaces: [], fences: [], items: [] })).toThrow(ProjectFileError);
    expect(broken({ surfaces: [], items: [], terrain: flat.terrain })).toThrow(ProjectFileError);
    expect(broken({ surfaces: [], fences: [], items: [], terrain: flat.terrain })).not.toThrow();
  });
});

describe('the surface materials', () => {
  it('offers gravel, crushed stone, asphalt, concrete, pavers, flagstone, mulch, garden soil, lawn and meadow', () => {
    expect(SURFACES.groups.flatMap((g) => g.swatches.map((s) => s.name))).toEqual([
      'Gravel',
      'Crushed stone',
      'Asphalt',
      'Concrete',
      'Pavers',
      'Flagstone',
      'Mulch',
      'Garden soil',
      'Lawn',
      'Wildflower meadow',
    ]);
  });
});
