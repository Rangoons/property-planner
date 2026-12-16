// Property setup: the step-by-step flow that places the satellite image
// as the ground (SPEC.md §4.2). Its progress is session state, not part of
// the project; finishing it writes the project's site.
import type { Id, Project, Site, Vec2 } from './model';

export type SetupStep = 'image' | 'scale' | 'rotate' | 'name';

export interface PixelSize {
  width: number;
  height: number;
}

export interface SetupState {
  steps: readonly SetupStep[];
  stepIndex: number;
  imageId: Id | null;
  /** The image's size in pixels. */
  imageSize: PixelSize | null;
  /** Up to two points clicked on the image, in image pixels. */
  scalePoints: Vec2[];
  /** The typed distance between the scale points, in feet. */
  distanceFeet: number | null;
  rotationDeg: number;
  planName: string;
  /**
   * When the setup is run again on the same image, the scale already set
   * and the image pixel at the plan origin. Used until new points are clicked.
   */
  kept: { feetPerPixel: number; anchor: Vec2 } | null;
}

/**
 * Opens the setup. The first time it ends by naming the first plan; run
 * again on a project that has an image, it starts from the current site
 * and leaves the plans alone.
 */
export function startSetup(site?: Site): SetupState {
  const fresh: SetupState = {
    steps: ['image', 'scale', 'rotate', 'name'],
    stepIndex: 0,
    imageId: null,
    imageSize: null,
    scalePoints: [],
    distanceFeet: null,
    rotationDeg: 0,
    planName: 'Today',
    kept: null,
  };
  if (!site || site.imageId === null || !site.imageSize) return fresh;

  // Invert the placement in finishSetup to find the pixel at the origin.
  // Image pixels run down the screen; plan y runs north (up the image).
  const fromCenter = rotate({ x: -site.offset.x, y: -site.offset.y }, -site.rotationDeg);
  const anchor = {
    x: site.imageSize.width / 2 + fromCenter.x / site.feetPerPixel,
    y: site.imageSize.height / 2 - fromCenter.y / site.feetPerPixel,
  };
  return {
    ...fresh,
    steps: ['image', 'scale', 'rotate'],
    imageId: site.imageId,
    imageSize: site.imageSize,
    rotationDeg: site.rotationDeg,
    kept: { feetPerPixel: site.feetPerPixel, anchor },
  };
}

/** A new image needs a new scale. */
export function chooseImage(setup: SetupState, imageId: Id, imageSize: PixelSize): SetupState {
  return { ...setup, imageId, imageSize, scalePoints: [], distanceFeet: null, kept: null };
}

/** Where the scale comes from: clicked points and a distance, or what was kept. */
function scaleAndAnchor(setup: SetupState): { feetPerPixel: number; anchor: Vec2 } | null {
  if (setup.scalePoints.length === 0) return setup.kept;
  const [a, b] = setup.scalePoints;
  if (!a || !b || setup.distanceFeet === null) return null;
  const pixels = Math.hypot(b.x - a.x, b.y - a.y);
  if (pixels === 0) return null;
  return {
    feetPerPixel: setup.distanceFeet / pixels,
    anchor: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
  };
}

/** Feet per image pixel, or null until two points and a distance are given. */
export function feetPerPixel(setup: SetupState): number | null {
  return scaleAndAnchor(setup)?.feetPerPixel ?? null;
}

/** Reads a distance typed as a plain number of feet, such as `52`. */
export function parsePlainFeet(text: string): number | null {
  const match = /^\s*(\d+(?:\.\d+)?|\.\d+)\s*(?:ft|feet|')?\s*$/i.exec(text);
  if (!match?.[1]) return null;
  const feet = Number(match[1]);
  return feet > 0 ? feet : null;
}

export function placeScalePoint(setup: SetupState, point: Vec2): SetupState {
  // A third click starts a new pair.
  const scalePoints = setup.scalePoints.length >= 2 ? [point] : [...setup.scalePoints, point];
  return { ...setup, scalePoints };
}

export function currentStep(setup: SetupState): SetupStep {
  const step = setup.steps[setup.stepIndex];
  if (!step) throw new Error(`Setup step ${setup.stepIndex} not found`);
  return step;
}

/** Whether the current step has what it needs to move on. */
export function stepIsDone(setup: SetupState): boolean {
  switch (currentStep(setup)) {
    case 'image':
      return setup.imageId !== null && setup.imageSize !== null;
    case 'scale':
      return feetPerPixel(setup) !== null;
    case 'rotate':
      return true;
    case 'name':
      return setup.planName.trim() !== '';
  }
}

/** An angle in degrees, brought into the range (-180, 180]. */
export function normalizeDegrees(deg: number): number {
  const turned = ((deg % 360) + 360) % 360;
  return turned > 180 ? turned - 360 : turned;
}

/** Rotates a plan vector (x east, y north) clockwise as seen from above. */
export function rotate(v: Vec2, deg: number): Vec2 {
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return { x: v.x * cos + v.y * sin, y: -v.x * sin + v.y * cos };
}

/**
 * Writes the setup into the project's site and, the first time, names the
 * first plan. The middle of the scale points lands on the plan origin, so the house
 * starts at the center of the scene.
 */
export function finishSetup(project: Project, setup: SetupState): Project {
  const placement = scaleAndAnchor(setup);
  const size = setup.imageSize;
  if (!placement || !size || setup.imageId === null) return project;

  const { feetPerPixel: scale, anchor } = placement;
  // Image pixels run down the screen, and the image's top is north, so a
  // pixel offset becomes a plan offset with y flipped.
  const fromCenter = rotate(
    { x: (anchor.x - size.width / 2) * scale, y: -(anchor.y - size.height / 2) * scale },
    setup.rotationDeg,
  );
  const site: Site = {
    imageId: setup.imageId,
    imageSize: size,
    feetPerPixel: scale,
    rotationDeg: setup.rotationDeg,
    offset: { x: -fromCenter.x, y: -fromCenter.y },
  };

  const planName = setup.planName.trim();
  const [firstPlan] = project.plans;
  const plans =
    setup.steps.includes('name') && planName && firstPlan
      ? project.plans.map((p) => (p.id === firstPlan.id ? { ...p, name: planName } : p))
      : project.plans;

  return { ...project, site, plans };
}
