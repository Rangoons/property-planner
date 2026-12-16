import { nanoid } from 'nanoid';
import type { Id, Level, Plan, Project, Vec2 } from './model';
import { DEFAULT_WALL_THICKNESS, newProject, type IdGenerator } from './project';
import {
  chooseImage,
  currentStep,
  feetPerPixel,
  finishSetup,
  normalizeDegrees,
  parsePlainFeet,
  placeScalePoint,
  startSetup,
  stepIsDone,
  type SetupState,
  type SetupStep,
} from './setup';
import { formatLength, snapToGrid } from './units';
import { cutawayWalls, roomLabels, syncRooms, type RoomLabel } from './rooms';
import { addRectangleWalls, addWall, snapWallPoint, wallSolids, type WallSolid } from './walls';

/** A pointer action from the shell, already turned into plan coordinates (feet). */
export type ToolEvent =
  | { type: 'pointerDown'; point: Vec2 }
  | { type: 'pointerMove'; point: Vec2 }
  | { type: 'pointerUp'; point: Vec2 };

/** The tools in the bottom panel. `select` is the default. */
export type ToolName = 'select' | 'room' | 'wall';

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

/** The wall being dragged out with the Wall tool. */
export interface WallToolPreview {
  /** The wall's ends, on its centerline, after snapping. */
  from: Vec2;
  to: Vec2;
  /** Centerline length, corner to corner. */
  length: number;
  /** e.g. `12' 6"` */
  label: string;
}

/** Every change to the project goes through a command. */
export type Command =
  | { type: 'renamePlan'; planId: Id; name: string }
  /** Four walls around a rectangle; `from` and `to` are opposite corners on the wall centerlines. */
  | { type: 'addRoom'; levelId: Id; from: Vec2; to: Vec2 }
  /** One wall between two points on the plan. */
  | { type: 'addWall'; levelId: Id; from: Vec2; to: Vec2 }
  /** Runs the property setup again, to replace or realign the image. */
  | { type: 'openSetup' }
  | { type: 'cancelSetup' }
  // Property setup. Image points are in image pixels.
  | { type: 'setupImage'; imageId: Id; width: number; height: number }
  | { type: 'placeScalePoint'; point: Vec2 }
  | { type: 'setSetupRotation'; rotationDeg: number }
  | { type: 'setSetupPlanName'; name: string }
  /** Moves to the next step, or finishes on the last one. */
  | { type: 'setupNext' }
  | { type: 'setupBack' };

/** The satellite image as it lies on the ground. Lengths in feet. */
export interface GroundImage {
  imageId: Id;
  /** The image's center in plan coordinates. */
  center: Vec2;
  widthFeet: number;
  heightFeet: number;
  /** Clockwise as seen from above. */
  rotationDeg: number;
}

/** What the property setup shows, while it is open. */
export interface SetupView extends Readonly<SetupState> {
  step: SetupStep;
  feetPerPixel: number | null;
  canGoBack: boolean;
  canGoNext: boolean;
  isLastStep: boolean;
}

export interface Queries {
  project(): Readonly<Project>;
  plans(): readonly Plan[];
  activePlan(): Readonly<Plan>;
  levels(): readonly Level[];
  groundLevel(): Readonly<Level>;
  /** The property setup, or null when it is closed. */
  setup(): SetupView | null;
  /** The satellite image on the ground, or null before the setup is done. */
  groundImage(): GroundImage | null;
  activeTool(): ToolName;
  roomToolPreview(): RoomToolPreview | null;
  wallToolPreview(): WallToolPreview | null;
  /** Boxes to draw for the walls of a level (the ground level by default). */
  wallSolids(levelId?: Id): WallSolid[];
  /** Name and area labels for the rooms of a level (the ground level by default). */
  roomLabels(levelId?: Id): RoomLabel[];
  /**
   * The walls of a level (the ground level by default) that cutaway mode
   * drops to stubs when the camera looks along `facing`: those on the
   * camera's side of a room they border.
   */
  cutawayWalls(facing: Vec2, levelId?: Id): Id[];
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
  /** Records when the project was last exported. Not an undoable change. */
  markExported(at: string): void;
  /**
   * Swaps in a whole project, such as one imported from a file. Like
   * reopening the app: the setup closes and the undo history is cleared.
   */
  replaceProject(project: Project): void;
}

