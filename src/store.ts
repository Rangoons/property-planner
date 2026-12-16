import { useMemo } from 'react';
import { create } from 'zustand';
import { createEditor, type Command, type Queries, type ToolEvent, type ToolName } from './core/editor';

// Zustand is the bridge from the editor core to React. The core owns the
// project and the tool state; this store only counts changes so components
// re-render when the core says something changed.
const editor = createEditor();

const useEditorStore = create<{ version: number }>(() => ({ version: 0 }));

editor.subscribe(() => useEditorStore.setState((state) => ({ version: state.version + 1 })));

/**
 * Reads editor state through a core query. The query reruns only when the
 * core changes, so it may safely return new objects or arrays.
 */
export function useEditorQuery<T>(select: (query: Queries) => T): T {
  const version = useEditorStore((state) => state.version);
  return useMemo(() => select(editor.query), [version]);
}

export function dispatch(command: Command): void {
  editor.dispatch(command);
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
