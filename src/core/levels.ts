// Levels (SPEC.md §4.8): a plan's floors, bottom to top. The ground level
// sits at height 0; each other level's height is worked out from the levels
// between it and the ground, so nothing assumes a fixed number of floors.

import type { Id, Level, Plan } from './model';
import { formatLength } from './units';
import { DEFAULT_CEILING_HEIGHT, DEFAULT_FLOOR_THICKNESS, type IdGenerator } from './project';

/** One level as the level switcher and the 3D view see it. Lengths in feet. */
export interface LevelView {
  id: Id;
  name: string;
  /** Height of the top of the level's floor off the ground. */
  elevation: number;
  ceilingHeight: number;
  /** e.g. `9'`, for the ceiling height field. */
  ceilingText: string;
  floorThickness: number;
  /** Below the ground level. */
  underground: boolean;
}

/** The levels of a plan, bottom to top, with their heights off the ground. */
export function levelStack(plan: Plan): LevelView[] {
  const ground = groundIndex(plan);
  const elevations: number[] = [];
  elevations[ground] = 0;
  for (let i = ground + 1; i < plan.levels.length; i++) {
    const below = plan.levels[i - 1]!;
    elevations[i] = elevations[i - 1]! + below.ceilingHeight + plan.levels[i]!.floorThickness;
  }
  for (let i = ground - 1; i >= 0; i--) {
    elevations[i] = elevations[i + 1]! - plan.levels[i + 1]!.floorThickness - plan.levels[i]!.ceilingHeight;
  }
  return plan.levels.map((level, i) => ({
    id: level.id,
    name: level.name,
    elevation: elevations[i]!,
    ceilingHeight: level.ceilingHeight,
    ceilingText: formatLength(level.ceilingHeight),
    floorThickness: level.floorThickness,
    underground: i < ground,
  }));
}

function groundIndex(plan: Plan): number {
  const index = plan.levels.findIndex((l) => l.id === plan.groundLevelId);
  if (index < 0) throw new Error(`Ground level ${plan.groundLevelId} not found`);
  return index;
}

/** "Basement", then "Basement 2", and so on, skipping names in use. */
function freshName(base: string, taken: readonly string[]): string {
  if (!taken.includes(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base} ${n}`;
    if (!taken.includes(candidate)) return candidate;
  }
}

/** Adds an empty level on top of the plan or under it. Returns the plan and the new level's id. */
export function addLevel(plan: Plan, where: 'above' | 'below', newId: IdGenerator): { plan: Plan; levelId: Id } {
  const level: Level = {
    id: newId(),
    name: freshName(
      where === 'above' ? 'Upper floor' : 'Basement',
      plan.levels.map((l) => l.name),
    ),
    ceilingHeight: DEFAULT_CEILING_HEIGHT,
    floorThickness: DEFAULT_FLOOR_THICKNESS,
    corners: [],
    walls: [],
    rooms: [],
    openings: [],
    items: [],
    decks: [],
  };
  const levels = where === 'above' ? [...plan.levels, level] : [level, ...plan.levels];
  return { plan: { ...plan, levels }, levelId: level.id };
}

/** Ceiling heights outside this range are refused, in feet. */
export const MIN_CEILING_HEIGHT = 6;
export const MAX_CEILING_HEIGHT = 40;

/** Sets a level's ceiling height; null when the height is out of range. */
export function setCeilingHeight(plan: Plan, levelId: Id, height: number): Plan | null {
  if (!(height >= MIN_CEILING_HEIGHT && height <= MAX_CEILING_HEIGHT)) return null;
  const level = plan.levels.find((l) => l.id === levelId);
  if (!level || level.ceilingHeight === height) return plan;
  return { ...plan, levels: plan.levels.map((l) => (l === level ? { ...l, ceilingHeight: height } : l)) };
}

/** Renames a level; a blank name changes nothing. */
export function renameLevel(plan: Plan, levelId: Id, name: string): Plan {
  const trimmed = name.trim();
  const level = plan.levels.find((l) => l.id === levelId);
  if (!trimmed || !level || level.name === trimmed) return plan;
  return { ...plan, levels: plan.levels.map((l) => (l === level ? { ...l, name: trimmed } : l)) };
}

/** There must always be a level to work on. */
export function canDeleteLevel(plan: Plan): boolean {
  return plan.levels.length > 1;
}

/**
 * Removes a level and everything on it. When it was the ground level, the
 * level above becomes the ground level, or the one below when there is none
 * above. Returns the plan unchanged for an unknown level or the last one.
 */
export function deleteLevel(plan: Plan, levelId: Id): Plan {
  const index = plan.levels.findIndex((l) => l.id === levelId);
  if (index < 0 || !canDeleteLevel(plan)) return plan;
  const levels = plan.levels.filter((l) => l.id !== levelId);
  const groundLevelId =
    levelId === plan.groundLevelId ? (plan.levels[index + 1] ?? plan.levels[index - 1])!.id : plan.groundLevelId;
  return { ...plan, levels, groundLevelId };
}

/** The level to work on after `levelId` is removed: the one below it, or above when it was the bottom. */
export function levelAfterDelete(plan: Plan, levelId: Id): Id | null {
  const index = plan.levels.findIndex((l) => l.id === levelId);
  return (plan.levels[index - 1] ?? plan.levels[index + 1])?.id ?? null;
}
