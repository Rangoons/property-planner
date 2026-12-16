import type { Id, Level, Plan, Project, Vec2 } from './model';
import { newProject, type IdGenerator } from './project';

/** A pointer action from the shell, already turned into plan coordinates (feet). */
export type ToolEvent =
  | { type: 'pointerDown'; point: Vec2 }
  | { type: 'pointerMove'; point: Vec2 }
  | { type: 'pointerUp'; point: Vec2 };

/** Every change to the project goes through a command. */
export type Command = { type: 'renamePlan'; planId: Id; name: string };

export interface Queries {
  project(): Readonly<Project>;
  plans(): readonly Plan[];
  activePlan(): Readonly<Plan>;
  levels(): readonly Level[];
  groundLevel(): Readonly<Level>;
}

export interface Editor {
  readonly query: Queries;
  dispatch(command: Command): void;
  toolEvent(event: ToolEvent): void;
  /** A size or value typed by the user, such as `12' 6"`. */
  typeValue(text: string): void;
  /** Called after every change. Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
}

export interface EditorOptions {
  project?: Project;
  newId?: IdGenerator;
}

export function createEditor(options: EditorOptions = {}): Editor {
  let project: Project = options.project ?? newProject(options.newId);
  const listeners = new Set<() => void>();

  const commit = (next: Project) => {
    if (next === project) return;
    project = next;
    for (const listener of listeners) listener();
  };

  const activePlan = (): Plan => {
    const plan = project.plans.find((p) => p.id === project.activePlanId);
    if (!plan) throw new Error(`Active plan ${project.activePlanId} not found`);
    return plan;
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
  };

  return {
    query,
    dispatch: (command) => commit(applyCommand(project, command)),
    toolEvent: () => {},
    typeValue: () => {},
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** Returns the next project, or the same object when nothing changes. */
function applyCommand(project: Project, command: Command): Project {
  switch (command.type) {
    case 'renamePlan': {
      const name = command.name.trim();
      if (!name) return project;
      return {
        ...project,
        plans: project.plans.map((p) => (p.id === command.planId ? { ...p, name } : p)),
      };
    }
  }
}
