import { nanoid } from 'nanoid';
import type { Id, Level, Plan, Project, Vec2 } from './model';
import { DEFAULT_WALL_THICKNESS, newProject, type IdGenerator } from './project';
import { formatLength, snapToGrid } from './units';
import { roomLabels, syncRooms, type RoomLabel } from './rooms';
import { addRectangleWalls, wallSolids, type WallSolid } from './walls';

/** A pointer action from the shell, already turned into plan coordinates (feet). */
export type ToolEvent =
  | { type: 'pointerDown'; point: Vec2 }
  | { type: 'pointerMove'; point: Vec2 }
  | { type: 'pointerUp'; point: Vec2 };

/** The tools in the bottom panel. `select` is the default. */
export type ToolName = 'select' | 'room';

/** The rectangle being dragged out with the Room tool. */
export interface RoomToolPreview {
  /** Opposite corners, on wall centerlines. */
  from: Vec2;
  to: Vec2;
  /** Inside measurements, from wall face to wall face. */
  width: number;
  length: number;
  /** e.g. `12' 6" × 10'` */
  label: string;
}

/** Every change to the project goes through a command. */
export type Command =
  | { type: 'renamePlan'; planId: Id; name: string }
  /** Four walls around a rectangle; `from` and `to` are opposite corners on the wall centerlines. */
  | { type: 'addRoom'; levelId: Id; from: Vec2; to: Vec2 };

export interface Queries {
  project(): Readonly<Project>;
  plans(): readonly Plan[];
  activePlan(): Readonly<Plan>;
  levels(): readonly Level[];
  groundLevel(): Readonly<Level>;
  activeTool(): ToolName;
  roomToolPreview(): RoomToolPreview | null;
  /** Boxes to draw for the walls of a level (the ground level by default). */
  wallSolids(levelId?: Id): WallSolid[];
  /** Name and area labels for the rooms of a level (the ground level by default). */
  roomLabels(levelId?: Id): RoomLabel[];
  canUndo(): boolean;
  canRedo(): boolean;
}

export interface Editor {
  readonly query: Queries;
  dispatch(command: Command): void;
  selectTool(tool: ToolName): void;
  toolEvent(event: ToolEvent): void;
  /** A size or value typed by the user, such as `12' 6"`. */
  typeValue(text: string): void;
  /** Called after every change. Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
  undo(): void;
  redo(): void;
}

/** How many changes can be undone. */
export const HISTORY_LIMIT = 200;

export interface EditorOptions {
  project?: Project;
  newId?: IdGenerator;
}

export function createEditor(options: EditorOptions = {}): Editor {
  const newId = options.newId ?? nanoid;
  let project: Project = options.project ?? newProject(newId);
  const listeners = new Set<() => void>();
  let activeTool: ToolName = 'select';
  let drag: { from: Vec2; to: Vec2 } | null = null;

  const notify = () => {
    for (const listener of listeners) listener();
  };

  // Undo history: whole-project snapshots. Edits never mutate a project,
  // so each snapshot shares everything that didn't change.
  let past: Project[] = [];
  let future: Project[] = [];

  /** Records a change for undo. Returns whether anything changed. */
  const commit = (next: Project): boolean => {
    if (next === project) return false;
    past = [...past.slice(-(HISTORY_LIMIT - 1)), project];
    future = [];
    project = next;
    return true;
  };

  const run = (command: Command): boolean => commit(applyCommand(project, command, newId));

  const activePlan = (): Plan => {
    const plan = project.plans.find((p) => p.id === project.activePlanId);
    if (!plan) throw new Error(`Active plan ${project.activePlanId} not found`);
    return plan;
  };

  const levelById = (levelId: Id | undefined): Level => {
    if (levelId === undefined) return query.groundLevel();
    const level = activePlan().levels.find((l) => l.id === levelId);
    if (!level) throw new Error(`Level ${levelId} not found`);
    return level;
  };

  const query: Queries = {
    project: () => project,
    plans: () => project.plans,
    activePlan,
    levels: () => activePlan().levels,
    groundLevel: () => {
      const plan = activePlan();
      const level = plan.levels.find((l) => l.id === plan.groundLevelId);
      if (!level) throw new Error(`Ground level ${plan.groundLevelId} not found`);
      return level;
    },
    activeTool: () => activeTool,
    roomToolPreview: () => (drag ? roomPreview(drag.from, drag.to) : null),
    wallSolids: (levelId) => wallSolids(levelById(levelId)),
    roomLabels: (levelId) => roomLabels(levelById(levelId)),
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
  };

  const toolEvent = (event: ToolEvent) => {
    if (activeTool !== 'room') return;
    const point = snapToGrid(event.point);
    switch (event.type) {
      case 'pointerDown':
        drag = { from: point, to: point };
        break;
      case 'pointerMove':
        if (!drag) return;
        if (drag.to.x === point.x && drag.to.y === point.y) return;
        drag = { ...drag, to: point };
        break;
      case 'pointerUp': {
        if (!drag) return;
        const { from } = drag;
        drag = null;
        run({ type: 'addRoom', levelId: query.groundLevel().id, from, to: point });
        break;
      }
    }
    notify();
  };

  return {
    query,
    dispatch(command) {
      if (run(command)) notify();
    },
    selectTool(tool) {
      if (tool === activeTool) return;
      activeTool = tool;
      drag = null;
      notify();
    },
    toolEvent,
    typeValue: () => {},
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    undo() {
      const previous = past.at(-1);
      if (!previous) return;
      past = past.slice(0, -1);
      future = [project, ...future];
      project = previous;
      drag = null;
      notify();
    },
    redo() {
      const next = future[0];
      if (!next) return;
      future = future.slice(1);
      past = [...past, project];
      project = next;
      drag = null;
      notify();
    },
  };
}

/** Returns the next project, or the same object when nothing changes. */
function applyCommand(project: Project, command: Command, newId: IdGenerator): Project {
  switch (command.type) {
    case 'renamePlan': {
      const name = command.name.trim();
      if (!name) return project;
      return {
        ...project,
        plans: project.plans.map((p) => (p.id === command.planId ? { ...p, name } : p)),
      };
    }
    case 'addRoom': {
      const { from, to } = command;
      const tooSmall = (a: number, b: number) => Math.abs(b - a) <= DEFAULT_WALL_THICKNESS;
      if (tooSmall(from.x, to.x) || tooSmall(from.y, to.y)) return project;
      return editWalls(project, command.levelId, newId, (level) => addRectangleWalls(level, from, to, newId));
    }
  }
}

function roomPreview(from: Vec2, to: Vec2): RoomToolPreview {
  const inside = (a: number, b: number) => Math.max(0, Math.abs(b - a) - DEFAULT_WALL_THICKNESS);
  const width = inside(from.x, to.x);
  const length = inside(from.y, to.y);
  return { from, to, width, length, label: `${formatLength(width)} × ${formatLength(length)}` };
}

/** Changes a level's walls, then finds its rooms again. */
function editWalls(project: Project, levelId: Id, newId: IdGenerator, edit: (level: Level) => Level): Project {
  return {
    ...project,
    plans: project.plans.map((plan) => {
      if (!plan.levels.some((l) => l.id === levelId)) return plan;
      const otherRoomNames = plan.levels.filter((l) => l.id !== levelId).flatMap((l) => l.rooms.map((r) => r.name));
      return {
        ...plan,
        levels: plan.levels.map((level) =>
          level.id === levelId ? syncRooms(level, edit(level), newId, otherRoomNames) : level,
        ),
      };
    }),
  };
}
