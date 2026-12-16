import { createEditor, type Command, type Editor, type Queries, type ToolEvent } from '../editor';

/** One thing the user does, in the order they do it. */
export type SessionStep =
  | { tool: ToolEvent }
  | { typed: string }
  | { command: Command };

/** Deterministic ids, so tests read the same on every run. */
function sequentialIds() {
  let n = 0;
  return () => `id-${++n}`;
}

function playStep(editor: Editor, step: SessionStep): void {
  if ('tool' in step) editor.toolEvent(step.tool);
  else if ('typed' in step) editor.typeValue(step.typed);
  else editor.dispatch(step.command);
}

/**
 * Plays a scripted user session against a fresh editor core and returns
 * the core's queries for checking the result.
 */
export function playSession(steps: SessionStep[]): Queries {
  const editor = createEditor({ newId: sequentialIds() });
  for (const step of steps) playStep(editor, step);
  return editor.query;
}
