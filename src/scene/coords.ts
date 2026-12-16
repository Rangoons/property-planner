import type { Vec2 } from '../core/model';

// The one place plan coordinates meet Three.js coordinates. The plan is
// (x, y) on the ground in feet; Three.js has y up, so plan y is Three.js z.

export function toScene(point: Vec2, height = 0): [number, number, number] {
  return [point.x, height, point.y];
}

export function fromScene(point: { x: number; z: number }): Vec2 {
  return { x: point.x, y: point.z };
}

/** Three.js rotation about its y axis for a plan direction angle (radians, x toward y). */
export function sceneYaw(planAngle: number): number {
  return -planAngle;
}
