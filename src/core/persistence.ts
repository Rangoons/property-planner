// Autosave and reload (SPEC.md §4.8). The project is saved shortly after
// every change and restored on launch. Undo history is not saved.
import { createEditor, type Editor, type EditorOptions } from './editor';
import { migrateProject, type Migrations } from './migrations';
import type { Project } from './model';
import type { ProjectStorage } from './storage';

/** How long after a change the project is saved. Changes made closer together are saved once. */
export const AUTOSAVE_DELAY_MS = 1000;

export interface OpenedEditor {
  editor: Editor;
  /** Whether a saved project was restored. False on first run. */
  restored: boolean;
}

export interface OpenOptions extends Omit<EditorOptions, 'project'> {
  /** The app's own migrations unless a test passes made-up ones. */
  migrations?: Migrations;
}

/**
 * Starts the editor with the saved project, or a new one if nothing is
 * saved. A project saved by an older version of the app is migrated first.
 */
export async function openEditor<Image>(
  storage: ProjectStorage<Image>,
  { migrations, ...options }: OpenOptions = {},
): Promise<OpenedEditor> {
  const saved = await storage.loadProject();
  const project = saved === undefined ? undefined : migrateProject(saved, migrations);
  // Images from a setup that was never finished are no longer needed.
  const keep = project?.site.imageId ?? null;
  for (const id of await storage.ids()) {
    if (id !== keep) await storage.delete(id);
  }
  return { editor: createEditor({ ...options, project }), restored: project !== undefined };
}

export interface Autosave {
  /** Saves a pending change now, such as when the page is being hidden. */
  flush(): Promise<void>;
  /** Stops watching for changes. A pending change is dropped. */
  stop(): void;
}

/** Schedules a callback. Passed in so the core stays free of host APIs. */
export interface Timer {
  set(callback: () => void, delayMs: number): unknown;
  clear(handle: unknown): void;
}

export interface AutosaveOptions {
  timer: Timer;
  /** Called when a save fails. The next change tries again. */
  onError: (error: unknown) => void;
  delayMs?: number;
}

/**
 * Saves the project a moment after it changes: the first change starts the
 * delay and everything changed before it ends is saved together, so a long
 * burst of edits still saves regularly. Only project changes are saved:
 * tool state, the setup in progress and undo history are not.
 */
export function startAutosave<Image>(
  editor: Editor,
  storage: ProjectStorage<Image>,
  { timer: clock, onError, delayMs = AUTOSAVE_DELAY_MS }: AutosaveOptions,
): Autosave {
  let saved: Project = editor.query.project();
  let timer: unknown;

  const save = async () => {
    timer = undefined;
    const project = editor.query.project();
    if (project === saved) return;
    saved = project;
    try {
      await storage.saveProject(project);
    } catch (error) {
      onError(error);
    }
  };

  const unsubscribe = editor.subscribe(() => {
    if (timer !== undefined || editor.query.project() === saved) return;
    timer = clock.set(() => void save(), delayMs);
  });

  return {
    flush() {
      if (timer === undefined) return Promise.resolve();
      clock.clear(timer);
      return save();
    },
    stop() {
      if (timer !== undefined) clock.clear(timer);
      timer = undefined;
      unsubscribe();
    },
  };
}
