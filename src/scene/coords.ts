import { Vector3 } from 'three';
import type { Vec3 } from '../core/camera';
import type { Vec2 } from '../core/model';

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

/** A plan point at a height, as a Three.js position tuple. */
export function toScene(point: Vec2, height = 0): [number, number, number] {
  return [point.x, height, -point.y];
}

/** A point on the Three.js ground back in plan coordinates. */
export function fromScene(point: { x: number; z: number }): Vec2 {
  return { x: point.x, y: -point.z };
}

/**
 * Three.js rotation about its y axis that turns +x to a plan direction
 * (radians from plan +x toward plan +y). With north at -z this is the same angle.
 */
export function sceneYaw(planAngle: number): number {
  return planAngle;
}
