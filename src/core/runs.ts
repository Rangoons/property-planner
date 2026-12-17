// Cabinet runs and countertops (SPEC.md §4.6). Worked out from the items
// each time they're drawn, not stored. The choices made per run, such as
// countertop material, are stored on the items in the run.

import { catalogEntry, COUNTERTOP_THICKNESS, type RunRole } from './catalog';
import { boxIn, footprintsTouch, fromFrame, unionBoxes, type Box, type Frame } from './footprints';
import { againstWall, footprintOf, itemViews, type ItemView } from './items';
import type { Id, Level, SwatchId, Vec2 } from './model';
import { sinkCutout } from './sinks';
import { DEFAULT_COUNTERTOP } from './swatches';

/** Where per-run choices are kept on each item of the run. */
export const RUN_OPTIONS = {
  /** A countertop swatch id. */
  countertop: 'countertop',
  /** An island's seating overhang, in whole inches; `0` for none. */
  seating: 'seating',
} as const;

export const FRONT_OVERHANG = 1 / 12;
export const DEFAULT_SEATING_OVERHANG = 1;

/** A line of cabinets placed side by side, including one that turns a corner. */
export interface CabinetRun {
  /** The id of the run's first-placed item. */
  id: Id;
  band: RunRole['band'];
  /** In the order they were placed. */
  itemIds: Id[];
  /** A run on the floor that no wall touches. */
  island: boolean;
  countertop: SwatchId;
  /** How far an island's countertop reaches past the back of its cabinets for seating, in feet; 0 for none and for runs that aren't islands. */
  seatingOverhang: number;
}

/** A rectangle of countertop on the plan. Pieces of one countertop don't overlap. */
export interface CountertopPiece {
  center: Vec2;
  rotationDeg: number;
  /** Along the piece's x, as for an item turned the same way. */
  width: number;
  depth: number;
}

/** The countertop over one continuous stretch of base cabinets. */
export interface Countertop {
  runId: Id;
  material: SwatchId;
  /** The height of its underside, in feet: the top of the cabinets below. */
  bottom: number;
  thickness: number;
  pieces: CountertopPiece[];
  /** The cabinets it covers. */
  itemIds: Id[];
}

interface RunItem {
  view: ItemView;
  role: RunRole;
  options: Record<string, string>;
}

function runItems(level: Level): RunItem[] {
  return itemViews(level).flatMap((view) => {
    const role = catalogEntry(view.catalogId)?.run;
    return role ? [{ view, role, options: view.options }] : [];
  });
}

/** Groups items into sets that touch, keeping placement order within and between groups. */
function touchingGroups<T extends { view: ItemView }>(items: readonly T[], joins: (a: T, b: T) => boolean): T[][] {
  const parent = items.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (joins(items[i]!, items[j]!) && footprintsTouch(footprintOf(items[i]!.view), footprintOf(items[j]!.view))) {
        parent[find(j)] = find(i);
      }
    }
  }
  const groups = new Map<number, T[]>();
  items.forEach((item, i) => {
    const root = find(i);
    groups.set(root, [...(groups.get(root) ?? []), item]);
  });
  return [...groups.values()];
}

/** The first item in the run that has the option set, or undefined. */
const runOption = (items: readonly RunItem[], key: string) => items.find((i) => i.options[key] !== undefined)?.options[key];

function seatingOf(items: readonly RunItem[]): number {
  const inches = Number(runOption(items, RUN_OPTIONS.seating));
  return Number.isFinite(inches) && inches >= 0 ? inches / 12 : DEFAULT_SEATING_OVERHANG;
}

function runsWithItems(level: Level): { run: CabinetRun; items: RunItem[] }[] {
  const groups = touchingGroups(runItems(level), (a, b) => a.role.band === b.role.band);
  return groups.map((items) => {
    const band = items[0]!.role.band;
    const island = band === 'floor' && !items.some((i) => againstWall(level, i.view));
    const run: CabinetRun = {
      id: items[0]!.view.itemId,
      band,
      itemIds: items.map((i) => i.view.itemId),
      island,
      countertop: runOption(items, RUN_OPTIONS.countertop) ?? DEFAULT_COUNTERTOP,
      seatingOverhang: island ? seatingOf(items) : 0,
    };
    return { run, items };
  });
}

/**
 * The level's cabinet runs: items in a run that touch side by side, on the
 * same band (floor or wall), in the order their first items were placed.
 */
export function cabinetRuns(level: Level): CabinetRun[] {
  return runsWithItems(level).map((r) => r.run);
}

/** The run an item belongs to, or undefined. */
export function runOf(level: Level, itemId: Id): CabinetRun | undefined {
  return cabinetRuns(level).find((r) => r.itemIds.includes(itemId));
}

/**
 * The countertops of the level: one over each continuous stretch of
 * cabinets that take a countertop, with a 1" overhang at their fronts. An
 * island's countertop also reaches past the back of its cabinets (those
 * facing the same way as its first) by the seating overhang. Sinks are
 * cut out of it.
 */
export function countertops(level: Level): Countertop[] {
  return runsWithItems(level).flatMap(({ run, items }) => {
    const covered = items.filter((i) => i.role.countertop);
    return touchingGroups(covered, () => true).map((stretch): Countertop => {
      const first = stretch[0]!.view;
      const frame: Frame = { origin: first.position, rotationDeg: first.rotationDeg };
      const boxes = stretch.flatMap(({ view }) => {
        // In the cabinet's own frame: the front is -y, the back +y.
        const own: Frame = { origin: view.position, rotationDeg: view.rotationDeg };
        const back = view.rotationDeg === first.rotationDeg ? run.seatingOverhang : 0;
        const box = { x0: -view.width / 2, x1: view.width / 2, y0: -view.depth / 2 - FRONT_OVERHANG, y1: view.depth / 2 + back };
        const inFrame = boxIn(frame, footprintOfBox(own, box));
        return inFrame ? [inFrame] : [];
      });
      // Sinks are cut into the countertop.
      const holes = stretch.flatMap(({ view }) => {
        const hole = view.sink && boxIn(frame, sinkCutout(footprintOf(view), view.sink));
        return hole ? [hole] : [];
      });
      return {
        runId: run.id,
        material: run.countertop,
        bottom: Math.max(...stretch.map(({ view }) => view.elevation + view.height)),
        thickness: COUNTERTOP_THICKNESS,
        pieces: unionBoxes(boxes, holes).map((box) => pieceOf(frame, box)),
        itemIds: stretch.map((i) => i.view.itemId),
      };
    });
  });
}

/** A box in a frame as a footprint on the plan. */
function footprintOfBox(frame: Frame, box: Box) {
  return {
    center: fromFrame(frame, { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 }),
    rotationDeg: frame.rotationDeg,
    width: box.x1 - box.x0,
    depth: box.y1 - box.y0,
  };
}

const tidy = (n: number) => Math.round(n * 1e6) / 1e6 + 0;

function pieceOf(frame: Frame, box: Box): CountertopPiece {
  const f = footprintOfBox(frame, box);
  return { center: { x: tidy(f.center.x), y: tidy(f.center.y) }, rotationDeg: f.rotationDeg, width: tidy(f.width), depth: tidy(f.depth) };
}
