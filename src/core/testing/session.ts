import {
  createEditor,
  type BrushKind,
  type Command,
  type Editor,
  modeOfItem,
  modeOfSwatch,
  modeOfTool,
  type HitTarget,
  type Mode,
  type Queries,
  type SizeField,
  type ToolEvent,
  type ToolName,
} from '../editor';
import type { FenceStyle, Vec2 } from '../model';
import type { SurfaceKind } from '../yard';

/** One thing the user does, in the order they do it. */
export type SessionStep =
  | { tool: ToolEvent }
  /** Clicking a tab in the bottom panel. */
  | { mode: Mode }
  /** Choosing a brush for the Terrain tool, in the Yard tab. */
  | { terrainBrush: BrushKind }
  /** Dragging the brush size slider (feet across). */
  | { brushSize: number }
  | { selectTool: ToolName }
  | { typed: string }
  | { pickSwatch: string }
  /** Picking a fence style in the Yard tab, which switches to the Fence tool. */
  | { pickFenceStyle: FenceStyle }
  /** The Surface tool's shape or path option. */
  | { surfaceKind: SurfaceKind }
  /** The width, in feet, of the paths the Surface tool draws. */
  | { pathWidth: number }
  | { justThisWall: boolean }
  /** The view button that switches the satellite image on or off. */
  | { satelliteShown: boolean }
  /** Typing into a size field in the side panel. */
  | { size: SizeField; typed: string }
  /** Enter in a size field: keeps the size. */
  | 'enter'
  /** Escape in a size field: puts things back. */
  | 'escape'
  | { command: Command }
  | { pickItem: string }
  | { rotate: number }
  | 'undo'
  | 'redo';

/** Deterministic ids, so tests read the same on every run. */
export function sequentialIds() {
  let n = 0;
  return () => `id-${++n}`;
}

/**
 * Opens the tab a tool or item is chosen in before choosing it, like a user
 * clicking the tab first. Tests that need the wrong tab call the editor.
 */
function openTabFor(editor: Editor, mode: Mode | null): void {
  if (mode && editor.query.mode() !== mode) editor.setMode(mode);
}

function playStep(editor: Editor, step: SessionStep): void {
  if (step === 'undo') editor.undo();
  else if (step === 'redo') editor.redo();
  else if (step === 'enter') editor.commitSize();
  else if (step === 'escape') editor.cancelSize();
  else if ('size' in step) editor.typeSize(step.size, step.typed);
  else if ('tool' in step) editor.toolEvent(step.tool);
  else if ('mode' in step) editor.setMode(step.mode);
  else if ('terrainBrush' in step) {
    openTabFor(editor, 'yard');
    editor.setTerrainBrush(step.terrainBrush);
  }
  else if ('brushSize' in step) editor.setBrushSize(step.brushSize);
  else if ('selectTool' in step) {
    openTabFor(editor, modeOfTool(step.selectTool));
    editor.selectTool(step.selectTool);
  }
  else if ('surfaceKind' in step) editor.setSurfaceKind(step.surfaceKind);
  else if ('pathWidth' in step) editor.setPathWidth(step.pathWidth);
  else if ('typed' in step) editor.typeValue(step.typed);
  else if ('pickSwatch' in step) {
    openTabFor(editor, modeOfSwatch(step.pickSwatch));
    editor.pickSwatch(step.pickSwatch);
  }
  else if ('pickFenceStyle' in step) {
    openTabFor(editor, 'yard');
    editor.pickFenceStyle(step.pickFenceStyle);
  }
  else if ('justThisWall' in step) editor.setJustThisWall(step.justThisWall);
  else if ('pickItem' in step) {
    openTabFor(editor, modeOfItem(step.pickItem));
    editor.pickItem(step.pickItem);
  }
  else if ('satelliteShown' in step) editor.setSatelliteShown(step.satelliteShown);
  else if ('rotate' in step) editor.rotate(step.rotate);
  else editor.dispatch(step.command);
}

