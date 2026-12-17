import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import type { ActiveTool, BrushKind, Command, Editor, Mode, Queries, SizeField, ToolEvent, ToolName } from './core/editor';
import type { FenceStyle, Id, SwatchId } from './core/model';
import type { SurfaceKind } from './core/yard';
import { exportStatus, type ExportStatus } from './core/exportReminder';
import { openEditor, startAutosave } from './core/persistence';
import {
  exportProjectFile,
  FILE_EXTENSION,
  importProjectFile,
  ProjectFileError,
  readProjectFile,
  type ImageCodec,
  type ProjectFile,
} from './core/projectFile';
import { createMemoryStorage, type ProjectStorage } from './core/storage';
import { createIndexedDbStorage, requestPersistentStorage } from './storage/indexedDb';

// Zustand is the bridge from the editor core to React. The core owns the
// project, the setup and the tool state; this store only counts changes so components
// re-render.
let editor: Editor;

/** The project and its satellite images, kept in IndexedDB. */
let storage: ProjectStorage<Blob> = createIndexedDbStorage();

const useEditorStore = create<{ version: number }>(() => ({ version: 0 }));

/**
 * Restores the saved project, or starts a new one on first run, and saves
 * every change from then on. Call once, before rendering. Rejects with a
 * ProjectFileError, saving nothing, when the saved project can't be read;
 * call again to retry.
 */
export async function startEditor(): Promise<void> {
  const opened = await openEditor(storage).catch((error: unknown) => {
    // A saved project that can't be read is left alone, and reported to the user.
    if (error instanceof ProjectFileError) throw error;
    // Without IndexedDB the app still works, but nothing is kept.
    console.error('Could not open saved data; changes will not be saved', error);
    storage = createMemoryStorage();
    return openEditor(storage);
  });
  editor = opened.editor;
  if (!opened.restored) void requestPersistentStorage().catch(() => {});
  // The export reminder's week starts on first run.
  if (readSnooze() === undefined) dismissExportReminder();

  editor.subscribe(() => useEditorStore.setState((s) => ({ version: s.version + 1 })));

  // Save a pending change before the page goes away.
  const autosave = startAutosave(editor, storage, {
    timer: {
      set: (callback, delayMs) => setTimeout(callback, delayMs),
      clear: (handle) => clearTimeout(handle as number),
    },
    onError: (error) => console.error('Autosave failed', error),
  });
  const flush = () => void autosave.flush();
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });
}

/**
 * Puts an uploaded image in storage and returns once it is saved. Images the
 * project no longer uses are not deleted during the session, because undo and
 * redo can bring them back; openEditor clears them out at the next launch.
 */
export async function storeImage(id: Id, image: Blob): Promise<void> {
  await storage.put(id, image);
}

/**
 * Reads editor state through a core query. The query reruns only when the
 * editor changes or one of `deps` (the query's other inputs) does, so it may
 * safely return new objects or arrays.
 */
export function useEditorQuery<T>(select: (query: Queries) => T, deps: readonly unknown[] = []): T {
  const version = useEditorStore((state) => state.version);
  return useMemo(() => select(editor.query), [version, ...deps]);
}

/**
 * Whether a global keyboard shortcut should be ignored: while the Property
 * Setup is open, or while the key is going to a text field.
 */
export function shortcutBlocked(event: KeyboardEvent): boolean {
  if (editor.query.setup()) return true;
  const target = event.target as HTMLElement | null;
  return !!target?.closest('input, textarea, select, [contenteditable="true"]');
}

export function dispatch(command: Command): void {
  editor.dispatch(command);
}

export function typeValue(text: string): void {
  editor.typeValue(text);
}

export function typeSize(field: SizeField, text: string): void {
  editor.typeSize(field, text);
}

export function commitSize(): void {
  editor.commitSize();
}

export function cancelSize(): void {
  editor.cancelSize();
}

/** Whether a left-button drag is moving a wall rather than the camera. */
export function isDraggingWall(): boolean {
  return editor.query.isDraggingWall();
}

export function setMode(mode: Mode): void {
  editor.setMode(mode);
}

export function selectTool(tool: ToolName): void {
  editor.selectTool(tool);
}

export function toolEvent(event: ToolEvent): void {
  editor.toolEvent(event);
}

export function pickItem(catalogId: string): void {
  editor.pickItem(catalogId);
}

export function rotate(byDeg: number): void {
  editor.rotate(byDeg);
}

/** Whether a door, window or opening is being placed or dragged. */
export function isMovingOpening(): boolean {
  return editor.query.isMovingOpening();
}

/** Whether an item is being dragged. */
export function isDraggingItem(): boolean {
  return editor.query.isDraggingItem();
}

export function undo(): void {
  editor.undo();
}

export function redo(): void {
  editor.redo();
}

/** How high the current level's floor is off the ground, in feet, for the camera. */
export function currentElevation(): number {
  const current = editor.query.currentLevel().id;
  return editor.query.levelStack().find((l) => l.id === current)?.elevation ?? 0;
}

