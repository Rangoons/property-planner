import { describe, expect, it } from 'vitest';
import type { Queries } from './editor';
import { SCHEMA_VERSION } from './model';
import { AUTOSAVE_DELAY_MS, openEditor, startAutosave } from './persistence';
import { createMemoryStorage, type ProjectStorage } from './storage';
import { createManualClock, type ManualClock } from './testing/clock';
import { drawRoom, drawSurface, play, sequentialIds, type SessionStep } from './testing/session';

const p = (x: number, y: number) => ({ x, y });
const next: SessionStep = { command: { type: 'setupNext' } };

// Upload a 1000 × 800 pixel image, scale it, turn it, and name the plan.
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

/** Launches the app on the storage with autosave running, as the shell does. */
async function launch(storage: ProjectStorage<string>, clock: ManualClock = createManualClock()) {
  const opened = await openEditor(storage, { newId: sequentialIds() });
  const autosave = startAutosave(opened.editor, storage, {
    timer: clock,
    onError: (error) => {
      throw error;
    },
  });
  return { ...opened, autosave, clock };
}

/** What the project looks like through the core, for comparing two editors. The chosen tool is not saved. */
function snapshot(query: Queries) {
  return {
    project: query.project(),
    plans: query.plans(),
    activePlan: query.activePlan(),
    levels: query.levels(),
    groundLevel: query.groundLevel(),
    setup: query.setup(),
    groundImage: query.groundImage(),
    wallSolids: query.wallSolids(),
    roomLabels: query.roomLabels(),
    surfaces: query.surfaces(),
  };
}

describe('launching the app', () => {
  it('opens the property setup when nothing is saved', async () => {
    const storage = createMemoryStorage<string>();

    const { editor, restored } = await openEditor(storage);

    expect(restored).toBe(false);
    expect(editor.query.setup()?.step).toBe('image');
  });
});

describe('reloading a saved project', () => {
  it('comes back exactly as it was, satellite image included', async () => {
    const storage = createMemoryStorage<string>();
    const first = await launch(storage);
    const clock = first.clock;
    await storage.put('img-1', 'satellite pixels');
    play(first.editor, [...propertySetup, ...drawRoom(p(0, 0), p(13, 10.5)), ...drawRoom(p(13, 0), p(25, 10.5))]);
    await clock.advance(AUTOSAVE_DELAY_MS);

    const second = await launch(storage);

    expect(second.restored).toBe(true);
    expect(snapshot(second.editor.query)).toEqual(snapshot(first.editor.query));
    expect(second.editor.query.setup()).toBeNull();
    expect(second.editor.query.roomLabels()).toHaveLength(2);
    const imageId = second.editor.query.groundImage()?.imageId;
    expect(imageId).toBe('img-1');
    expect(await storage.get(imageId!)).toBe('satellite pixels');
  });

  it('starts with an empty undo history', async () => {
    const storage = createMemoryStorage<string>();
    const first = await launch(storage);
    const clock = first.clock;
    play(first.editor, [...propertySetup, ...drawRoom(p(0, 0), p(13, 10.5))]);
    await clock.advance(AUTOSAVE_DELAY_MS);

    const second = await launch(storage);

    expect(second.editor.query.canUndo()).toBe(false);
    expect(second.editor.query.canRedo()).toBe(false);
  });

  it('skips the setup even when it was skipped before', async () => {
    const storage = createMemoryStorage<string>();
    const first = await launch(storage);
    const clock = first.clock;
    play(first.editor, [{ command: { type: 'cancelSetup' } }, ...drawRoom(p(0, 0), p(13, 10.5))]);
    await clock.advance(AUTOSAVE_DELAY_MS);

    const second = await launch(storage);

    expect(second.restored).toBe(true);
    expect(second.editor.query.setup()).toBeNull();
    expect(second.editor.query.roomLabels()).toHaveLength(1);
  });

  it('opens the setup again when it was left unfinished and nothing else changed', async () => {
    const storage = createMemoryStorage<string>();
    const first = await launch(storage);
    const clock = first.clock;
    play(first.editor, propertySetup.slice(0, 4));
    await clock.advance(AUTOSAVE_DELAY_MS);

    const second = await launch(storage);

    expect(second.restored).toBe(false);
    expect(second.editor.query.setup()?.step).toBe('image');
  });

  it('clears out images that the saved project does not use', async () => {
    const storage = createMemoryStorage<string>();
    const first = await launch(storage);
    const clock = first.clock;
    await storage.put('img-1', 'satellite pixels');
    play(first.editor, propertySetup);
    await clock.advance(AUTOSAVE_DELAY_MS);
    // Uploaded during a setup that was never finished.
    await storage.put('img-2', 'abandoned upload');

    await launch(storage);

    expect(await storage.get('img-1')).toBe('satellite pixels');
    expect(await storage.get('img-2')).toBeUndefined();
  });
});

