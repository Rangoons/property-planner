import { useMemo } from 'react';
import { create } from 'zustand';
import { createEditor, type Command, type Queries } from './core/editor';
import type { Project } from './core/model';

// Zustand is the bridge from the editor core to React. The core owns the
// project; this store only mirrors it so components re-render on change.
const editor = createEditor();

const useEditorStore = create<{ project: Project }>(() => ({
  project: editor.query.project(),
}));

editor.subscribe(() => useEditorStore.setState({ project: editor.query.project() }));

/**
 * Reads editor state through a core query. The query reruns only when the
 * project changes, so it may safely return new objects or arrays.
 */
export function useEditorQuery<T>(select: (query: Queries) => T): T {
  const project = useEditorStore((state) => state.project);
  return useMemo(() => select(editor.query), [project]);
}

export function dispatch(command: Command): void {
  editor.dispatch(command);
}
