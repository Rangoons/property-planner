import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import { createEditor, type Command, type Queries, type ToolEvent, type ToolName } from './core/editor';
import { createMemoryImageStore } from './core/imageStore';
import type { Id } from './core/model';

// Zustand is the bridge from the editor core to React. The core owns the
// project, the setup and the tool state; this store only counts changes so components
// re-render.
const editor = createEditor();

/** Satellite images by id. In memory until autosave makes it persistent. */
export const imageStore = createMemoryImageStore<Blob>();

const useEditorStore = create<{ version: number }>(() => ({ version: 0 }));

editor.subscribe(() => useEditorStore.setState((s) => ({ version: s.version + 1 })));

// Images uploaded this session that the project may no longer use.
const uploadedImageIds = new Set<Id>();

editor.subscribe(() => {
  if (editor.query.setup()) return;
  const keep = editor.query.project().site.imageId;
  for (const id of uploadedImageIds) {
    if (id === keep) continue;
    uploadedImageIds.delete(id);
    void imageStore.delete(id);
  }
});

/** Puts an uploaded image in the store and returns its id. */
export async function storeImage(id: Id, image: Blob): Promise<void> {
  uploadedImageIds.add(id);
  await imageStore.put(id, image);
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
    void imageStore.get(imageId).then((blob) => {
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
