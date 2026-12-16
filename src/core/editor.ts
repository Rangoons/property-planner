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
import { cutawayWalls, roomFloors, roomLabels, roomSize, syncRooms, type RoomFloor, type RoomLabel } from './rooms';
import {
  areaSummary,
  canDeletePlan,
  deletePlan,
  duplicatePlan,
  nextPlanId,
  switchPlan,
  type AreaSummary,
} from './plans';
import { addRectangleWalls, addWall, removeWalls, snapWallPoint, wallLength, wallSolids, type WallSolid } from './walls';

/**
 * What a click in the 3D view landed on, found by the shell's raycast.
 * A wall face is relative to the wall's start→end direction.
 */
export type HitTarget =
  | { kind: 'wall'; wallId: Id; face: 'left' | 'right' }
  | { kind: 'room'; roomId: Id }
  | { kind: 'ground' };

/** A pointer action from the shell, already turned into plan coordinates (feet). */
export type ToolEvent =
  | { type: 'pointerDown'; point: Vec2 }
  | { type: 'pointerMove'; point: Vec2 }
  | { type: 'pointerUp'; point: Vec2 }
  /** A click (press and release without a drag) on something in the 3D view. */
  | { type: 'click'; target: HitTarget };

/** What is selected: a wall or a room on the ground level. */
export type Selection = { kind: 'wall'; id: Id } | { kind: 'room'; id: Id };

/** What the side panel shows for the selection. */
export type SelectionView =
  /** `size` is the wall's length, e.g. `12' 6"`. */
  | { kind: 'wall'; id: Id; size: string }
  /** `size` is the room's inside width × length, e.g. `12' × 10'`. */
  | { kind: 'room'; id: Id; name: string; size: string };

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
  | { type: 'renameRoom'; roomId: Id; name: string }
  | { type: 'deleteWall'; wallId: Id }
  /** Removes the room's walls that no other room uses. */
  | { type: 'deleteRoom'; roomId: Id }
  /** Deletes the selected wall or room (the Delete key or the side panel's button). */
  | { type: 'deleteSelection' }
  /** Adds a complete copy of a plan, such as "Today copy", and switches to it. */
  | { type: 'duplicatePlan'; planId: Id }
  /** Deletes a plan (the shell confirms first). The last remaining plan stays. */
  | { type: 'deletePlan'; planId: Id }
  /** Shows another plan. Not recorded for undo; the camera stays put. */
  | { type: 'switchPlan'; planId: Id }
  /** Shows the next plan in the list, wrapping around to the first. */
  | { type: 'switchToNextPlan' }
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
  /** False when only one plan is left. */
  canDeletePlan(): boolean;
  levels(): readonly Level[];
  groundLevel(): Readonly<Level>;
  /** The property setup, or null when it is closed. */
  setup(): SetupView | null;
  /** The satellite image on the ground, or null before the setup is done. */
  groundImage(): GroundImage | null;
  activeTool(): ToolName;
  roomToolPreview(): RoomToolPreview | null;
  wallToolPreview(): WallToolPreview | null;
  /** The selected wall or room, or null when nothing is selected. */
  selection(): SelectionView | null;
  /** Boxes to draw for the walls of a level (the ground level by default). */
  wallSolids(levelId?: Id): WallSolid[];
  /** The floor of each room on a level (the ground level by default). */
  roomFloors(levelId?: Id): RoomFloor[];
  /** Name and area labels for the rooms of a level (the ground level by default). */
  roomLabels(levelId?: Id): RoomLabel[];
  /** Room area per level of the active plan, compared with another plan when given. */
  areaSummary(comparePlanId?: Id): AreaSummary;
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
  /** Not part of the undo history. */
  selection: Selection | null;
}

export function createEditor(options: EditorOptions = {}): Editor {
  const newId = options.newId ?? nanoid;
  let state: State = {
    project: options.project ?? newProject(newId),
    // A new project opens the first-run setup. A restored one never does,
    // even if the setup was skipped; it can be run again from the menu.
    setup: options.project ? null : startSetup(),
    selection: null,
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

  /**
   * Takes the next state, recording project changes for undo unless
   * `record` is false. Returns whether anything changed.
   */
  const commit = (next: State, record = true): boolean => {
    if (next.project === state.project && next.setup === state.setup && next.selection === state.selection) {
      return false;
    }
    if (record && next.project !== state.project) {
      past = [...past.slice(-(HISTORY_LIMIT - 1)), state.project];
      future = [];
    }
    state = next;
    return true;
  };

  const run = (command: Command): boolean => commit(applyCommand(state, command, newId), isRecorded(command));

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
    canDeletePlan: () => canDeletePlan(state.project),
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
    selection: () => (state.selection ? selectionView(query.groundLevel(), state.selection) : null),
    wallSolids: (levelId) => wallSolids(levelById(levelId)),
    roomLabels: (levelId) => roomLabels(levelById(levelId)),
    roomFloors: (levelId) => roomFloors(levelById(levelId)),
    areaSummary: (comparePlanId) =>
      areaSummary(activePlan(), state.project.plans.find((p) => p.id === comparePlanId)),
    cutawayWalls: (facing, levelId) => cutawayWalls(levelById(levelId), facing),
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
  };

  const toolEvent = (event: ToolEvent) => {
    if (event.type === 'click') {
      if (activeTool === 'select' && commit({ ...state, selection: selectionOf(event.target) })) notify();
      return;
    }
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
    // Drop a selection that the undo or redo took away.
    if (state.selection && !query.selection()) state = { ...state, selection: null };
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
      if (tool !== 'select') state = { ...state, selection: null };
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
      state = { project, setup: null, selection: null };
      past = [];
      future = [];
      drag = null;
      notify();
    },
  };
}

