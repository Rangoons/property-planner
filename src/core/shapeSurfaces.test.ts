import { describe, expect, it } from 'vitest';
import { createEditor } from './editor';
import { snapOutdoorPoint } from './yard';
import { clickGround, drawRoom, drawShape, drawSurface, play, playSession, sequentialIds } from './testing/session';

const p = (x: number, y: number) => ({ x, y });

/** An L: 40' × 20' with a 20' × 10' bite out of one corner, 600 sq ft. */
const L = [p(0, 0), p(40, 0), p(40, 10), p(20, 10), p(20, 20), p(0, 20)];

describe('drawing a surface corner by corner', () => {
  it('makes a surface of any shape when the first corner is clicked again', () => {
    const query = playSession(drawShape(L, { material: 'surface.gravel' }));

    const [surface] = query.surfaces();
    expect(query.surfaces()).toHaveLength(1);
    expect(surface!.material).toBe('surface.gravel');
    expect(surface!.outline).toHaveLength(6);
    expect(surface!.area).toBe(600);
    expect(surface!.label).toBe('Gravel · 600 sq ft');
  });

  it('closes with Enter as well', () => {
    const query = playSession(drawShape(L, { close: 'enter' }));

    expect(query.surfaces()).toHaveLength(1);
    expect(query.surfaces()[0]!.area).toBe(600);
  });

  it('measures the area of a triangle', () => {
    const query = playSession(drawShape([p(0, 0), p(30, 0), p(0, 20)]));

    expect(query.surfaces()[0]!.area).toBe(300);
  });

  it('measures a shape drawn clockwise the same as counterclockwise', () => {
    const clockwise = playSession(drawShape([...L].reverse()));

    expect(clockwise.surfaces()[0]!.area).toBe(600);
    expect(clockwise.surfaces()[0]!.label).toBe('Gravel · 600 sq ft');
  });

  it('does nothing yet with a single click, and keeps the shape open', () => {
    const query = playSession(drawShape(L, { close: false }));

    expect(query.surfaces()).toEqual([]);
  });

  it('will not close a shape with fewer than three corners', () => {
    expect(playSession(drawShape([p(0, 0), p(10, 0)], { close: 'enter' })).surfaces()).toEqual([]);
    expect(playSession(drawShape([p(0, 0), p(10, 0)])).surfaces()).toEqual([]);
  });

  it('will not close a shape that encloses nothing', () => {
    expect(playSession(drawShape([p(0, 0), p(10, 0), p(20, 0)], { close: 'enter' })).surfaces()).toEqual([]);
  });

  it('still drags out a rectangle', () => {
    const query = playSession(drawSurface(p(0, 0), p(40, 20), 'surface.lawn'));

    expect(query.surfaces()[0]!.area).toBe(800);
  });

  it('is one undo step for the whole shape', () => {
    const drawn = drawShape(L);

    expect(playSession([...drawn, 'undo']).surfaces()).toEqual([]);
    expect(playSession([...drawn, 'undo', 'redo']).surfaces()).toHaveLength(1);
  });

  it('leaves nothing to undo until the shape is closed', () => {
    const editor = createEditor({ newId: sequentialIds() });
    play(editor, drawShape(L, { close: false }));

    expect(editor.query.canUndo()).toBe(false);
  });

  it('can start another shape right after closing one', () => {
    const query = playSession([...drawShape(L), ...drawShape([p(50, 0), p(60, 0), p(60, 10)], { close: 'enter' })]);

    expect(query.surfaces().map((s) => s.area)).toEqual([600, 50]);
  });
});

