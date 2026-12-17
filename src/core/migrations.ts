// Schema migrations (SPEC.md §6): saved and exported projects must keep
// opening after the app is updated. Every project records the schema version
// it was written with; loading one runs the migrations from that version up
// to the current one, in order.
import { SCHEMA_VERSION, type Project } from './model';
import { flatTerrain } from './terrain';

/** Project data as stored, before it is known to fit the current schema. */
export type StoredProject = Record<string, unknown>;

/** Upgrades a project from one schema version to the next. */
export type Migration = (project: StoredProject) => StoredProject;

/**
 * Each migration keyed by the version it upgrades from: `migrations[n]`
 * turns a version n project into a version n + 1 one. The runner sets
 * `schemaVersion`, so a migration only changes the data.
 */
export interface Migrations {
  /** The version the app writes. */
  currentVersion: number;
  steps: Record<number, Migration>;
}

/** The app's migrations. Add one here, and bump SCHEMA_VERSION, whenever the model changes shape. */
export const MIGRATIONS: Migrations = {
  currentVersion: SCHEMA_VERSION,
  steps: {
    // Version 2 added the yard, which belongs to the plan: every plan gets an empty one.
    1: (project) => ({
      ...project,
      plans: Array.isArray(project.plans) ? project.plans.map((plan) => ({ ...plan, yard: { surfaces: [] } })) : project.plans,
    }),
    // Version 3 gave the yard items (trees and raised beds): every yard starts with none.
    2: (project) => ({
      ...project,
      plans: Array.isArray(project.plans)
        ? project.plans.map((plan) => ({ ...plan, yard: isRecord(plan.yard) ? { ...plan.yard, items: [] } : plan.yard }))
        : project.plans,
    }),
    // Version 4 gave the yard its terrain: every yard starts flat.
    3: (project) => ({
      ...project,
      plans: Array.isArray(project.plans)
        ? project.plans.map((plan) => ({ ...plan, yard: isRecord(plan.yard) ? { ...plan.yard, terrain: flatTerrain() } : plan.yard }))
        : project.plans,
    }),
    // Version 5 gave the yard its fences: every yard starts with none.
    4: (project) => ({
      ...project,
      plans: Array.isArray(project.plans)
        ? project.plans.map((plan) => (isRecord(plan.yard) && !Array.isArray(plan.yard.fences) ? { ...plan, yard: { ...plan.yard, fences: [] } } : plan))
        : project.plans,
    }),
    // Version 6 gave every level its decks: they start with none.
    5: (project) => ({
      ...project,
      plans: Array.isArray(project.plans)
        ? project.plans.map((plan) => ({
            ...plan,
            levels: Array.isArray(plan.levels) ? plan.levels.map((level: unknown) => (isRecord(level) ? { ...level, decks: [] } : level)) : plan.levels,
          }))
        : project.plans,
    }),
  },
};

/** A project that can't be opened, with a message for the user. */
export class ProjectFileError extends Error {
  override name = 'ProjectFileError';
}

/**
 * Brings stored project data up to the current schema and checks its shape.
 * Throws a ProjectFileError when it can't be opened.
 */
