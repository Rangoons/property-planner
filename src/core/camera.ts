// The camera, as pure view state (SPEC.md §4.3). It is not part of the
// project, so it isn't undone and doesn't change when switching plans.
import type { Vec2 } from './model';

/** Widest view: about the whole 10-acre property, in feet across the screen. */
export const MAX_VIEW_WIDTH = 800;
/** Narrowest view: about a single room, in feet across the screen. */
export const MIN_VIEW_WIDTH = 12;
/** Lowest tilt above the ground, in degrees, so the camera never dips under it. */
export const MIN_PITCH = 10;
/** How far from the middle of the property the view can be panned, in feet. */
export const PAN_LIMIT = 1000;
/** Straight down. Tilting further would flip the view over. */
export const MAX_PITCH = 90;

export interface CameraView {
  /** The point on the ground the camera looks at. */
  target: Vec2;
  /** Turn around the target, in degrees. */
  yawDeg: number;
  /** Angle above the ground, in degrees. 90 looks straight down. */
  pitchDeg: number;
  /** How many feet the screen shows from side to side at the target. */
  viewWidth: number;
}

/**
 * `current` is what is drawn now. `goal` is where it's heading; `tick` eases
 * `current` toward it so button presses move smoothly.
 */
export interface Camera {
  current: CameraView;
  goal: CameraView;
  /** The tilt that leaving top view returns to. */
  pitchBeforeTopView: number;
}

const DEFAULT_VIEW: CameraView = {
  target: { x: 0, y: 0 },
  yawDeg: 45,
  pitchDeg: 40,
  viewWidth: 80,
};