/** Shorter drags than this make no wall. */
export const MIN_WALL_LENGTH = 0.5;

/** How many changes can be undone. */
export const HISTORY_LIMIT = 200;

export interface EditorOptions {
  /** A saved project to restore. Without one, the editor starts a new project. */
  project?: Project;
  newId?: IdGenerator;
}

interface State {
  project: Project;
  setup: SetupState | null;
}

export function createEditor(options: EditorOptions = {}): Editor {
  const newId = options.newId ?? nanoid;
  let state: State = {
    project: options.project ?? newProject(newId),
    // A new project opens the first-run setup. A restored one never does,
    // even if the setup was skipped; it can be run again from the menu.
    setup: options.project ? null : startSetup(),
  };
  const listeners = new Set<() => void>();
  let activeTool: ToolName = 'select';
  let drag: { from: Vec2; to: Vec2 } | null = null;

  const notify = () => {
    for (const listener of listeners) listener();
  };

  // Undo history: whole-project snapshots. Edits never mutate a project,
  // so each snapshot shares everything that didn't change. The setup in
  // progress is not part of the history; only its finished result is.
  let past: Project[] = [];
  let future: Project[] = [];

  /** Takes the next state, recording project changes for undo. Returns whether anything changed. */
  const commit = (next: State): boolean => {
    if (next.project === state.project && next.setup === state.setup) return false;
    if (next.project !== state.project) {
      past = [...past.slice(-(HISTORY_LIMIT - 1)), state.project];
      future = [];
    }
    state = next;
    return true;
  };

  const run = (command: Command): boolean => commit(applyCommand(state, command, newId));

  const activePlan = (): Plan => {
    const plan = state.project.plans.find((p) => p.id === state.project.activePlanId);
    if (!plan) throw new Error(`Active plan ${state.project.activePlanId} not found`);
    return plan;
  };

  const levelById = (levelId: Id | undefined): Level => {
    if (levelId === undefined) return query.groundLevel();
    const level = activePlan().levels.find((l) => l.id === levelId);
    if (!level) throw new Error(`Level ${levelId} not found`);
    return level;
  };

  const query: Queries = {
    project: () => state.project,
    plans: () => state.project.plans,
    activePlan,
    levels: () => activePlan().levels,
    groundLevel: () => {
      const plan = activePlan();
      const level = plan.levels.find((l) => l.id === plan.groundLevelId);
      if (!level) throw new Error(`Ground level ${plan.groundLevelId} not found`);
      return level;
    },
    setup: () => {
      const setup = state.setup;
      if (!setup) return null;
      return {
        ...setup,
        step: currentStep(setup),
        feetPerPixel: feetPerPixel(setup),
        canGoBack: setup.stepIndex > 0,
        canGoNext: stepIsDone(setup),
        isLastStep: setup.stepIndex === setup.steps.length - 1,
      };
    },
    groundImage: () => {
      const site = state.project.site;
      if (site.imageId === null || !site.imageSize) return null;
      return {
        imageId: site.imageId,
        center: site.offset,
        widthFeet: site.imageSize.width * site.feetPerPixel,
        heightFeet: site.imageSize.height * site.feetPerPixel,
        rotationDeg: site.rotationDeg,
      };
    },
    activeTool: () => activeTool,
    roomToolPreview: () => (drag && activeTool === 'room' ? roomPreview(drag.from, drag.to) : null),
    wallToolPreview: () => (drag && activeTool === 'wall' ? wallPreview(drag.from, drag.to) : null),
    wallSolids: (levelId) => wallSolids(levelById(levelId)),
    roomLabels: (levelId) => roomLabels(levelById(levelId)),
    cutawayWalls: (facing, levelId) => cutawayWalls(levelById(levelId), facing),
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
  };

  const toolEvent = (event: ToolEvent) => {
    if (activeTool === 'select') return;
    const point =
      activeTool === 'wall'
        ? snapWallPoint(query.groundLevel(), drag?.from ?? null, event.point)
        : snapToGrid(event.point);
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
        const levelId = query.groundLevel().id;
        run(activeTool === 'room' ? { type: 'addRoom', levelId, from, to: point } : { type: 'addWall', levelId, from, to: point });
        break;
      }
    }
    notify();
  };

  const restore = (snapshot: Project) => {
    // The export time belongs to the file on disk, not to the edit history.
    const { lastExportedAt } = state.project;
    const { lastExportedAt: _, ...rest } = snapshot;
    const project: Project = lastExportedAt === undefined ? rest : { ...rest, lastExportedAt };
    state = { ...state, project };
    drag = null;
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
    typeValue(text) {
      if (commit(applyTypedValue(state, text))) notify();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    undo() {
      const previous = past.at(-1);
      if (!previous) return;
      past = past.slice(0, -1);
      future = [state.project, ...future];
      restore(previous);
    },
    redo() {
      const next = future[0];
      if (!next) return;
      future = future.slice(1);
      past = [...past, state.project];
      restore(next);
    },
    markExported(at) {
      if (state.project.lastExportedAt === at) return;
      state = { ...state, project: { ...state.project, lastExportedAt: at } };
      notify();
    },
    replaceProject(project) {
      state = { project, setup: null };
      past = [];
      future = [];
      drag = null;
      notify();
    },
  };
}