export function migrateProject(data: unknown, migrations: Migrations = MIGRATIONS): Project {
  if (!isRecord(data)) throw new ProjectFileError('This file has no project in it.');
  const from = data.schemaVersion;
  if (typeof from !== 'number' || !Number.isInteger(from) || from < 1) {
    throw new ProjectFileError('This file has no project version, so it can’t be opened.');
  }
  if (from > migrations.currentVersion) {
    throw new ProjectFileError('This project was saved by a newer version of the app. Reload the app to update it, then try again.');
  }
  let project: StoredProject = data;
  for (let version = from; version < migrations.currentVersion; version++) {
    const step = migrations.steps[version];
    if (!step) throw new Error(`No migration from schema version ${version}`);
    project = { ...step(project), schemaVersion: version + 1 };
  }
  if (!isProject(project)) throw new ProjectFileError('This file is damaged or is not a project file.');
  return project;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const isId = (value: unknown): value is string => typeof value === 'string' && value !== '';
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isVec2 = (value: unknown) => isRecord(value) && isNumber(value.x) && isNumber(value.y);
const isArrayOf = (value: unknown, check: (item: unknown) => boolean) => Array.isArray(value) && value.every(check);

/** Enough of a shape check that the editor can't trip over a damaged project. */
function isProject(p: StoredProject): p is StoredProject & Project {
  const site = p.site;
  if (!isId(p.id) || typeof p.name !== 'string' || !isId(p.activePlanId)) return false;
  if (!isRecord(site) || !(site.imageId === null || isId(site.imageId))) return false;
  if (!isNumber(site.feetPerPixel) || !isNumber(site.rotationDeg) || !isVec2(site.offset)) return false;
  const size = site.imageSize;
  if (!(size === null || (isRecord(size) && isNumber(size.width) && isNumber(size.height)))) return false;
  if (p.lastExportedAt !== undefined && !(typeof p.lastExportedAt === 'string' && !Number.isNaN(Date.parse(p.lastExportedAt)))) return false;
  if (!isArrayOf(p.plans, isPlan) || (p.plans as unknown[]).length === 0) return false;
  return (p.plans as Plan[]).some((plan) => plan.id === p.activePlanId);
}

type Plan = { id: string; levels: { id: string }[]; groundLevelId: string };

function isPlan(plan: unknown): boolean {
  if (!isRecord(plan) || !isId(plan.id) || typeof plan.name !== 'string' || !isId(plan.groundLevelId)) return false;
  if (!isArrayOf(plan.levels, isLevel) || !isYard(plan.yard)) return false;
  return (plan.levels as { id: string }[]).some((level) => level.id === plan.groundLevelId);
}

function isLevel(level: unknown): boolean {
  if (!isRecord(level) || !isId(level.id) || typeof level.name !== 'string') return false;
  if (!isNumber(level.ceilingHeight) || !isNumber(level.floorThickness)) return false;
  const corners = level.corners;
  if (!isArrayOf(corners, (c) => isRecord(c) && isId(c.id) && isVec2(c.position))) return false;
  const cornerIds = new Set((corners as { id: string }[]).map((c) => c.id));
  const isWall = (w: unknown) =>
    isRecord(w) && isId(w.id) && cornerIds.has(w.start as string) && cornerIds.has(w.end as string) &&
    isNumber(w.thickness) && isRecord(w.left) && isRecord(w.right);
  if (!isArrayOf(level.walls, isWall)) return false;
  const isRoom = (r: unknown) => isRecord(r) && isId(r.id) && typeof r.name === 'string' && isArrayOf(r.wallIds, isId);
  const isDeck = (d: unknown) =>
    isRecord(d) &&
    isId(d.id) &&
    isArrayOf(d.rects, (r) => isRecord(r) && isId(r.id) && isNumber(r.x0) && isNumber(r.y0) && isNumber(r.x1) && isNumber(r.y1) && r.x0 < r.x1 && r.y0 < r.y1) &&
    (d.rects as unknown[]).length > 0 &&
    (d.decking === undefined || typeof d.decking === 'string') &&
    (d.railing === undefined || typeof d.railing === 'string') &&
    (d.railingOff === undefined || isArrayOf(d.railingOff, (e) => typeof e === 'string')) &&
    (d.steps === undefined || isArrayOf(d.steps, (t) => isRecord(t) && isId(t.id) && isVec2(t.at) && isNumber(t.width) && t.width > 0));
  return isArrayOf(level.rooms, isRoom) && Array.isArray(level.openings) && Array.isArray(level.items) && isArrayOf(level.decks, isDeck);
}

function isYard(yard: unknown): boolean {
  if (!isRecord(yard)) return false;
  const isSurface = (s: unknown) => {
    if (!isRecord(s) || !isId(s.id) || typeof s.material !== 'string') return false;
    if (s.name !== undefined && typeof s.name !== 'string') return false;
    const geometry = s.geometry;
    if (!isRecord(geometry)) return false;
    if (geometry.kind === 'path') {
      return isArrayOf(geometry.centerline, isVec2) && (geometry.centerline as unknown[]).length >= 2 && isNumber(geometry.width) && geometry.width > 0;
    }
    return geometry.kind === 'shape' && isArrayOf(geometry.outline, isVec2) && (geometry.outline as unknown[]).length >= 3;
  };
  const isFence = (f: unknown) =>
    isRecord(f) && isId(f.id) && (f.style === 'board' || f.style === 'stone') && isNumber(f.height) && typeof f.closed === 'boolean' &&
    isArrayOf(f.points, isVec2) && (f.points as unknown[]).length >= (f.closed ? 3 : 2) &&
    (f.openings === undefined || isArrayOf(f.openings, isFenceOpening));
  const isFenceOpening = (o: unknown) =>
    isRecord(o) && isId(o.id) && (o.style === 'gate.single' || o.style === 'gate.double' || o.style === 'gap.stone') &&
    isNumber(o.offset) && isNumber(o.width) && o.width > 0;
  const isItem = (i: unknown) =>
    isRecord(i) && isId(i.id) && isId(i.catalogId) && isVec2(i.position) && isNumber(i.rotationDeg) && isRecord(i.options);
  const isTerrain = (t: unknown) =>
    isRecord(t) &&
    isNumber(t.cellSize) &&
    t.cellSize > 0 &&
    isRecord(t.heights) &&
    Object.entries(t.heights).every(([key, height]) => /^-?\d+,-?\d+$/.test(key) && isNumber(height));
  return isArrayOf(yard.surfaces, isSurface) && isArrayOf(yard.fences, isFence) && isArrayOf(yard.items, isItem) && isTerrain(yard.terrain);
}
