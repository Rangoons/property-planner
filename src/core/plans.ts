// Plans are complete copies of the house (SPEC.md §4.7). A copy keeps the
// ids of its levels, walls and rooms, so the same level or room can be
// matched across plans; edits only ever touch the active plan.

import { deckArea } from './decks';
import type { Id, Level, Plan, Project } from './model';
import type { IdGenerator } from './project';
import { FENCE_STYLE_IDS } from './fences';
import { roomLabels } from './rooms';
import { formatArea, formatTotalLength } from './units';
import { fenceTotals, surfaceTotals } from './yardTotals';

/** "Today copy", then "Today copy 2", and so on, skipping names in use. */
function copyName(name: string, taken: readonly string[]): string {
  const base = `${name} copy`;
  if (!taken.includes(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base} ${n}`;
    if (!taken.includes(candidate)) return candidate;
  }
}

/** Adds a copy of a plan at the end of the list and makes it active. */
export function duplicatePlan(project: Project, planId: Id, newId: IdGenerator): Project {
  const original = project.plans.find((p) => p.id === planId);
  if (!original) return project;
  // Plans are never mutated, so the copy can share the original's levels.
  const copy: Plan = {
    ...original,
    id: newId(),
    name: copyName(
      original.name,
      project.plans.map((p) => p.name),
    ),
  };
  return { ...project, plans: [...project.plans, copy], activePlanId: copy.id };
}

/** Makes a plan active. An unknown plan changes nothing. */
export function switchPlan(project: Project, planId: Id): Project {
  if (planId === project.activePlanId || !project.plans.some((p) => p.id === planId)) return project;
  return { ...project, activePlanId: planId };
}

/** The plan after the active one, wrapping around to the first. */
export function nextPlanId(project: Project): Id {
  const index = project.plans.findIndex((p) => p.id === project.activePlanId);
  return project.plans[(index + 1) % project.plans.length]!.id;
}

/** There must always be a plan to show. */
export function canDeletePlan(project: Project): boolean {
  return project.plans.length > 1;
}

/**
 * Removes a plan. Deleting the active plan shows the one after it, or the
 * one before when it was last.
 */
export function deletePlan(project: Project, planId: Id): Project {
  const index = project.plans.findIndex((p) => p.id === planId);
  if (index < 0 || !canDeletePlan(project)) return project;
  const plans = project.plans.filter((p) => p.id !== planId);
  const activePlanId =
    planId === project.activePlanId ? plans[Math.min(index, plans.length - 1)]!.id : project.activePlanId;
  return { ...project, plans, activePlanId };
}

/** One level's line in the area summary. */
export interface LevelArea {
  levelId: Id;
  name: string;
  /** Total floor area of the level's rooms, in sq ft. */
  area: number;
  /** e.g. "1,200 sq ft" */
  text: string;
  /** Area minus the same level's area in the compared plan; null when not comparing. */
  difference: number | null;
  /** e.g. "+420 sq ft vs Today", or null when not comparing. */
  differenceText: string | null;
  /**
   * The level's decks, kept apart from the floor area above. Null when the
   * level has none and neither has the same level of the compared plan.
   */
  deck: DeckArea | null;
}

/** A level's decks in the area summary, kept apart from its floor area. */
export interface DeckArea {
  /** Total area of the level's decks, in sq ft. */
  area: number;
  /** e.g. "320 sq ft" */
  text: string;
  /** e.g. "Deck · 320 sq ft" */
  label: string;
  /** Area minus the same level's deck area in the compared plan; null when not comparing. */
  difference: number | null;
  /** e.g. "+160 sq ft vs Today", or null when not comparing. */
  differenceText: string | null;
}

/**
 * One line of the yard part of the area summary: a total for one fence
 * style or one surface material. A line is listed when either plan uses it,
 * so a style only the compared plan has shows as zero here.
 */
export interface YardLine {
  /** What the total is of; a new kind of yard total (decks) gets its own. */
  kind: 'fence' | 'surface';
  /** The fence style or the material swatch id; with `kind` it identifies the line. */
  key: string;
  /** e.g. "Board fence" or "Gravel". */
  name: string;
  /** Feet of fence, or sq ft of surface. */
  amount: number;
  /** e.g. "640 ft" or "2,140 sq ft". */
  text: string;
  /** Amount minus the same line's amount in the compared plan; null when not comparing. */
  difference: number | null;
  /** e.g. "+40 ft vs Today", or null when not comparing. */
  differenceText: string | null;
}

export interface AreaSummary {
  /** One row per level of the plan, with floor area. */
  levels: LevelArea[];
  /** Totals for what is outside the house, listed below the levels. */
  yard: YardLine[];
}

const levelArea = (level: Level) => roomLabels(level).reduce((sum, room) => sum + room.area, 0);

function differenceText(difference: number, otherName: string, format: (amount: number) => string = formatArea): string {
  const rounded = Math.round(difference);
  if (rounded === 0) return `Same as ${otherName}`;
  return `${rounded > 0 ? '+' : '-'}${format(Math.abs(rounded))} vs ${otherName}`;
}

/** The yard's lines for a plan; `other` is the plan being compared, if any. */
function yardLines(plan: Plan, other: Plan | undefined): YardLine[] {
  const lines: YardLine[] = [];
  const add = (kind: YardLine['kind'], key: string, name: string, amount: number | undefined, otherAmount: number | undefined, format: (n: number) => string) => {
    const mine = amount ?? 0;
    const difference = other ? mine - (otherAmount ?? 0) : null;
    lines.push({
      kind,
      key,
      name,
      amount: mine,
      text: format(mine),
      difference,
      differenceText: difference === null || !other ? null : differenceText(difference, other.name, format),
    });
  };
  const fences = fenceTotals(plan.yard);
  const otherFences = other ? fenceTotals(other.yard) : [];
  for (const style of FENCE_STYLE_IDS) {
    const mine = fences.find((f) => f.style === style);
    const theirs = otherFences.find((f) => f.style === style);
    if (mine || theirs) add('fence', style, (mine ?? theirs)!.name, mine?.length, theirs?.length, formatTotalLength);
  }
  const surfaces = surfaceTotals(plan.yard);
  const otherSurfaces = other ? surfaceTotals(other.yard) : [];
  // Materials in the order this plan draws them, then those only the other plan has.
  const materials = [...new Set([...surfaces, ...otherSurfaces].map((s) => s.material))];
  for (const material of materials) {
    const mine = surfaces.find((s) => s.material === material);
    const theirs = otherSurfaces.find((s) => s.material === material);
    add('surface', material, (mine ?? theirs)!.name, mine?.area, theirs?.area, formatArea);
  }
  return lines;
}

/** A level's deck line: its deck area against the same level of the compared plan (if any). */
function deckLine(level: Level, otherLevel: Level | undefined, compareWith: Plan | undefined): DeckArea | null {
  const area = deckArea(level);
  const otherArea = otherLevel ? deckArea(otherLevel) : 0;
  if (area === 0 && otherArea === 0) return null;
  const difference = compareWith ? area - otherArea : null;
  return {
    area,
    text: formatArea(area),
    label: `Deck · ${formatArea(area)}`,
    difference,
    differenceText: difference === null || !compareWith ? null : differenceText(difference, compareWith.name),
  };
}

/**
 * The total room area of each level of a plan, and the difference from
 * another plan. Levels are matched by id, as copies keep their levels' ids;
 * a level the other plan lacks counts as empty there. The yard's fence
 * length by style and surface area by material follow, matched by style and
 * material; one only the other plan has counts as zero here.
 */
export function areaSummary(plan: Plan, other: Plan | undefined): AreaSummary {
  const compareWith = other && other.id !== plan.id ? other : undefined;
  return {
    yard: yardLines(plan, compareWith),
    levels: plan.levels.map((level) => {
      const area = levelArea(level);
      let difference: number | null = null;
      if (compareWith) {
        const otherLevel = compareWith.levels.find((l) => l.id === level.id);
        difference = area - (otherLevel ? levelArea(otherLevel) : 0);
      }
      const deck = deckLine(level, compareWith?.levels.find((l) => l.id === level.id), compareWith);
      return {
        levelId: level.id,
        name: level.name,
        area,
        text: formatArea(area),
        difference,
        differenceText: difference === null || !compareWith ? null : differenceText(difference, compareWith.name),
        deck,
      };
    }),
  };
}