export function createCamera(): Camera {
  return { current: DEFAULT_VIEW, goal: DEFAULT_VIEW, pitchBeforeTopView: DEFAULT_VIEW.pitchDeg };
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Zooms out by `factor` (above 1) or in (below 1). */
export function zoomBy(camera: Camera, factor: number): Camera {
  const viewWidth = clamp(camera.goal.viewWidth * factor, MIN_VIEW_WIDTH, MAX_VIEW_WIDTH);
  return { ...camera, goal: { ...camera.goal, viewWidth } };
}

/** How quickly the view catches up with the goal, per second. */
const EASE_RATE = 14;

/** Moves the drawn view toward the goal after `seconds` have passed. */
export function tick(camera: Camera, seconds: number): Camera {
  const { current, goal } = camera;
  if (current === goal) return camera;

  const t = 1 - Math.exp(-EASE_RATE * seconds);
  const lerp = (a: number, b: number) => a + (b - a) * t;
  const next: CameraView = {
    target: { x: lerp(current.target.x, goal.target.x), y: lerp(current.target.y, goal.target.y) },
    yawDeg: lerp(current.yawDeg, goal.yawDeg),
    pitchDeg: lerp(current.pitchDeg, goal.pitchDeg),
    // Zoom eases by ratio, so zooming in feels as quick as zooming out.
    viewWidth: Math.exp(lerp(Math.log(current.viewWidth), Math.log(goal.viewWidth))),
  };

  const near = goal.viewWidth / 1000;
  const arrived =
    Math.abs(next.target.x - goal.target.x) < near &&
    Math.abs(next.target.y - goal.target.y) < near &&
    Math.abs(next.yawDeg - goal.yawDeg) < 0.1 &&
    Math.abs(next.pitchDeg - goal.pitchDeg) < 0.1 &&
    Math.abs(next.viewWidth - goal.viewWidth) < near;
  return { ...camera, current: arrived ? goal : next };
}

/** Step views look across a corner, as in The Sims: 45°, 135°, 225°, 315°. */
const STEP_OFFSET = 45;

/** Turns to the next step view to the right (1) or left (-1). */
export function rotateStep(camera: Camera, direction: 1 | -1): Camera {
  const steps = (camera.goal.yawDeg - STEP_OFFSET) / 90;
  // Nudge so a view already on a step moves a full quarter turn.
  const next = direction > 0 ? Math.floor(steps + 1e-6) + 1 : Math.ceil(steps - 1e-6) - 1;
  return { ...camera, goal: { ...camera.goal, yawDeg: next * 90 + STEP_OFFSET } };
}

/** Turns and tilts the view directly, as during a drag, in degrees. */
export function orbit(camera: Camera, yawDeg: number, pitchDeg: number): Camera {
  const turn = (view: CameraView): CameraView => ({
    ...view,
    yawDeg: view.yawDeg + yawDeg,
    pitchDeg: clamp(view.pitchDeg + pitchDeg, MIN_PITCH, MAX_PITCH),
  });
  return { ...camera, current: turn(camera.current), goal: turn(camera.goal) };
}

/** A point or direction in plan coordinates, with height above the ground. */
export interface Vec3 {
  x: number;
  y: number;
  height: number;
}

export interface Lens {
  /** Vertical field of view, in degrees. */
  fovDeg: number;
  /** Screen width over height. */
  aspect: number;
}

export interface CameraPose {
  eye: Vec3;
  target: Vec3;
  /** Which way is up on screen. Set from the yaw, so straight down never flips. */
  up: Vec3;
}

const toRadians = (deg: number) => (deg * Math.PI) / 180;

/**
 * The direction the camera faces along the ground, as a unit vector on the
 * plan. At a yaw of 0 it faces north (+y); more yaw turns it counterclockwise.
 */
export function cameraFacing(yawDeg: number): Vec2 {
  const yaw = toRadians(yawDeg);
  return { x: -Math.sin(yaw), y: Math.cos(yaw) };
}

/** Where to put a camera with the given lens to show the view. */
export function cameraPose(view: CameraView, lens: Lens): CameraPose {
  const halfWidthTan = Math.tan(toRadians(lens.fovDeg) / 2) * lens.aspect;
  const distance = view.viewWidth / (2 * halfWidthTan);
  const pitch = toRadians(view.pitchDeg);
  const ahead = cameraFacing(view.yawDeg);
  const back = distance * Math.cos(pitch);
  return {
    eye: {
      x: view.target.x - ahead.x * back,
      y: view.target.y - ahead.y * back,
      height: distance * Math.sin(pitch),
    },
    target: { x: view.target.x, y: view.target.y, height: 0 },
    up: {
      x: ahead.x * Math.sin(pitch),
      y: ahead.y * Math.sin(pitch),
      height: Math.cos(pitch),
    },
  };
}

/** Whether the camera is looking, or heading to look, straight down. */
export function isTopView(camera: Camera): boolean {
  return camera.goal.pitchDeg === MAX_PITCH;
}

/** Switches between looking straight down and the 3D view it came from. */
export function toggleTopView(camera: Camera): Camera {
  if (isTopView(camera)) {
    return { ...camera, goal: { ...camera.goal, pitchDeg: camera.pitchBeforeTopView } };
  }
  return {
    ...camera,
    goal: { ...camera.goal, pitchDeg: MAX_PITCH },
    pitchBeforeTopView: camera.goal.pitchDeg,
  };
}

/**
 * Drags the ground with the pointer, as during a drag. Distances are in
 * screen widths: 0.1 is a tenth of the way across the screen.
 */
export function pan(camera: Camera, rightScreens: number, downScreens: number): Camera {
  const { yawDeg, pitchDeg, viewWidth } = camera.goal;
  const yaw = toRadians(yawDeg);
  const ahead = { x: -Math.sin(yaw), y: Math.cos(yaw) };
  const right = { x: ahead.y, y: -ahead.x };
  // Tilted views squash the ground vertically, so a screen-height covers more of it.
  const aheadFeet = (downScreens * viewWidth) / Math.sin(toRadians(pitchDeg));
  const rightFeet = -rightScreens * viewWidth;
  const dx = right.x * rightFeet + ahead.x * aheadFeet;
  const dy = right.y * rightFeet + ahead.y * aheadFeet;
  const move = (view: CameraView): CameraView => ({
    ...view,
    target: {
      x: clamp(view.target.x + dx, -PAN_LIMIT, PAN_LIMIT),
      y: clamp(view.target.y + dy, -PAN_LIMIT, PAN_LIMIT),
    },
  });
  return { ...camera, current: move(camera.current), goal: move(camera.goal) };
}

/** The parts of a browser wheel event that tell a trackpad from a mouse. */
export interface WheelInput {
  deltaX: number;
  deltaY: number;
  /** 0 for pixels, 1 for lines, 2 for pages. */
  deltaMode: number;
  /** Chrome sets this for a trackpad pinch. */
  ctrlKey: boolean;
  /** Chrome's older wheel value: whole multiples of 120 for a mouse wheel. */
  wheelDeltaY: number;
}

export type WheelGesture =
  | { kind: 'zoom'; factor: number }
  | { kind: 'pan'; rightPx: number; downPx: number };

/** Zoom change for one mouse wheel notch. */
const WHEEL_STEP = 1.2;
/** Zoom change per pixel of trackpad pinch. */
const PINCH_RATE = 0.01;

/**
 * Turns a wheel event into a camera gesture: a trackpad pinch zooms, a
 * two-finger trackpad drag pans, and a mouse wheel zooms.
 */
export function readWheel(input: WheelInput): WheelGesture {
  if (input.ctrlKey) return { kind: 'zoom', factor: Math.exp(input.deltaY * PINCH_RATE) };
  if (input.deltaMode !== 0) return { kind: 'zoom', factor: WHEEL_STEP ** Math.sign(input.deltaY) };
  const isMouseWheel = input.deltaX === 0 && input.wheelDeltaY !== 0 && input.wheelDeltaY % 120 === 0;
  if (isMouseWheel) return { kind: 'zoom', factor: WHEEL_STEP ** (-input.wheelDeltaY / 120) };
  return { kind: 'pan', rightPx: -input.deltaX, downPx: -input.deltaY };
}