describe('the preview while drawing', () => {
  it('shows the corners so far and the running area', () => {
    const query = playSession([
      ...drawShape(L.slice(0, 3), { close: false }),
      { tool: { type: 'pointerMove', point: p(20, 10) } },
    ]);

    expect(query.surfaceToolPreview()).toMatchObject({
      kind: 'shape',
      corners: [p(0, 0), p(40, 0), p(40, 10)],
      cursor: p(20, 10),
      area: 300,
      label: "20' · 300 sq ft",
    });
  });

  it('shows just the edge length before there is an area', () => {
    const query = playSession([...drawShape([p(0, 0)], { close: false }), { tool: { type: 'pointerMove', point: p(12, 0) } }]);

    expect(query.surfaceToolPreview()).toMatchObject({ kind: 'shape', area: 0, label: "12'" });
  });

  it('shows nothing once the shape is closed', () => {
    expect(playSession(drawShape(L)).surfaceToolPreview()).toBeNull();
  });

  it('is gone after Escape, and nothing is left behind', () => {
    const query = playSession([...drawShape(L.slice(0, 4), { close: false }), 'escape']);

    expect(query.surfaceToolPreview()).toBeNull();
    expect(query.surfaces()).toEqual([]);
    expect(query.canUndo()).toBe(false);
  });

  it('starts over after Escape', () => {
    const query = playSession([...drawShape(L.slice(0, 4), { close: false }), 'escape', ...drawShape([p(0, 0), p(10, 0), p(10, 10)], { close: 'enter' })]);

    expect(query.surfaces().map((s) => s.area)).toEqual([50]);
  });

  it('is dropped by changing tools, tabs or undoing', () => {
    const open = drawShape(L.slice(0, 3), { close: false });

    expect(playSession([...open, { selectTool: 'select' }]).surfaceToolPreview()).toBeNull();
    expect(playSession([...open, { mode: 'build' }]).surfaceToolPreview()).toBeNull();
  });
});

describe('snapping outdoors', () => {
  it('snaps to a 1 ft grid, not 6 inches', () => {
    const query = playSession(drawShape([p(0.4, 0.4), p(10.6, 0.2), p(10.4, 5.6)], { close: 'enter' }));

    expect(query.surfaces()[0]!.outline).toEqual([p(0, 0), p(11, 0), p(10, 6)]);
  });

  it('follows lines at any angle', () => {
    const query = playSession(drawShape([p(0, 0), p(30, 7), p(11, 19)], { close: 'enter' }));

    expect(query.surfaces()[0]!.outline).toEqual([p(0, 0), p(30, 7), p(11, 19)]);
  });

  it('snaps to a house corner nearby, even one off the 1 ft grid', () => {
    const house = drawRoom(p(10.5, 10.5), p(30.5, 25.5));
    const query = playSession([...house, ...drawShape([p(10.9, 10.9), p(5, 5), p(5, 20)], { close: 'enter' })]);

    expect(query.surfaces()[0]!.outline).toContainEqual(p(10.5, 10.5));
  });

  it('snaps to the far corner of the house too', () => {
    const house = drawRoom(p(10.5, 10.5), p(30.5, 25.5));
    const query = playSession([...house, ...drawShape([p(40, 40), p(31, 26), p(40, 26)], { close: 'enter' })]);

    expect(query.surfaces()[0]!.outline).toContainEqual(p(30.5, 25.5));
  });

  it('leaves a point that is not near anything on the grid', () => {
    const house = drawRoom(p(10.5, 10.5), p(30.5, 25.5));
    const query = playSession([...house, ...drawShape([p(13.2, 10.4), p(5, 5), p(5, 20)], { close: 'enter' })]);

    expect(query.surfaces()[0]!.outline).toContainEqual(p(13, 10));
  });

  it('snaps to a corner of an existing surface', () => {
    // The second shape's first corner lands a little off the first shape's corner at (40, 10).
    const query = playSession([...drawShape(L), ...drawShape([p(40.3, 10.4), p(50, 10), p(50, 20)], { close: 'enter' })]);

    expect(query.surfaces()[1]!.outline).toContainEqual(p(40, 10));
  });

  it('closes by clicking near the first corner, not only exactly on it', () => {
    const query = playSession([...drawShape(L, { close: false }), ...clickGround(p(0.3, 0.2))]);

    expect(query.surfaces()).toHaveLength(1);
    expect(query.surfaces()[0]!.outline).toHaveLength(6);
  });
});