/** Returns the next state, or the same object when nothing changes. */
function applyCommand(state: State, command: Command, newId: IdGenerator): State {
  const { project, setup } = state;
  const withProject = (next: Project): State => (next === project ? state : { ...state, project: next });
  switch (command.type) {
    case 'renamePlan': {
      const name = command.name.trim();
      if (!name) return state;
      return withProject({
        ...project,
        plans: project.plans.map((p) => (p.id === command.planId ? { ...p, name } : p)),
      });
    }
    case 'addRoom': {
      const { from, to } = command;
      const tooSmall = (a: number, b: number) => Math.abs(b - a) <= DEFAULT_WALL_THICKNESS;
      if (tooSmall(from.x, to.x) || tooSmall(from.y, to.y)) return state;
      return withProject(
        editWalls(project, command.levelId, newId, (level) => addRectangleWalls(level, from, to, newId)),
      );
    }
    case 'addWall': {
      const { from, to } = command;
      if (Math.hypot(to.x - from.x, to.y - from.y) < MIN_WALL_LENGTH) return state;
      return withProject(editWalls(project, command.levelId, newId, (level) => addWall(level, from, to, newId)));
    }
    case 'openSetup': {
      if (setup) return state;
      return { ...state, setup: startSetup(project.site) };
    }
    case 'cancelSetup': {
      if (!setup) return state;
      return { ...state, setup: null };
    }
    case 'setupImage': {
      if (!setup) return state;
      const size = { width: command.width, height: command.height };
      return { ...state, setup: chooseImage(setup, command.imageId, size) };
    }
    case 'placeScalePoint': {
      if (!setup) return state;
      return { ...state, setup: placeScalePoint(setup, command.point) };
    }
    case 'setupNext': {
      if (!setup || !stepIsDone(setup)) return state;
      if (setup.stepIndex === setup.steps.length - 1) {
        return { project: finishSetup(project, setup), setup: null };
      }
      return { ...state, setup: { ...setup, stepIndex: setup.stepIndex + 1 } };
    }
    case 'setSetupRotation': {
      if (!setup) return state;
      return { ...state, setup: { ...setup, rotationDeg: normalizeDegrees(command.rotationDeg) } };
    }
    case 'setSetupPlanName': {
      if (!setup) return state;
      return { ...state, setup: { ...setup, planName: command.name } };
    }
    case 'setupBack': {
      if (!setup || setup.stepIndex === 0) return state;
      return { ...state, setup: { ...setup, stepIndex: setup.stepIndex - 1 } };
    }
  }
}

function applyTypedValue(state: State, text: string): State {
  const setup = state.setup;
  if (setup && setup.steps[setup.stepIndex] === 'scale') {
    return { ...state, setup: { ...setup, distanceFeet: parsePlainFeet(text) } };
  }
  return state;
}

function roomPreview(from: Vec2, to: Vec2): RoomToolPreview {
  const inside = (a: number, b: number) => Math.max(0, Math.abs(b - a) - DEFAULT_WALL_THICKNESS);
  const width = inside(from.x, to.x);
  const length = inside(from.y, to.y);
  return { from, to, width, length, label: `${formatLength(width)} × ${formatLength(length)}` };
}

function wallPreview(from: Vec2, to: Vec2): WallToolPreview {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  return { from, to, length, label: formatLength(length) };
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