/**
 * Switching plans only changes what is shown, so undo skips it. Undo and
 * redo restore the plan that was showing when the change was made.
 */
function isRecorded(command: Command): boolean {
  return command.type !== 'switchPlan' && command.type !== 'switchToNextPlan';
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
    case 'renameRoom': {
      const name = command.name.trim();
      if (!name) return state;
      return withProject(
        mapLevels(project, (level) =>
          level.rooms.some((r) => r.id === command.roomId)
            ? { ...level, rooms: level.rooms.map((r) => (r.id === command.roomId ? { ...r, name } : r)) }
            : level,
        ),
      );
    }
    case 'deleteWall': {
      const level = levelWith(project, (l) => l.walls.some((w) => w.id === command.wallId));
      if (!level) return state;
      return withProject(
        editWalls(project, level.id, newId, (l) => removeWalls(l, new Set([command.wallId]))),
      );
    }
    case 'deleteRoom': {
      const level = levelWith(project, (l) => l.rooms.some((r) => r.id === command.roomId));
      const room = level?.rooms.find((r) => r.id === command.roomId);
      if (!level || !room) return state;
      const shared = new Set(level.rooms.filter((r) => r !== room).flatMap((r) => r.wallIds));
      const own = new Set(room.wallIds.filter((id) => !shared.has(id)));
      return withProject(editWalls(project, level.id, newId, (l) => removeWalls(l, own)));
    }
    case 'deleteSelection': {
      const selection = state.selection;
      if (!selection) return state;
      const next = applyCommand(
        state,
        selection.kind === 'wall'
          ? { type: 'deleteWall', wallId: selection.id }
          : { type: 'deleteRoom', roomId: selection.id },
        newId,
      );
      return next === state ? state : { ...next, selection: null };
    }
    case 'duplicatePlan':
      return withProject(duplicatePlan(project, command.planId, newId));
    case 'deletePlan':
      return withProject(deletePlan(project, command.planId));
    case 'switchPlan':
      return withProject(switchPlan(project, command.planId));
    case 'switchToNextPlan':
      return withProject(switchPlan(project, nextPlanId(project)));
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
        return { ...state, project: finishSetup(project, setup), setup: null };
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

function selectionOf(target: HitTarget): Selection | null {
  switch (target.kind) {
    case 'wall':
      return { kind: 'wall', id: target.wallId };
    case 'room':
      return { kind: 'room', id: target.roomId };
    case 'ground':
      return null;
  }
}

/** The selection as the side panel shows it, or null if it is no longer on the level. */
function selectionView(level: Level, selection: Selection): SelectionView | null {
  if (selection.kind === 'wall') {
    const length = wallLength(level, selection.id);
    return length === null ? null : { kind: 'wall', id: selection.id, size: formatLength(length) };
  }
  const room = level.rooms.find((r) => r.id === selection.id);
  const size = roomSize(level, selection.id);
  if (!room || !size) return null;
  return { kind: 'room', id: room.id, name: room.name, size: `${formatLength(size.width)} × ${formatLength(size.length)}` };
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

/** The level of the active plan that passes `test`. Plans share ids with the plans they were copied from. */
function levelWith(project: Project, test: (level: Level) => boolean): Level | undefined {
  return project.plans.find((p) => p.id === project.activePlanId)?.levels.find(test);
}

/** Applies `edit` to every level of the active plan; returns the same project if no level changed. */
function mapLevels(project: Project, edit: (level: Level) => Level): Project {
  let changed = false;
  const plans = project.plans.map((plan) => {
    if (plan.id !== project.activePlanId) return plan;
    const levels = plan.levels.map((level) => {
      const next = edit(level);
      if (next !== level) changed = true;
      return next;
    });
    return changed ? { ...plan, levels } : plan;
  });
  return changed ? { ...project, plans } : project;
}

/**
 * Changes a level of the active plan, then finds its rooms again. Plans
 * share level ids with the plans they were copied from, so only the active
 * plan is touched.
 */
function editWalls(project: Project, levelId: Id, newId: IdGenerator, edit: (level: Level) => Level): Project {
  return {
    ...project,
    plans: project.plans.map((plan) => {
      if (plan.id !== project.activePlanId || !plan.levels.some((l) => l.id === levelId)) return plan;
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
