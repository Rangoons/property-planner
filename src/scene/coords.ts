import { Vector3 } from 'three';
import type { Vec3 } from '../core/camera';

/**
 * The one place plan coordinates become Three.js coordinates (SPEC.md §6).
 * Plan x is east and y is north; Three.js uses y for up. North maps to -z
 * so that the plan isn't mirrored when seen from above.
 */
export function toThree(point: Vec3, out = new Vector3()): Vector3 {
  return out.set(point.x, point.height, -point.y);
}

/**
 * A plan rotation (clockwise from above, in degrees) as a rotation about
 * Three.js's y axis, in radians. Three.js turns counterclockwise from above.
 */
export function toThreeYaw(rotationDeg: number): number {
  return (-rotationDeg * Math.PI) / 180;
}
