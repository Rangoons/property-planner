import { describe, expect, it } from 'vitest';
import { cameraPose, createCamera, isTopView, orbit, pan, readWheel, rotateStep, tick, toggleTopView, zoomBy } from './camera';

describe('zooming', () => {
  it('stops at about 800 ft across, the whole property', () => {
    const camera = zoomBy(createCamera(), 1000);
    expect(camera.goal.viewWidth).toBe(800);
  });

  it('stops at about a single room across', () => {
    const camera = zoomBy(createCamera(), 1 / 1000);
    expect(camera.goal.viewWidth).toBe(12);
  });
});

describe('moving smoothly', () => {
  it('eases the drawn view toward the goal, arriving within half a second', () => {
    const start = createCamera();
    const zoomed = zoomBy(start, 2);

    const partway = tick(zoomed, 0.05);
    expect(partway.current.viewWidth).toBeGreaterThan(start.current.viewWidth);
    expect(partway.current.viewWidth).toBeLessThan(zoomed.goal.viewWidth);

    let camera = zoomed;
    for (let i = 0; i < 30; i++) camera = tick(camera, 1 / 60);
    expect(camera.current).toEqual(camera.goal);
  });

  it('returns the same camera when there is nowhere to go', () => {
    const camera = createCamera();
    expect(tick(camera, 1 / 60)).toBe(camera);
  });
});

describe('rotating in 90° steps', () => {
  it('turns a quarter turn each press, starting from a corner view', () => {
    const camera = createCamera();
    expect(camera.goal.yawDeg).toBe(45);
    expect(rotateStep(camera, 1).goal.yawDeg).toBe(135);
    expect(rotateStep(camera, -1).goal.yawDeg).toBe(-45);
  });

  it('adds up quick presses instead of dropping them mid-turn', () => {
    const camera = rotateStep(rotateStep(createCamera(), 1), 1);
    expect(camera.goal.yawDeg).toBe(225);
  });

  it('snaps to the next corner view after a free orbit', () => {
    const orbited = orbit(createCamera(), 15, 0);
    expect(orbited.goal.yawDeg).toBe(60);
    expect(rotateStep(orbited, 1).goal.yawDeg).toBe(135);
    expect(rotateStep(orbited, -1).goal.yawDeg).toBe(45);
  });
});

describe('staying above ground', () => {
  it("can't tilt down to the ground or past straight down", () => {
    expect(orbit(createCamera(), 0, -500).goal.pitchDeg).toBe(10);
    expect(orbit(createCamera(), 0, 500).goal.pitchDeg).toBe(90);
    expect(orbit(createCamera(), 0, 500).current.pitchDeg).toBe(90);
  });
});

describe('the camera pose', () => {
  // A 90° lens on a square screen sees exactly twice its distance across.
  const lens = { fovDeg: 90, aspect: 1 };

  it('sits high enough to show the whole view width', () => {
    const view = { target: { x: 10, y: 20 }, yawDeg: 45, pitchDeg: 90, viewWidth: 800 };
    const pose = cameraPose(view, lens);
    expect(pose.eye.x).toBeCloseTo(10);
    expect(pose.eye.y).toBeCloseTo(20);
    expect(pose.eye.height).toBeCloseTo(400);
    expect(pose.target).toEqual({ x: 10, y: 20, height: 0 });
  });

  it('looks across the ground from behind the target, south of it at a yaw of 0', () => {
    const view = { target: { x: 0, y: 0 }, yawDeg: 0, pitchDeg: 45, viewWidth: 200 };
    const pose = cameraPose(view, lens);
    expect(pose.eye.x).toBeCloseTo(0);
    expect(pose.eye.y).toBeCloseTo(-70.71);
    expect(pose.eye.height).toBeCloseTo(70.71);
  });

  it('keeps north at the top of the screen when looking straight down at a yaw of 0', () => {
    const view = { target: { x: 0, y: 0 }, yawDeg: 0, pitchDeg: 90, viewWidth: 200 };
    const { up } = cameraPose(view, lens);
    expect(up.x).toBeCloseTo(0);
    expect(up.y).toBeCloseTo(1);
    expect(up.height).toBeCloseTo(0);
  });

  it('uses the width of a wide screen', () => {
    const view = { target: { x: 0, y: 0 }, yawDeg: 0, pitchDeg: 90, viewWidth: 800 };
    // A 90° vertical lens on a 2:1 screen sees tan(atan(2)) * 2 = 4 times its distance across.
    expect(cameraPose(view, { fovDeg: 90, aspect: 2 }).eye.height).toBeCloseTo(200);
  });
});

