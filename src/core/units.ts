import type { Vec2 } from './model';

/** Points snap to a 6" grid. */
export const GRID_SIZE = 0.5;

/** A distance along a wall or fence snapped to the grid. */
export const snapOffset = (n: number) => Math.round(n / GRID_SIZE) * GRID_SIZE + 0;

export function snapToGrid(point: Vec2): Vec2 {
  const snap = (n: number) => Math.round(n / GRID_SIZE) * GRID_SIZE + 0; // + 0 turns -0 into 0
  return { x: snap(point.x), y: snap(point.y) };
}

const NUMBER = String.raw`(\d+(?:\.\d*)?|\.\d+)`;
const FEET_MARK = String.raw`(?:'|ft\.?|feet|foot)`;
const INCH_MARK = String.raw`(?:"|''|in\.?|inch|inches)`;
const FEET_AND_INCHES = new RegExp(
  String.raw`^${NUMBER}\s*${FEET_MARK}\s*(?:${NUMBER}\s*(?:${INCH_MARK})?)?$`,
  'i',
);
const PLAIN = new RegExp(String.raw`^${NUMBER}$`);
const INCHES_ONLY = new RegExp(String.raw`^${NUMBER}\s*${INCH_MARK}$`, 'i');

/**
 * Reads a typed size in feet: `12`, `12.5`, `12'6"`, `12' 6"`, `150"`,
 * `12 ft`, `12 ft 6 in`. Returns null for anything else, and for sizes
 * that aren't above zero.
 */
export function parseLength(text: string): number | null {
  const trimmed = text.trim();
  let feet: number | null = null;
  let match: RegExpExecArray | null;
  if ((match = PLAIN.exec(trimmed))) {
    feet = Number(match[1]);
  } else if ((match = INCHES_ONLY.exec(trimmed))) {
    feet = Number(match[1]) / 12;
  } else if ((match = FEET_AND_INCHES.exec(trimmed))) {
    const inches = match[2] === undefined ? 0 : Number(match[2]);
    if (inches >= 12) return null;
    feet = Number(match[1]) + inches / 12;
  }
  return feet !== null && Number.isFinite(feet) && feet > 0 ? feet : null;
}

/**
 * Formats feet as feet and inches, rounded to the nearest inch:
 * `12' 6"`, `12'`, `6"`.
 */
export function formatLength(feet: number): string {
  const totalInches = Math.round(Math.abs(feet) * 12);
  const sign = feet < 0 && totalInches > 0 ? '-' : '';
  const ft = Math.floor(totalInches / 12);
  const inches = totalInches % 12;
  if (ft === 0) return `${sign}${inches}"`;
  if (inches === 0) return `${sign}${ft}'`;
  return `${sign}${ft}' ${inches}"`;
}

/** Formats an area in square feet, rounded to a whole number with thousands separators: `1,200 sq ft`. */
export function formatArea(squareFeet: number): string {
  return `${Math.round(squareFeet).toLocaleString('en-US')} sq ft`;
}

/** Formats a total length in whole feet with thousands separators: `1,240 ft`. */
export function formatTotalLength(feet: number): string {
  return `${Math.round(feet).toLocaleString('en-US')} ft`;
}
