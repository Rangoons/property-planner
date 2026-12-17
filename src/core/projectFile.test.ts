import { describe, expect, it } from 'vitest';
import { createEditor, type Queries } from './editor';
import type { Migrations } from './migrations';
import { exportProjectFile, importProjectFile, ProjectFileError, readProjectFile, type ImageCodec } from './projectFile';
import { createMemoryStorage } from './storage';
import { drawDeck, drawFence, drawPath, drawRoom, drawSurface, placeItem, placeSteps, play, sequentialIds, type SessionStep } from './testing/session';

const p = (x: number, y: number) => ({ x, y });
const next: SessionStep = { command: { type: 'setupNext' } };

const propertySetup: SessionStep[] = [
  { command: { type: 'setupImage', imageId: 'img-1', width: 1000, height: 800 } },
  next,
  { command: { type: 'placeScalePoint', point: p(550, 400) } },
  { command: { type: 'placeScalePoint', point: p(650, 400) } },
  { typed: '52' },
  next,
  { command: { type: 'setSetupRotation', rotationDeg: 90 } },
  next,
  { command: { type: 'setSetupPlanName', name: 'As it is' } },
  next,
];

/** Test images are strings; the file holds them reversed, so encoding is visible. */
const codec: ImageCodec<string> = {
  encode: async (image) => [...image].reverse().join(''),
  decode: async (data) => [...data].reverse().join(''),
};

const NOW = new Date('2026-03-01T12:00:00Z');

function snapshot(query: Queries) {
  return {
    project: query.project(),
    plans: query.plans(),
    activePlan: query.activePlan(),
    levels: query.levels(),
    groundLevel: query.groundLevel(),
    groundImage: query.groundImage(),
    wallSolids: query.wallSolids(),
    roomLabels: query.roomLabels(),
    surfaces: query.surfaces(),
  };
}

/** A project with a satellite image and two rooms. */
async function builtProject() {
  const storage = createMemoryStorage<string>();
  const editor = createEditor({ newId: sequentialIds() });
  await storage.put('img-1', 'satellite pixels');
  play(editor, [...propertySetup, ...drawRoom(p(0, 0), p(13, 10.5)), ...drawRoom(p(13, 0), p(25, 10.5))]);
  return { storage, editor };
}

describe('exporting and importing a project file', () => {
  it('comes back with identical query results, image included', async () => {
    const source = await builtProject();
    const text = await exportProjectFile(source.editor, source.storage, codec, NOW);

    const storage = createMemoryStorage<string>();
    const editor = createEditor({ newId: sequentialIds() });
    await importProjectFile(editor, storage, await readProjectFile(text, codec));

    expect(snapshot(editor.query)).toEqual(snapshot(source.editor.query));
    expect(editor.query.roomLabels()).toHaveLength(2);
    const imageId = editor.query.groundImage()?.imageId;
    expect(imageId).toBe('img-1');
    expect(await storage.get(imageId!)).toBe('satellite pixels');
  });
});