/** Pressing at `from`, moving through `via`, and releasing at `to`. */
export function drag(from: Vec2, to: Vec2, ...via: Vec2[]): SessionStep[] {
  return [
    { tool: { type: 'pointerDown', point: from } },
    ...via.map((point): SessionStep => ({ tool: { type: 'pointerMove', point } })),
    { tool: { type: 'pointerMove', point: to } },
    { tool: { type: 'pointerUp', point: to } },
  ];
}

/** Clicking something in the 3D view, optionally holding the accent-wall key. */
export function click(target: HitTarget, { modifier = false } = {}): SessionStep {
  return { tool: { type: 'click', target, ...(modifier ? { modifier } : {}) } };
}

/** Pressing, moving and releasing at `point`: one click on the ground, holding Shift if asked. */
export function clickGround(point: Vec2, { shift = false } = {}): SessionStep[] {
  const held = shift ? { shift } : {};
  return [
    { tool: { type: 'pointerMove', point, ...held } },
    { tool: { type: 'pointerDown', point, ...held } },
    { tool: { type: 'pointerUp', point, ...held } },
  ];
}

/** Picking the Room tool and dragging out one rectangle. */
export function drawRoom(from: Vec2, to: Vec2): SessionStep[] {
  return [{ selectTool: 'room' }, ...drag(from, to)];
}

/** Picking the Wall tool and dragging out one wall. */
export function drawWall(from: Vec2, to: Vec2): SessionStep[] {
  return [{ selectTool: 'wall' }, ...drag(from, to)];
}

/** Picking the Deck tool (in Build) and dragging out one rectangle, snapped to the 6" grid. */
export function drawDeck(from: Vec2, to: Vec2): SessionStep[] {
  return [{ selectTool: 'deck' }, ...drag(from, to)];
}

/** Clicking one rectangle of a deck with the Select tool. */
export function selectDeck(deckId: string, rectId: string): SessionStep[] {
  return [{ selectTool: 'select' }, click({ kind: 'deck', deckId, rectId })];
}

/** Clicking one outline edge (its railing) of a deck with the Select tool. */
export function selectDeckEdge(deckId: string, edgeId: string): SessionStep[] {
  return [{ selectTool: 'select' }, click({ kind: 'deckEdge', deckId, edgeId })];
}

/** Selecting a deck edge and switching its railing on or off, as the side panel's button does. */
export function setEdgeRailing(deckId: string, edgeId: string, on: boolean): SessionStep[] {
  return [...selectDeckEdge(deckId, edgeId), { command: { type: 'setDeckEdgeRailing', deckId, edgeId, on } }];
}

/** Picking a swatch under Floors and clicking one rectangle of a deck with the Floors tool. */
export function paintDeck(swatch: string, deckId: string, rectId: string): SessionStep[] {
  return [{ pickSwatch: swatch }, click({ kind: 'deck', deckId, rectId })];
}

/** Picking a swatch under Floors and clicking a deck's railing (one of its edges) with the Floors tool. */
export function paintRailing(swatch: string, deckId: string, edgeId: string): SessionStep[] {
  return [{ pickSwatch: swatch }, click({ kind: 'deckEdge', deckId, edgeId })];
}

/** Grabbing a deck rectangle at `from` with the Select tool and dropping it with the pointer at `to`: the whole deck slides. */
export function dragDeck(deckId: string, rectId: string, from: Vec2, to: Vec2): SessionStep[] {
  return [
    { selectTool: 'select' },
    { tool: { type: 'pointerDown', point: from, target: { kind: 'deck', deckId, rectId } } },
    { tool: { type: 'pointerMove', point: to } },
    { tool: { type: 'pointerUp', point: to } },
  ];
}

/** Picking the Steps tool (in Build) and clicking on a deck edge, where the steps go. */
export function placeSteps(at: Vec2): SessionStep[] {
  return [{ selectTool: 'steps' }, ...clickGround(at)];
}

