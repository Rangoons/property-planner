import type { Vec2 } from '../core/model';

// The one place plan coordinates become Three.js coordinates. The plan is
// (x, y) in feet on the ground; Three.js has y up, so plan y is Three.js z.
// Seen from above, plan x points right and plan y points down the screen.

export function toThree(point: Vec2, height = 0): [number, number, number] {
  return [point.x, height, point.y];
}

/**
 * A plan rotation (clockwise from above, in degrees) as a rotation about
 * Three.js's y axis, in radians.
 */
export function toThreeYaw(rotationDeg: number): number {
  return (-rotationDeg * Math.PI) / 180;
}