describe('decks in a project file', () => {
  it('survive export and import, on every level and plan', async () => {
    const source = await builtProject();
    play(source.editor, [
      ...drawDeck(p(25, 0), p(37, 10)),
      ...drawDeck(p(25, 10), p(31, 20)),
      { command: { type: 'addLevel', where: 'above' } },
      ...drawDeck(p(0, 0), p(8, 8)),
      { command: { type: 'duplicatePlan', planId: source.editor.query.activePlan().id } },
      ...drawDeck(p(8, 0), p(16, 8)),
    ]);
    const text = await exportProjectFile(source.editor, source.storage, codec, NOW);

    const editor = createEditor({ newId: sequentialIds() });
    await importProjectFile(editor, createMemoryStorage<string>(), await readProjectFile(text, codec));

    const decksOf = (query: Queries) => query.levelStack().map((level) => query.decks(level.id).map((d) => [d.label, d.outline.length]));
    expect(decksOf(editor.query)).toEqual(decksOf(source.editor.query));
    expect(decksOf(editor.query)).toEqual([[['Deck · 180 sq ft', 6]], [['Deck · 128 sq ft', 4]]]);
    play(editor, [{ command: { type: 'switchToNextPlan' } }]);
    expect(editor.query.decks(editor.query.levelStack()[1]!.id).map((d) => d.label)).toEqual(['Deck · 64 sq ft']);
  });

  it('open with none from a file saved before decks', async () => {
    const { editor, storage } = await builtProject();
    const file = JSON.parse(await exportProjectFile(editor, storage, codec, NOW));
    file.project.schemaVersion = 5;
    for (const plan of file.project.plans) for (const level of plan.levels) delete level.decks;

    const { project } = await readProjectFile(JSON.stringify(file), codec);

    expect(project.plans.flatMap((plan) => plan.levels.map((level) => level.decks))).toEqual([[]]);
    expect(project.plans[0]!.levels[0]!.rooms).toHaveLength(2);
  });

  it('keep their steps through export and import', async () => {
    const source = await builtProject();
    play(source.editor, [...drawDeck(p(25, 0), p(37, 10)), ...placeSteps(p(31, -0.2))]);
    const text = await exportProjectFile(source.editor, source.storage, codec, NOW);

    const editor = createEditor({ newId: sequentialIds() });
    await importProjectFile(editor, createMemoryStorage<string>(), await readProjectFile(text, codec));

    expect(editor.query.decks()[0]!.steps.map((s) => [s.edgeId, s.offset, s.width])).toEqual([['25,0>37,0', 6, 4]]);
  });

  it('are refused with damaged steps', async () => {
    const { editor, storage } = await builtProject();
    play(editor, [...drawDeck(p(25, 0), p(37, 10)), ...placeSteps(p(31, -0.2))]);
    const file = JSON.parse(await exportProjectFile(editor, storage, codec, NOW));
    file.project.plans[0].levels[0].decks[0].steps[0].at = 'here';

    await expect(readProjectFile(JSON.stringify(file), codec)).rejects.toThrow(ProjectFileError);
  });

  it.each([['not a list', 'all'], ['not ids', [1, 2]]])('are refused with a railing switch-off list that is %s', async (_, railingOff) => {
    const { editor, storage } = await builtProject();
    play(editor, drawDeck(p(25, 0), p(37, 10)));
    const file = JSON.parse(await exportProjectFile(editor, storage, codec, NOW));
    file.project.plans[0].levels[0].decks[0].railingOff = railingOff;

    await expect(readProjectFile(JSON.stringify(file), codec)).rejects.toThrow(ProjectFileError);
  });

  it('are refused when damaged', async () => {
    const { editor, storage } = await builtProject();
    play(editor, drawDeck(p(25, 0), p(37, 10)));
    const file = JSON.parse(await exportProjectFile(editor, storage, codec, NOW));
    file.project.plans[0].levels[0].decks[0].rects[0].x1 = file.project.plans[0].levels[0].decks[0].rects[0].x0;

    await expect(readProjectFile(JSON.stringify(file), codec)).rejects.toThrow(ProjectFileError);
  });
});