/** Whether a tool draws or places by dragging on the ground, rather than acting on clicks. */
export function isDrawingTool(tool: ActiveTool): boolean {
  return tool === 'room' || tool === 'wall' || tool === 'deck' || tool === 'steps' || tool === 'surface' || tool === 'fence' || tool === 'terrain' || tool === 'place';
}

/** Whether a shape, path or fence is being clicked out point by point. */
function drawingPoints(): boolean {
  const kind = editor.query.surfaceToolPreview()?.kind;
  return kind === 'shape' || kind === 'path' || editor.query.fenceToolPreview() !== null;
}

/**
 * Escape: drops a shape, path or fence being drawn point by point, otherwise
 * puts the tool down and goes back to Select.
 */
export function pressEscape(): void {
  if (drawingPoints()) editor.cancelSize();
  else editor.selectTool('select');
}

/** Enter: closes a shape, or finishes a path or fence, being drawn point by point. Returns whether there was one, so the key is only taken then. */
export function pressEnter(): boolean {
  if (!drawingPoints()) return false;
  editor.commitSize();
  return true;
}

/** Whether Shift locks the active tool's edges to 45° steps, so a Shift-press draws rather than orbits the camera. */
export function usesShiftLock(): boolean {
  return editor.query.activeTool() === 'surface' || editor.query.activeTool() === 'fence';
}

/** Whether a left-button drag on the ground belongs to a tool (drawing or placing) rather than the camera. */
export function isDrawingToolActive(): boolean {
  return isDrawingTool(editor.query.activeTool());
}

export function pickFenceStyle(style: FenceStyle): void {
  editor.pickFenceStyle(style);
}

export function pickSwatch(swatchId: SwatchId): void {
  editor.pickSwatch(swatchId);
}

export function setSurfaceKind(kind: SurfaceKind): void {
  editor.setSurfaceKind(kind);
}

export function setPathWidth(feet: number): void {
  editor.setPathWidth(feet);
}

export function setJustThisWall(on: boolean): void {
  editor.setJustThisWall(on);
}

export function setTerrainBrush(brush: BrushKind): void {
  editor.setTerrainBrush(brush);
}

export function setBrushSize(feet: number): void {
  editor.setBrushSize(feet);
}

export function setSatelliteShown(on: boolean): void {
  editor.setSatelliteShown(on);
}

/** An object URL for an image in the store, or null while it loads. */
export function useImageUrl(imageId: Id | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    setUrl(null);
    if (!imageId) return;
    let cancelled = false;
    let objectUrl: string | undefined;
    void storage.get(imageId).then((blob) => {
      if (cancelled || !blob) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [imageId]);
  return url;
}

/** Images go into a project file as data URLs. */
const blobCodec: ImageCodec<Blob> = {
  encode: (blob) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    }),
  decode: async (dataUrl) => {
    const match = /^data:([^;,]*);base64,(.*)$/s.exec(dataUrl);
    if (!match) throw new Error('Not a base64 data URL');
    const bytes = Uint8Array.from(atob(match[2] ?? ''), (c) => c.charCodeAt(0));
    return new Blob([bytes], { type: match[1] ?? '' });
  },
};

/** Downloads the whole project as a `.homeplan` file. */
export async function exportProject(): Promise<void> {
  const text = await exportProjectFile(editor, storage, blobCodec, new Date());
  const name = editor.query.project().name.replace(/[^\w\- ]+/g, '').trim() || 'project';
  const date = new Date().toISOString().slice(0, 10);
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name} ${date}${FILE_EXTENSION}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Reads a `.homeplan` file, ready to import. Rejects with a message for the
 * user when the file can't be opened; nothing is changed until importProject.
 */
export async function readImportFile(file: File): Promise<ProjectFile<Blob>> {
  try {
    return await readProjectFile(await file.text(), blobCodec);
  } catch (error) {
    if (error instanceof ProjectFileError) throw error;
    console.error('Could not read project file', error);
    throw new ProjectFileError('This file could not be opened.');
  }
}

/** Replaces the current project with one read from a file. */
export async function importProject(file: ProjectFile<Blob>): Promise<void> {
  await importProjectFile(editor, storage, file);
}

// When the export reminder was last dismissed (or the app first ran). View
// state, kept on this device only.
const SNOOZE_KEY = 'property-planner.exportReminderSnoozedAt';

function readSnooze(): string | undefined {
  try {
    return localStorage.getItem(SNOOZE_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

function writeSnooze(at: string): void {
  try {
    localStorage.setItem(SNOOZE_KEY, at);
  } catch {
    // Without localStorage the reminder simply comes back next time.
  }
}

const useSnoozeStore = create<{ snoozedAt: string | undefined }>(() => ({ snoozedAt: readSnooze() }));

/** The menu's "Last exported" line and whether the reminder is due. */
export function useExportStatus(): ExportStatus {
  const snoozedAt = useSnoozeStore((state) => state.snoozedAt);
  return useEditorQuery((q) => exportStatus(q.project(), new Date(), snoozedAt), [snoozedAt]);
}

/** Hides the export reminder for another week. */
export function dismissExportReminder(): void {
  const now = new Date().toISOString();
  writeSnooze(now);
  useSnoozeStore.setState({ snoozedAt: now });
}
