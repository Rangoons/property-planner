// "Last exported N days ago" and the weekly reminder (SPEC.md §4.8).
// Browsers can clear a site's data, so an export is the only safe copy.
import type { Project } from './model';

export const REMINDER_INTERVAL_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ExportStatus {
  /** For the menu, e.g. "Last exported 3 days ago". */
  label: string;
  /** Whether to show the gentle reminder to export. */
  remind: boolean;
}

/**
 * Where the project stands on exports at `now`. The reminder is due a week
 * after the last export or `snoozedAt`, whichever is later, if the project
 * has any work in it. The shell keeps `snoozedAt`: when the reminder was
 * last dismissed, or when the app first ran, so a project that has never
 * been exported gets a week's grace too. Without either, it is due at once.
 */
export function exportStatus(project: Project, now: Date, snoozedAt?: string): ExportStatus {
  const exported = parseTime(project.lastExportedAt);
  const label = exported === undefined ? 'Last exported: Never' : `Last exported ${daysAgo(now.getTime() - exported)}`;
  const since = Math.max(exported ?? -Infinity, parseTime(snoozedAt) ?? -Infinity);
  const due = now.getTime() - since >= REMINDER_INTERVAL_DAYS * DAY_MS;
  return { label, remind: due && hasWork(project) };
}

/** A time in ms, or undefined when there is none or it can't be read. */
function parseTime(iso: string | undefined): number | undefined {
  if (iso === undefined) return undefined;
  const time = Date.parse(iso);
  return Number.isNaN(time) ? undefined : time;
}

function daysAgo(ms: number): string {
  const days = Math.floor(ms / DAY_MS);
  if (days <= 0) return 'today';
  return days === 1 ? '1 day ago' : `${days} days ago`;
}

/** Whether losing the project would lose anything: an image or anything drawn. */
function hasWork(project: Project): boolean {
  if (project.site.imageId !== null) return true;
  return project.plans.some((plan) =>
    plan.levels.some((level) => level.corners.length > 0 || level.items.length > 0),
  );
}