/** Clicking a deck's steps with the Select tool. */
export function selectSteps(deckId: string, stepsId: string): SessionStep[] {
  return [{ selectTool: 'select' }, click({ kind: 'deckSteps', deckId, stepsId })];
}

/** Grabbing a deck's steps at `from` with the Select tool and dropping them with the pointer at `to`: they slide along their edge. */
export function dragSteps(deckId: string, stepsId: string, from: Vec2, to: Vec2): SessionStep[] {
  return [
    { selectTool: 'select' },
    { tool: { type: 'pointerDown', point: from, target: { kind: 'deckSteps', deckId, stepsId } } },
    { tool: { type: 'pointerMove', point: to } },
    { tool: { type: 'pointerUp', point: to } },
  ];
}

/**
 * Opening the Yard tab, picking a material (or keeping the one already
 * picked) and dragging out one rectangle surface.
 */
export function drawSurface(from: Vec2, to: Vec2, material?: string): SessionStep[] {
  return [material ? { pickSwatch: material } : { selectTool: 'surface' }, { surfaceKind: 'shape' }, ...drag(from, to)];
}

/**
 * Opening the Yard tab, picking a material (or keeping the one already
 * picked) and clicking out a shape corner by corner. The shape is closed by
 * clicking the first corner again (`close: 'click'`, the default) or with
 * Enter (`'enter'`); `false` leaves it open.
 */
export function drawShape(corners: Vec2[], { material, close = 'click' }: { material?: string; close?: 'click' | 'enter' | false } = {}): SessionStep[] {
  return [
    material ? { pickSwatch: material } : { selectTool: 'surface' },
    { surfaceKind: 'shape' },
    ...corners.flatMap((corner) => clickGround(corner)),
    ...(close === 'click' && corners[0] ? clickGround(corners[0]) : []),
    ...(close === 'enter' ? ['enter' as const] : []),
  ];
}

/**
 * Opening the Yard tab, picking a fence style (or keeping the one already
 * picked) and clicking out a fence point by point. It ends open with Enter
 * (`end: 'enter'`, the default), or closes into a loop by clicking its first
 * point again (`'close'`); `false` leaves it being drawn.
 */
export function drawFence(points: Vec2[], { style, end = 'enter' }: { style?: FenceStyle; end?: 'enter' | 'close' | false } = {}): SessionStep[] {
  return [
    style ? { pickFenceStyle: style } : { selectTool: 'fence' },
    ...points.flatMap((point) => clickGround(point)),
    ...(end === 'close' && points[0] ? clickGround(points[0]) : []),
    ...(end === 'enter' ? ['enter' as const] : []),
  ];
}

/** In the Yard tab, clicking a run of a fence with the Select tool. */
export function selectFence(fenceId: string, segment = 0): SessionStep[] {
  return [{ mode: 'yard' }, click({ kind: 'fence', fenceId, segment })];
}

/** In the Yard tab, grabbing the post at a fence point with the Select tool and dropping it with the pointer at `to`. */
export function dragFencePoint(fenceId: string, index: number, from: Vec2, to: Vec2): SessionStep[] {
  return [
    { mode: 'yard' },
    { tool: { type: 'pointerDown', point: from, target: { kind: 'fencePoint', fenceId, index } } },
    { tool: { type: 'pointerMove', point: to } },
    { tool: { type: 'pointerUp', point: to } },
  ];
}

/** In the Yard tab, clicking a gate or gap in a fence with the Select tool. */
export function selectFenceOpening(fenceId: string, openingId: string): SessionStep[] {
  return [{ mode: 'yard' }, click({ kind: 'fenceOpening', fenceId, openingId })];
}

/** In the Yard tab, grabbing a gate or gap with the Select tool at `from` and dropping it with the pointer at `to`. */
export function dragFenceOpening(fenceId: string, openingId: string, from: Vec2, to: Vec2): SessionStep[] {
  return [
    { mode: 'yard' },
    { tool: { type: 'pointerDown', point: from, target: { kind: 'fenceOpening', fenceId, openingId } } },
    { tool: { type: 'pointerMove', point: to } },
    { tool: { type: 'pointerUp', point: to } },
  ];
}

