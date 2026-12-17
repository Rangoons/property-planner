import { describe, expect, it } from 'vitest';
import { createEditor } from './editor';
import { drawRoom, play, playSession, sequentialIds, type SessionStep } from './testing/session';

const p = (x: number, y: number) => ({ x, y });
const next: SessionStep = { command: { type: 'setupNext' } };

// Upload a 1000 × 800 pixel image, scale it, turn it, and name the plan.
const propertySetup: SessionStep[] = [
  { command: { type: 'setupImage', imageId: 'img-1', width: 1000, height: 800 } },
  next,
  { command: { type: 'placeScalePoint', point: p(550, 400) } },
  { command: { type: 'placeScalePoint', point: p(650, 400) } },
  { typed: '52' },
  next,
  { command: { type: 'setSetupRotation', rotationDeg: 90 } },
  next,
  { command: { type: 'setSetupPlanName', name: 'As it is' } },
  next,
];

describe('the satellite image view setting', () => {
  it('shows the satellite image by default', () => {
    expect(playSession(propertySetup).satelliteShown()).toBe(true);
  });

  it('can be switched to plain grass and back', () => {
    const off = playSession([...propertySetup, { satelliteShown: false }]);
    expect(off.satelliteShown()).toBe(false);
    const on = playSession([...propertySetup, { satelliteShown: false }, { satelliteShown: true }]);
    expect(on.satelliteShown()).toBe(true);
  });

  it('keeps the image in the site while it is off', () => {
    const q = playSession([...propertySetup, { satelliteShown: false }]);
    expect(q.groundImage()).not.toBeNull();
    expect(q.project().site.imageId).toBe('img-1');
  });

  it('is not an undo step, does not change the project, and is not a change to save', () => {
    const before = playSession([...propertySetup, ...drawRoom(p(0, 0), p(10, 10))]);
    const project = before.project();
    const after = playSession([...propertySetup, ...drawRoom(p(0, 0), p(10, 10)), { satelliteShown: false }]);
    expect(after.project()).toEqual(project);
    expect(after.canUndo()).toBe(before.canUndo());
    const undone = playSession([
      ...propertySetup,
      ...drawRoom(p(0, 0), p(10, 10)),
      { satelliteShown: false },
      'undo',
    ]);
    expect(undone.satelliteShown()).toBe(false);
    expect(undone.project().plans[0]?.levels[0]?.rooms).toHaveLength(0);
  });

  it('leaves the project object alone, so autosave has nothing to save', () => {
    const editor = createEditor({ newId: sequentialIds() });
    play(editor, propertySetup);
    const project = editor.query.project();
    play(editor, [{ satelliteShown: false }, { satelliteShown: true }]);
    expect(editor.query.project()).toBe(project);
  });

  it('has no effect when no image has been set up', () => {
    const q = playSession([{ command: { type: 'cancelSetup' } }, { satelliteShown: false }]);
    expect(q.groundImage()).toBeNull();
    expect(q.satelliteShown()).toBe(true);
  });
});