describe('holding Shift', () => {
  const shiftTo = (...points: ReturnType<typeof p>[]) => points.flatMap((point) => clickGround(point, { shift: true }));

  it('locks the next edge to the nearest 45° step', () => {
    const query = playSession([...drawShape([p(0, 0)], { close: false }), ...shiftTo(p(20, 3)), ...shiftTo(p(21, 18))]);

    // 20,3 is nearly flat: locks to 0°. From (20,0), 21,18 is nearly straight up: locks to 90°.
    expect(query.surfaceToolPreview()).toMatchObject({ corners: [p(0, 0), p(20, 0), p(20, 18)] });
  });

  it('locks to a diagonal with equal steps in both directions', () => {
    const query = playSession([...drawShape([p(0, 0)], { close: false }), { tool: { type: 'pointerMove', point: p(20, 17), shift: true } }]);

    expect(query.surfaceToolPreview()).toMatchObject({ cursor: p(19, 19) });
  });

  it('locks backwards and to the other diagonal', () => {
    const query = playSession([...drawShape([p(10, 10)], { close: false }), { tool: { type: 'pointerMove', point: p(-0.4, 20.4), shift: true } }]);

    expect(query.surfaceToolPreview()).toMatchObject({ cursor: p(0, 20) });
  });

  it('does not lock the first corner, which has nothing to lock to', () => {
    const query = playSession([{ selectTool: 'surface' }, ...clickGround(p(3, 4), { shift: true })]);

    expect(query.surfaceToolPreview()).toMatchObject({ corners: [p(3, 4)] });
  });

  it('draws free again when Shift is let go', () => {
    const query = playSession([...drawShape([p(0, 0)], { close: false }), ...shiftTo(p(20, 3)), ...clickGround(p(25, 12))]);

    expect(query.surfaceToolPreview()).toMatchObject({ corners: [p(0, 0), p(20, 0), p(25, 12)] });
  });

  it('makes a right-angled shape from loose clicks', () => {
    const query = playSession([
      ...drawShape([p(0, 0)], { close: false }),
      ...shiftTo(p(30, 2), p(31, 13), p(-0.4, 12.6)),
      ...shiftTo(p(1, 0.4)),
    ]);

    expect(query.surfaces()).toHaveLength(1);
    expect(query.surfaces()[0]!.outline).toEqual([p(0, 0), p(30, 0), p(30, 13), p(0, 13)]);
    expect(query.surfaces()[0]!.area).toBe(390);
  });
});

describe('the outdoor snapping rule', () => {
  it('snaps to the 1 ft grid', () => {
    expect(snapOutdoorPoint(p(3.4, -2.6))).toEqual(p(3, -3));
  });

  it('prefers the nearest anchor within reach, and ignores one out of reach', () => {
    const anchors = [p(10.5, 10.5), p(10.9, 10.4)];

    expect(snapOutdoorPoint(p(10.8, 10.4), { anchors })).toEqual(p(10.9, 10.4));
    expect(snapOutdoorPoint(p(12.2, 10.4), { anchors })).toEqual(p(12, 10));
  });

  it('locks to 45° steps from the previous point only when asked', () => {
    const from = p(0.5, 0.5);

    expect(snapOutdoorPoint(p(10, 3), { from, lock45: true })).toEqual(p(10, 0.5));
    expect(snapOutdoorPoint(p(10, 3), { from })).toEqual(p(10, 3));
    expect(snapOutdoorPoint(p(10, 3), { lock45: true })).toEqual(p(10, 3));
  });

  it('locks to every 45° step', () => {
    const from = p(0, 0);
    const lock = (x: number, y: number) => snapOutdoorPoint(p(x, y), { from, lock45: true });

    expect([lock(8, 1), lock(8, 7), lock(1, 8), lock(-7, 8), lock(-8, 1), lock(-7, -8), lock(1, -8), lock(7, -8)]).toEqual([
      p(8, 0),
      p(8, 8),
      p(0, 8),
      p(-8, 8),
      p(-8, 0),
      p(-8, -8),
      p(0, -8),
      p(8, -8),
    ]);
  });
});