describe('the yard in a project file', () => {
  it('survives export and import, in every plan', async () => {
    const source = await builtProject();
    play(source.editor, drawSurface(p(0, 20), p(40, 40), 'surface.garden-soil'));
    play(source.editor, [
      { command: { type: 'renameSurface', surfaceId: source.editor.query.surfaces()[0]!.surfaceId, name: 'Vegetable garden' } },
      { command: { type: 'duplicatePlan', planId: source.editor.query.activePlan().id } },
      ...drawSurface(p(50, 20), p(60, 30), 'surface.flagstone'),
      ...placeItem('tree.fruit', p(70, 70)),
      { size: 'canopyWidth', typed: `12'` },
      'enter',
    ]);
    const text = await exportProjectFile(source.editor, source.storage, codec, NOW);

    const storage = createMemoryStorage<string>();
    const editor = createEditor({ newId: sequentialIds() });
    await importProjectFile(editor, storage, await readProjectFile(text, codec));

    expect(snapshot(editor.query)).toEqual(snapshot(source.editor.query));
    expect(editor.query.surfaces().map((s) => s.label)).toEqual(['Vegetable garden · 800 sq ft', 'Flagstone · 100 sq ft']);
    expect(editor.query.yardItems()).toMatchObject([{ catalogId: 'tree.fruit', position: p(70, 70), width: 12, depth: 12 }]);
    play(editor, [{ command: { type: 'switchToNextPlan' } }]);
    expect(editor.query.surfaces().map((s) => s.label)).toEqual(['Vegetable garden · 800 sq ft']);
    expect(editor.query.yardItems()).toEqual([]);
  });

  it('carries fences with their styles, heights and closed loops', async () => {
    const source = await builtProject();
    play(source.editor, [
      ...drawFence([p(0, 60), p(60, 60), p(60, 90)], { style: 'stone' }),
      ...drawFence([p(60, 90), p(0, 90), p(0, 60)], { style: 'board', end: 'close' }),
    ]);
    const text = await exportProjectFile(source.editor, source.storage, codec, NOW);

    const storage = createMemoryStorage<string>();
    const editor = createEditor({ newId: sequentialIds() });
    await importProjectFile(editor, storage, await readProjectFile(text, codec));

    expect(editor.query.fences()).toEqual(source.editor.query.fences());
    expect(editor.query.fences().map((f) => [f.style, f.height, f.closed])).toEqual([['stone', 3, false], ['board', 4, true]]);
  });


  it('keeps a path as a path, so its width can still be changed', async () => {
    const source = await builtProject();
    play(source.editor, drawPath([p(0, 20), p(40, 20), p(40, 50)], { width: 4, material: 'surface.gravel' }));
    const text = await exportProjectFile(source.editor, source.storage, codec, NOW);

    const editor = createEditor({ newId: sequentialIds() });
    await importProjectFile(editor, createMemoryStorage<string>(), await readProjectFile(text, codec));

    expect(editor.query.surfaces()).toEqual(source.editor.query.surfaces());
    play(editor, [{ mode: 'yard' }, { command: { type: 'setPathWidth', surfaceId: editor.query.surfaces()[0]!.surfaceId, width: 8 } }]);
    expect(editor.query.surfaces()[0]!.pathWidth).toBe(8);
  });

  it('refuses a file with a path that has no width', async () => {
    const source = await builtProject();
    play(source.editor, drawPath([p(0, 20), p(40, 20)], { width: 4 }));
    const file = JSON.parse(await exportProjectFile(source.editor, source.storage, codec, NOW));
    delete file.project.plans[0].yard.surfaces[0].geometry.width;

    await expect(readProjectFile(JSON.stringify(file), codec)).rejects.toBeInstanceOf(ProjectFileError);
  });

  it('opens empty, with flat terrain, from a file saved before the yard', async () => {
    const { editor, storage } = await builtProject();
    const file = JSON.parse(await exportProjectFile(editor, storage, codec, NOW));
    file.project.schemaVersion = 1;
    for (const plan of file.project.plans) delete plan.yard;

    const { project } = await readProjectFile(JSON.stringify(file), codec);

    expect(project.plans.map((plan) => plan.yard)).toEqual([{ surfaces: [], fences: [], items: [], terrain: { cellSize: 4, heights: {} } }]);
    expect(project.plans[0]!.levels[0]!.rooms).toHaveLength(2);
  });
});

describe('a bad file', () => {
  /** The text of a good export, as parsed JSON to damage. */
  async function goodFile() {
    const { editor, storage } = await builtProject();
    return JSON.parse(await exportProjectFile(editor, storage, codec, NOW));
  }

  const rejects = async (text: string, message: RegExp) => {
    await expect(readProjectFile(text, codec)).rejects.toThrow(ProjectFileError);
    await expect(readProjectFile(text, codec)).rejects.toThrow(message);
  };

  it('is rejected when it is not JSON', async () => {
    const text = (await exportProjectFile((await builtProject()).editor, (await builtProject()).storage, codec, NOW)).slice(0, 200);
    await rejects(text, /damaged/);
  });

  it('is rejected when it is some other JSON', async () => {
    await rejects(JSON.stringify({ hello: 'world' }), /not a project file/);
  });

  it('is rejected when the project is damaged', async () => {
    const file = await goodFile();
    file.project.plans[0].levels[0].walls[0].start = 'nowhere';
    await rejects(JSON.stringify(file), /damaged/);

    const noPlans = await goodFile();
    noPlans.project.plans = [];
    await rejects(JSON.stringify(noPlans), /damaged/);

    const badDate = await goodFile();
    badDate.project.lastExportedAt = 'not a date';
    await rejects(JSON.stringify(badDate), /damaged/);
  });

  it('is rejected when the image is missing', async () => {
    const file = await goodFile();
    file.images = {};
    await rejects(JSON.stringify(file), /image is missing/);
  });

  it('is rejected when it comes from a newer version of the app', async () => {
    const file = await goodFile();
    file.project.schemaVersion = 99;
    await rejects(JSON.stringify(file), /newer version/);
  });

  it('is rejected when it has no schema version', async () => {
    const file = await goodFile();
    delete file.project.schemaVersion;
    await rejects(JSON.stringify(file), /version/);
  });

  it('changes nothing when it is rejected', async () => {
    const { editor, storage } = await builtProject();
    const before = snapshot(editor.query);

    await readProjectFile('{"format": "property-planner.homeplan"', codec).then(
      (file) => importProjectFile(editor, storage, file),
      () => undefined,
    );

    expect(snapshot(editor.query)).toEqual(before);
    expect(await storage.ids()).toEqual(['img-1']);
  });
});