/**
 * Opening the Yard tab, choosing the Surface tool's path option and a width
 * and material if given (else keeping those already chosen), and clicking out
 * a centerline. The path is finished by clicking its last point again
 * (`finish: 'click'`, the default) or with Enter (`'enter'`); `false` leaves
 * it open.
 */
export function drawPath(
  points: Vec2[],
  { width, material, finish = 'click' }: { width?: number; material?: string; finish?: 'click' | 'enter' | false } = {},
): SessionStep[] {
  const last = points[points.length - 1];
  return [
    material ? { pickSwatch: material } : { selectTool: 'surface' },
    { surfaceKind: 'path' },
    ...(width === undefined ? [] : [{ pathWidth: width }]),
    ...points.flatMap((point) => clickGround(point)),
    ...(finish === 'click' && last ? clickGround(last) : []),
    ...(finish === 'enter' ? ['enter' as const] : []),
  ];
}

/** In the Yard tab, clicking a surface with the Select tool. */
export function selectSurface(surfaceId: string): SessionStep[] {
  return [{ mode: 'yard' }, click({ kind: 'surface', surfaceId })];
}

/** In the Yard tab, grabbing a surface at `from` with the Select tool and dropping it with the pointer at `to`. */
export function dragSurface(surfaceId: string, from: Vec2, to: Vec2): SessionStep[] {
  return [
    { mode: 'yard' },
    { tool: { type: 'pointerDown', point: from, target: { kind: 'surface', surfaceId } } },
    { tool: { type: 'pointerMove', point: to } },
    { tool: { type: 'pointerUp', point: to } },
  ];
}

/**
 * Opening the Yard tab, choosing the Terrain tool with a brush and size, and
 * sculpting one stroke: pressing at the first point, moving through the
 * rest, and releasing at the last.
 */
export function brushTerrain(brush: BrushKind, size: number, path: Vec2[]): SessionStep[] {
  const [first, ...rest] = path;
  if (!first) return [];
  const last = rest[rest.length - 1] ?? first;
  return [
    { selectTool: 'terrain' },
    { terrainBrush: brush },
    { brushSize: size },
    { tool: { type: 'pointerDown', point: first } },
    ...rest.map((point): SessionStep => ({ tool: { type: 'pointerMove', point } })),
    { tool: { type: 'pointerUp', point: last } },
  ];
}

/** In the Yard tab, clicking a tree or raised bed with the Select tool. */
export function selectYardItem(itemId: string): SessionStep[] {
  return [{ mode: 'yard' }, click({ kind: 'yardItem', itemId })];
}

/** In the Yard tab, grabbing a tree or raised bed at `from` with the Select tool and dropping it with the pointer at `to`. */
export function dragYardItem(itemId: string, from: Vec2, to: Vec2): SessionStep[] {
  return [
    { mode: 'yard' },
    { tool: { type: 'pointerDown', point: from, target: { kind: 'yardItem', itemId } } },
    { tool: { type: 'pointerMove', point: to } },
    { tool: { type: 'pointerUp', point: to } },
  ];
}

/** Picking a catalog item (a yard item too: its tab opens first) and dragging it in to drop at `at`. */
export function placeItem(catalogId: string, at: Vec2): SessionStep[] {
  return [
    { pickItem: catalogId },
    { tool: { type: 'pointerMove', point: at } },
    { tool: { type: 'pointerUp', point: at } },
  ];
}

/** Plays the steps against an editor the test already has. */
export function play(editor: Editor, steps: SessionStep[]): void {
  for (const step of steps) playStep(editor, step);
}

/**
 * Plays a scripted user session against a fresh editor core and returns
 * the core's queries for checking the result.
 */
export function playSession(steps: SessionStep[]): Queries {
  const editor = createEditor({ newId: sequentialIds() });
  play(editor, steps);
  return editor.query;
}