describe('top view', () => {
  it('looks straight down, and pressing again returns to the 3D view', () => {
    const tilted = orbit(createCamera(), 0, 20);
    expect(isTopView(tilted)).toBe(false);

    const top = toggleTopView(tilted);
    expect(top.goal.pitchDeg).toBe(90);
    expect(isTopView(top)).toBe(true);

    const back = toggleTopView(top);
    expect(back.goal.pitchDeg).toBe(60);
    expect(isTopView(back)).toBe(false);
  });

  it('keeps the zoom and the direction north faces', () => {
    const camera = zoomBy(rotateStep(createCamera(), 1), 2);
    const top = toggleTopView(camera);
    expect(top.goal.yawDeg).toBe(camera.goal.yawDeg);
    expect(top.goal.viewWidth).toBe(camera.goal.viewWidth);
  });

  it('counts as left when the view is tilted away by hand', () => {
    const top = toggleTopView(createCamera());
    const tilted = orbit(top, 0, -30);
    expect(isTopView(tilted)).toBe(false);
    expect(toggleTopView(tilted).goal.pitchDeg).toBe(90);
  });

  it('returns to a usual 3D angle if top view was reached by tilting', () => {
    const tiltedFlat = orbit(createCamera(), 0, 500);
    expect(isTopView(tiltedFlat)).toBe(true);
    expect(toggleTopView(tiltedFlat).goal.pitchDeg).toBe(40);
  });
});

describe('panning', () => {
  const lookingDown = (yawDeg: number) =>
    orbit(rotateStep(zoomBy(createCamera(), 100 / 80), 1), yawDeg - 135, 90);

  it('drags the ground with the pointer', () => {
    // Looking straight down with north up, 100 ft across the screen.
    const camera = lookingDown(0);
    expect(camera.goal.viewWidth).toBe(100);

    const right = pan(camera, 0.1, 0);
    expect(right.goal.target.x).toBeCloseTo(-10);
    expect(right.goal.target.y).toBeCloseTo(0);

    const down = pan(camera, 0, 0.1);
    expect(down.goal.target.x).toBeCloseTo(0);
    expect(down.goal.target.y).toBeCloseTo(10);
  });

  it('follows the way the view is turned', () => {
    // At a yaw of 90 the camera faces west, so north is on the right.
    const right = pan(lookingDown(90), 0.1, 0);
    expect(right.goal.target.x).toBeCloseTo(0);
    expect(right.goal.target.y).toBeCloseTo(-10);
  });

  it('stays over the property', () => {
    const camera = pan(lookingDown(0), 1000, -1000);
    expect(camera.goal.target.x).toBe(-1000);
    expect(camera.goal.target.y).toBe(-1000);
  });
});

describe('reading the scroll wheel and trackpad', () => {
  it('zooms on a trackpad pinch, which Chrome sends as a wheel with Ctrl held', () => {
    const spread = readWheel({ deltaX: 0, deltaY: -10, deltaMode: 0, ctrlKey: true, wheelDeltaY: 30 });
    expect(spread.kind).toBe('zoom');
    if (spread.kind === 'zoom') expect(spread.factor).toBeLessThan(1);

    const pinch = readWheel({ deltaX: 0, deltaY: 10, deltaMode: 0, ctrlKey: true, wheelDeltaY: -30 });
    if (pinch.kind === 'zoom') expect(pinch.factor).toBeGreaterThan(1);
    else expect.unreachable();
  });

  it('pans on a two-finger trackpad drag, moving the ground with the fingers', () => {
    const drag = readWheel({ deltaX: 4, deltaY: -6, deltaMode: 0, ctrlKey: false, wheelDeltaY: 18 });
    expect(drag).toEqual({ kind: 'pan', rightPx: -4, downPx: 6 });
  });

  it('zooms one step per mouse wheel notch, out when scrolling down', () => {
    const down = readWheel({ deltaX: 0, deltaY: 100, deltaMode: 0, ctrlKey: false, wheelDeltaY: -120 });
    expect(down).toEqual({ kind: 'zoom', factor: 1.2 });

    const twoUp = readWheel({ deltaX: 0, deltaY: -200, deltaMode: 0, ctrlKey: false, wheelDeltaY: 240 });
    if (twoUp.kind === 'zoom') expect(twoUp.factor).toBeCloseTo(1 / 1.44);
    else expect.unreachable();
  });

  it('treats a wheel that scrolls by lines as a mouse wheel', () => {
    const lines = readWheel({ deltaX: 0, deltaY: 3, deltaMode: 1, ctrlKey: false, wheelDeltaY: 0 });
    expect(lines).toEqual({ kind: 'zoom', factor: 1.2 });
  });
});