describe('autosave', () => {
  /** In-memory storage that records each project it is asked to save. */
  function recordingStorage() {
    const storage = createMemoryStorage<string>();
    const saves: string[] = [];
    return {
      saves,
      storage: {
        ...storage,
        saveProject: async (project) => {
          saves.push(project.plans.map((plan) => plan.name).join(', '));
          await storage.saveProject(project);
        },
      } satisfies ProjectStorage<string>,
    };
  }

  const rename = (planId: string, name: string): SessionStep => ({
    command: { type: 'renamePlan', planId, name },
  });

  it('saves once, shortly after a burst of changes', async () => {
    const { storage, saves } = recordingStorage();
    const { editor, clock } = await launch(storage);
    const planId = editor.query.activePlan().id;

    play(editor, [rename(planId, 'A'), rename(planId, 'B'), rename(planId, 'C')]);
    await clock.advance(AUTOSAVE_DELAY_MS - 1);
    expect(saves).toEqual([]);

    await clock.advance(1);
    expect(saves).toEqual(['C']);
  });

  it('saves each change made well apart', async () => {
    const { storage, saves } = recordingStorage();
    const { editor, clock } = await launch(storage);
    const planId = editor.query.activePlan().id;

    play(editor, [rename(planId, 'A')]);
    await clock.advance(AUTOSAVE_DELAY_MS);
    play(editor, [rename(planId, 'B')]);
    await clock.advance(AUTOSAVE_DELAY_MS);

    expect(saves).toEqual(['A', 'B']);
  });

  it('saves undo and redo like any other change', async () => {
    const { storage, saves } = recordingStorage();
    const { editor, clock } = await launch(storage);
    const planId = editor.query.activePlan().id;
    play(editor, [rename(planId, 'A')]);
    await clock.advance(AUTOSAVE_DELAY_MS);

    play(editor, ['undo']);
    await clock.advance(AUTOSAVE_DELAY_MS);

    expect(saves).toEqual(['A', 'Today']);
  });

  it('does not save tool changes or a setup in progress', async () => {
    const { storage, saves } = recordingStorage();
    const { editor, clock } = await launch(storage);

    play(editor, [{ selectTool: 'room' }, ...propertySetup.slice(0, 4)]);
    await clock.advance(AUTOSAVE_DELAY_MS);

    expect(saves).toEqual([]);
  });

  it('saves the yard, and an edit to it counts as a change', async () => {
    const { storage, saves } = recordingStorage();
    const { editor, clock } = await launch(storage);

    play(editor, [{ command: { type: 'cancelSetup' } }, ...drawSurface(p(0, 0), p(40, 20), 'surface.lawn')]);
    await clock.advance(AUTOSAVE_DELAY_MS);

    expect(saves).toHaveLength(1);
    const { editor: reloaded } = await openEditor(storage);
    expect(reloaded.query.surfaces().map((s) => s.label)).toEqual(['Lawn · 800 sq ft']);
  });

  it('saves a pending change at once when flushed', async () => {
    const { storage, saves } = recordingStorage();
    const { editor, autosave } = await launch(storage);
    const planId = editor.query.activePlan().id;

    play(editor, [rename(planId, 'A')]);
    await autosave.flush();

    expect(saves).toEqual(['A']);
  });
});

describe('restoring a project saved by an older version', () => {
  it('runs the migrations before opening it', async () => {
    const storage = createMemoryStorage<string>();
    const first = await launch(storage);
    play(first.editor, [{ command: { type: 'cancelSetup' } }, ...drawRoom(p(0, 0), p(13, 10.5))]);
    await first.clock.advance(AUTOSAVE_DELAY_MS);
    // Pretend the app has since moved on a version, which renamed every plan.
    const migrations = {
      currentVersion: SCHEMA_VERSION + 1,
      steps: { [SCHEMA_VERSION]: (project: Record<string, unknown>) => ({ ...project, plans: (project.plans as { name: string }[]).map((plan) => ({ ...plan, name: `${plan.name} (v2)` })) }) },
    };

    const { editor, restored } = await openEditor(storage, { migrations });

    expect(restored).toBe(true);
    expect(editor.query.project().schemaVersion).toBe(SCHEMA_VERSION + 1);
    expect(editor.query.activePlan().name).toBe('Today (v2)');
    expect(editor.query.roomLabels()).toHaveLength(1);
  });
});
