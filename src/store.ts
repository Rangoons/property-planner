import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import type { Command, Editor, Queries, SizeField, ToolEvent, ToolName } from './core/editor';
import type { Id } from './core/model';
import { openEditor, startAutosave } from './core/persistence';
import { createMemoryStorage, type ProjectStorage } from './core/storage';
import { createIndexedDbStorage, requestPersistentStorage } from './storage/indexedDb';

// Zustand is the bridge from the editor core to React. The core owns the
// project, the setup and the tool state; this store only counts changes so components
// re-render.
let editor: Editor;

/** The project and its satellite images, kept in IndexedDB. */
let storage: ProjectStorage<Blob> = createIndexedDbStorage();

const useEditorStore = create<{ version: number }>(() => ({ version: 0 }));

// Images uploaded this session that the project may no longer use.
const uploadedImageIds = new Set<Id>();

/**
 * Restores the saved project, or starts a new one on first run, and saves
 * every change from then on. Call once, before rendering.
 */
export async function startEditor(): Promise<void> {
  const opened = await openEditor(storage).catch((error: unknown) => {
    // Without IndexedDB the app still works, but nothing is kept.
    console.error('Could not open saved data; changes will not be saved', error);
    storage = createMemoryStorage();
    return openEditor(storage);
  });
  editor = opened.editor;
  if (!opened.restored) void requestPersistentStorage().catch(() => {});

  editor.subscribe(() => useEditorStore.setState((s) => ({ version: s.version + 1 })));

  editor.subscribe(() => {
    if (editor.query.setup()) return;
    const keep = editor.query.project().site.imageId;
    for (const id of uploadedImageIds) {
      if (id === keep) continue;
      uploadedImageIds.delete(id);
      void storage.delete(id);
    }
  });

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

/** Puts an uploaded image in storage and returns once it is saved. */
export async function storeImage(id: Id, image: Blob): Promise<void> {
  uploadedImageIds.add(id);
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

export function selectTool(tool: ToolName): void {
  editor.selectTool(tool);
}

export function toolEvent(event: ToolEvent): void {
  editor.toolEvent(event);
}

export function undo(): void {
  editor.undo();
}

export function redo(): void {
  editor.redo();
}

/** Whether a left-button drag on the ground belongs to a drawing tool rather than the camera. */
export function isDrawingToolActive(): boolean {
  return editor.query.activeTool() !== 'select';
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
