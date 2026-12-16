import type { Vec2 } from './model';

/** Points snap to a 6" grid. */
export const GRID_SIZE = 0.5;

export function snapToGrid(point: Vec2): Vec2 {
  const snap = (n: number) => Math.round(n / GRID_SIZE) * GRID_SIZE + 0; // + 0 turns -0 into 0
  return { x: snap(point.x), y: snap(point.y) };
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

/** Formats an area in square feet, rounded to a whole number: `120 sq ft`. */
export function formatArea(squareFeet: number): string {
  return `${Math.round(squareFeet)} sq ft`;
}