describe('migrations', () => {
  // A made-up history: version 1 had `title` instead of `name`, version 2
  // added `name` but kept plans as a map, version 3 is today's shape, with a yard on every plan.
  const migrations: Migrations = {
    currentVersion: 3,
    steps: {
      1: ({ title, ...rest }) => ({ ...rest, name: title }),
      2: (project) => ({
        ...project,
        plans: Object.values(project.plans as object).map((plan) => ({ ...plan, yard: { surfaces: [], fences: [], items: [], terrain: { cellSize: 4, heights: {} } } })),
      }),
    },
  };

  const oldFile = {
    format: 'property-planner.homeplan',
    images: {},
    project: {
      schemaVersion: 1,
      id: 'project-1',
      title: 'Grandma’s house',
      site: { imageId: null, imageSize: null, feetPerPixel: 1, rotationDeg: 0, offset: { x: 0, y: 0 } },
      plans: {
        'plan-1': {
          id: 'plan-1',
          name: 'Today',
          groundLevelId: 'level-1',
          levels: [
            {
              id: 'level-1',
              name: 'Main floor',
              ceilingHeight: 9,
              floorThickness: 1,
              corners: [],
              walls: [],
              rooms: [],
              openings: [],
              items: [],
              decks: [],
            },
          ],
        },
      },
      activePlanId: 'plan-1',
    },
  };

  it('upgrades an older file in order, up to the current version', async () => {
    const { project } = await readProjectFile(JSON.stringify(oldFile), codec, migrations);

    expect(project.schemaVersion).toBe(3);
    expect(project.name).toBe('Grandma’s house');
    expect(project).not.toHaveProperty('title');
    expect(project.plans.map((plan) => plan.name)).toEqual(['Today']);
  });

  it('runs only the steps after the file’s version', async () => {
    const fromTwo = { ...oldFile, project: { ...oldFile.project, schemaVersion: 2, name: 'Already named' } };

    const { project } = await readProjectFile(JSON.stringify(fromTwo), codec, migrations);

    expect(project.name).toBe('Already named');
    expect(project.plans).toHaveLength(1);
  });

  it('opens a file at the current version unchanged', async () => {
    const { editor, storage } = await builtProject();
    const text = await exportProjectFile(editor, storage, codec, NOW);

    const { project } = await readProjectFile(text, codec);

    expect(project).toEqual(editor.query.project());
  });
});

describe('the export time', () => {
  it('is recorded on the project', async () => {
    const { editor, storage } = await builtProject();

    await exportProjectFile(editor, storage, codec, NOW);

    expect(editor.query.project().lastExportedAt).toBe('2026-03-01T12:00:00.000Z');
  });

  it('is not undone', async () => {
    const { editor, storage } = await builtProject();
    await exportProjectFile(editor, storage, codec, NOW);

    play(editor, ['undo', 'undo', 'redo']);

    expect(editor.query.project().lastExportedAt).toBe('2026-03-01T12:00:00.000Z');
  });
});

describe('importing', () => {
  it('starts with an empty undo history and the setup closed', async () => {
    const source = await builtProject();
    const text = await exportProjectFile(source.editor, source.storage, codec, NOW);
    const storage = createMemoryStorage<string>();
    const editor = createEditor({ newId: sequentialIds() });
    play(editor, [{ command: { type: 'cancelSetup' } }, ...drawRoom(p(0, 0), p(5, 5)), { command: { type: 'openSetup' } }]);

    await importProjectFile(editor, storage, await readProjectFile(text, codec));

    expect(editor.query.canUndo()).toBe(false);
    expect(editor.query.setup()).toBeNull();
  });

  it('removes the old project’s image', async () => {
    const source = await builtProject();
    const text = await exportProjectFile(source.editor, source.storage, codec, NOW);
    const { editor, storage } = await builtProject();
    await storage.put('img-1', 'old pixels');
    await storage.put('img-old', 'old pixels');

    await importProjectFile(editor, storage, await readProjectFile(text, codec));

    expect((await storage.ids()).sort()).toEqual(['img-1']);
    expect(await storage.get('img-1')).toBe('satellite pixels');
  });
});
