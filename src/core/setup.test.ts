import { describe, expect, it } from 'vitest';
import { playSession, type SessionStep } from './testing/session';

// A 1000 × 800 pixel satellite screenshot.
const uploadImage: SessionStep = {
  command: { type: 'setupImage', imageId: 'img-1', width: 1000, height: 800 },
};
const next: SessionStep = { command: { type: 'setupNext' } };

/** Clicks two points 100 pixels apart, centered on pixel (600, 400). */
const clickScalePoints: SessionStep[] = [
  { command: { type: 'placeScalePoint', point: { x: 550, y: 400 } } },
  { command: { type: 'placeScalePoint', point: { x: 650, y: 400 } } },
];

describe('setting the scale', () => {
  it('works out feet per pixel from two clicked points and a typed distance', () => {
    const query = playSession([uploadImage, next, ...clickScalePoints, { typed: '52' }]);

    expect(query.setup()?.feetPerPixel).toBeCloseTo(0.52);
  });
});

describe('the setup steps', () => {
  it('opens on the image step for a new project', () => {
    const query = playSession([]);

    expect(query.setup()?.step).toBe('image');
    expect(query.setup()?.steps).toEqual(['image', 'scale', 'rotate', 'name']);
  });

  it('only moves on once the step is done', () => {
    const query = playSession([next, uploadImage, next, next, ...clickScalePoints, next, { typed: '52' }, next]);

    expect(query.setup()?.step).toBe('rotate');
  });

  it('can go back a step', () => {
    const query = playSession([uploadImage, next, { command: { type: 'setupBack' } }]);

    expect(query.setup()?.step).toBe('image');
    expect(query.setup()?.canGoBack).toBe(false);
  });

  it('does not accept a distance that is not a plain number', () => {
    const query = playSession([uploadImage, next, ...clickScalePoints, { typed: 'about fifty' }]);

    expect(query.setup()?.feetPerPixel).toBeNull();
    expect(query.setup()?.canGoNext).toBe(false);
  });
});

describe('finishing the setup', () => {
  // Rotated a quarter turn clockwise.
  const fullSetup: SessionStep[] = [
    uploadImage,
    next,
    ...clickScalePoints,
    { typed: '52' },
    next,
    { command: { type: 'setSetupRotation', rotationDeg: 90 } },
    next,
    { command: { type: 'setSetupPlanName', name: 'As it is' } },
    next,
  ];

  it('closes the setup and names the first plan', () => {
    const query = playSession(fullSetup);

    expect(query.setup()).toBeNull();
    expect(query.activePlan().name).toBe('As it is');
  });

  it('names the first plan "Today" by default', () => {
    const query = playSession([uploadImage, next, ...clickScalePoints, { typed: '52' }, next, next, next]);

    expect(query.activePlan().name).toBe('Today');
  });

  it('places the image so the middle of the scale points sits at the plan origin', () => {
    const site = playSession(fullSetup).project().site;

    expect(site.imageId).toBe('img-1');
    expect(site.imageSize).toEqual({ width: 1000, height: 800 });
    expect(site.feetPerPixel).toBeCloseTo(0.52);
    expect(site.rotationDeg).toBe(90);
    // The scale points' middle is 100 px (52 ft) east of the image's center.
    // Turned a quarter clockwise, that is 52 ft south (-y), so the image's
    // center sits 52 ft north of the origin.
    expect(site.offset.x).toBeCloseTo(0);
    expect(site.offset.y).toBeCloseTo(52);
  });

  it('treats the top of the image as north', () => {
    const site = playSession([
      uploadImage,
      next,
      { command: { type: 'placeScalePoint', point: { x: 450, y: 500 } } },
      { command: { type: 'placeScalePoint', point: { x: 550, y: 500 } } },
      { typed: '52' },
      next,
      next,
      next,
    ]).project().site;

    // The scale points' middle is 100 px (52 ft) below the image's center,
    // which is south, so the image's center sits 52 ft north of the origin.
    expect(site.offset.x).toBeCloseTo(0);
    expect(site.offset.y).toBeCloseTo(52);
  });

  it('shows the image on the ground at its size in feet', () => {
    const image = playSession(fullSetup).groundImage();

    expect(image).toEqual({
      imageId: 'img-1',
      center: { x: expect.closeTo(0), y: expect.closeTo(52) },
      widthFeet: expect.closeTo(520),
      heightFeet: expect.closeTo(416),
      rotationDeg: 90,
    });
  });

  it('shows no image on the ground before the setup is done', () => {
    expect(playSession([uploadImage]).groundImage()).toBeNull();
  });
});

describe('rotating the image', () => {
  it('keeps the angle between -180 and 180 degrees', () => {
    const query = playSession([{ command: { type: 'setSetupRotation', rotationDeg: 270 } }]);

    expect(query.setup()?.rotationDeg).toBe(-90);
  });
});

describe('running the setup again', () => {
  const firstRun: SessionStep[] = [
    uploadImage,
    next,
    ...clickScalePoints,
    { typed: '52' },
    next,
    { command: { type: 'setSetupRotation', rotationDeg: 90 } },
    next,
    next,
  ];
  const openSetup: SessionStep = { command: { type: 'openSetup' } };

  it('skips naming the plan and leaves the plans intact', () => {
    const before = playSession(firstRun);
    const planId = before.activePlan().id;
    const renamed: SessionStep = { command: { type: 'renamePlan', planId, name: 'New kitchen A' } };
    const plansBefore = playSession([...firstRun, renamed]).plans();

    const query = playSession([...firstRun, renamed, openSetup, next, next, next]);

    expect(query.setup()).toBeNull();
    expect(query.plans()).toEqual(plansBefore);
  });

  it('starts from the current image and alignment', () => {
    const setup = playSession([...firstRun, openSetup]).setup();

    expect(setup?.steps).toEqual(['image', 'scale', 'rotate']);
    expect(setup?.imageId).toBe('img-1');
    expect(setup?.rotationDeg).toBe(90);
    expect(setup?.feetPerPixel).toBeCloseTo(0.52);
  });

  it('realigns the image around the same spot', () => {
    const site = playSession([
      ...firstRun,
      openSetup,
      next,
      next,
      { command: { type: 'setSetupRotation', rotationDeg: 0 } },
      next,
    ]).project().site;

    expect(site.rotationDeg).toBe(0);
    expect(site.feetPerPixel).toBeCloseTo(0.52);
    // Unrotated, the scale points' middle is 52 ft right of the image's center.
    expect(site.offset.x).toBeCloseTo(-52);
    expect(site.offset.y).toBeCloseTo(0);
  });

  it('asks for the scale again when the image is replaced', () => {
    const query = playSession([
      ...firstRun,
      openSetup,
      { command: { type: 'setupImage', imageId: 'img-2', width: 500, height: 500 } },
      next,
    ]);

    expect(query.setup()?.feetPerPixel).toBeNull();
    expect(query.setup()?.canGoNext).toBe(false);
  });

  it('changes nothing when cancelled', () => {
    const siteBefore = playSession(firstRun).project().site;

    const query = playSession([
      ...firstRun,
      openSetup,
      { command: { type: 'setupImage', imageId: 'img-2', width: 500, height: 500 } },
      { command: { type: 'cancelSetup' } },
    ]);

    expect(query.setup()).toBeNull();
    expect(query.project().site).toEqual(siteBefore);
  });
});
