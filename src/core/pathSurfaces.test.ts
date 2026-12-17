import { describe, expect, it } from 'vitest';
import { createEditor, NOT_A_SIZE, SIZE_DOES_NOT_FIT } from './editor';
import { clickGround, drawPath, dragSurface, drawSurface, play, playSession, selectSurface, sequentialIds } from './testing/session';

const p = (x: number, y: number) => ({ x, y });

describe('drawing a path', () => {
  it('lays a straight path with the width the tool has', () => {
    const query = playSession(drawPath([p(0, 0), p(100, 0)], { width: 10, material: 'surface.gravel' }));

    const [path] = query.surfaces();
    expect(query.surfaces()).toHaveLength(1);
    expect(path!.material).toBe('surface.gravel');
    expect(path!.area).toBeCloseTo(1000, 6);
    expect(path!.label).toBe('Gravel · 1,000 sq ft');
  });
});

describe('a path with a bend', () => {
  /** An L: 30' east, then 30' south, 4' wide. */
  const bent = [p(0, 0), p(30, 0), p(30, 30)];
  /** Its centerline is 60' long, less the two 4' straight bits the corner arc replaces, plus the arc (a quarter circle of radius 4'): 52' + 2π'. */
  const centerlineLength = 60 - 8 + 2 * Math.PI;

  it('rounds the corner', () => {
    const [path] = playSession(drawPath(bent, { width: 4 })).surfaces();

    // Clear of the sharp outer corner a bare offset would leave.
    expect(path!.outline.some((o) => Math.hypot(o.x - 32, o.y + 2) < 0.5)).toBe(false);
    expect(path!.outline.length).toBeGreaterThan(10);
  });

  it('counts the ground once where the path turns', () => {
    const [path] = playSession(drawPath(bent, { width: 4 })).surfaces();

    // Width times the length of the centerline it follows, which holds when nothing overlaps or is missed.
    expect(path!.area).toBeCloseTo(4 * centerlineLength, 0);
    // Adding up each stretch's length times the width (4 × 60) would count the bend's inside twice.
    expect(path!.area).toBeLessThan(4 * 60);
  });

  it('does not depend on the way it is drawn', () => {
    const reversed = playSession(drawPath([...bent].reverse(), { width: 4 })).surfaces()[0]!;

    expect(reversed.area).toBeCloseTo(4 * centerlineLength, 0);
  });

  it('turns the other way too', () => {
    const [path] = playSession(drawPath([p(0, 0), p(30, 0), p(30, -30)], { width: 4 })).surfaces();

    expect(path!.area).toBeCloseTo(4 * centerlineLength, 0);
  });

  it('keeps every bend of an S counted once', () => {
    const [path] = playSession(drawPath([p(0, 0), p(30, 0), p(30, 30), p(60, 30)], { width: 4 })).surfaces();

    expect(path!.area).toBeCloseTo(4 * (90 - 16 + 4 * Math.PI), 0);
  });

  it('stays sensible when the stretches are too short for the arc', () => {
    const [path] = playSession(drawPath([p(0, 0), p(20, 0), p(20, 3), p(40, 3)], { width: 4 })).surfaces();

    // No more than the plain rectangles laid end to end, and more than one of the long stretches alone.
    expect(path!.area).toBeLessThan(20 * 4 + 3 * 4 + 20 * 4);
    expect(path!.area).toBeGreaterThan(20 * 4 + 20 * 4);
  });
});

describe('finishing a path', () => {
  it('finishes with Enter as well', () => {
    const query = playSession(drawPath([p(0, 0), p(40, 0), p(40, 20)], { width: 4, finish: 'enter' }));

    expect(query.surfaces()).toHaveLength(1);
  });

  it('uses the default width until another is set', () => {
    const query = playSession(drawPath([p(0, 0), p(50, 0)]));

    expect(query.pathWidth()).toBe(6);
    expect(query.surfaces()[0]!.area).toBeCloseTo(300, 6);
  });

  it('keeps the width for the next path', () => {
    const query = playSession([...drawPath([p(0, 0), p(50, 0)], { width: 12 }), ...drawPath([p(0, 30), p(50, 30)])]);

    expect(query.surfaces().map((s) => s.area)).toEqual([600, 600]);
  });

  it('does not make a path from one point', () => {
    expect(playSession(drawPath([p(0, 0)], { finish: 'enter' })).surfaces()).toEqual([]);
    expect(playSession(drawPath([p(0, 0)])).surfaces()).toEqual([]);
  });

  it('leaves the path unfinished, and nothing to undo, until it is finished', () => {
    const editor = createEditor({ newId: sequentialIds() });
    play(editor, drawPath([p(0, 0), p(40, 0)], { finish: false }));

    expect(editor.query.surfaces()).toEqual([]);
    expect(editor.query.canUndo()).toBe(false);
  });

  it('drops an unfinished path with Escape', () => {
    const query = playSession([...drawPath([p(0, 0), p(40, 0)], { finish: false }), 'escape', 'enter']);

    expect(query.surfaces()).toEqual([]);
    expect(query.surfaceToolPreview()).toBeNull();
  });

  it('is one undo step for the whole path', () => {
    const drawn = drawPath([p(0, 0), p(40, 0), p(40, 20)], { width: 4 });

    expect(playSession([...drawn, 'undo']).surfaces()).toEqual([]);
    expect(playSession([...drawn, 'undo', 'redo']).surfaces()).toHaveLength(1);
  });

  it('snaps the points to the 1 ft grid', () => {
    const query = playSession(drawPath([p(0.2, 0.3), p(50.4, -0.4)], { width: 10 }));

    expect(query.surfaces()[0]!.area).toBeCloseTo(500, 6);
  });

  it('locks to 45° steps with Shift', () => {
    const query = playSession([
      { selectTool: 'surface' },
      { surfaceKind: 'path' },
      { pathWidth: 2 },
      ...clickGround(p(0, 0)),
      ...clickGround(p(20, 3), { shift: true }),
      'enter',
    ]);

    // Locked flat: 20' long.
    expect(query.surfaces()[0]!.area).toBeCloseTo(40, 6);
  });

  it('draws a rectangle again once the shape option is back', () => {
    const query = playSession([...drawPath([p(0, 0), p(40, 0)], { finish: false }), { surfaceKind: 'shape' }, ...drawSurface(p(0, 0), p(10, 10))]);

    expect(query.surfaces().map((s) => s.area)).toEqual([100]);
  });
});

describe('the path being drawn', () => {
  it('shows the width, the stretch just drawn and the area so far', () => {
    const query = playSession([...drawPath([p(0, 0), p(30, 0)], { width: 4, finish: false }), { tool: { type: 'pointerMove', point: p(30, 10) } }]);

    const preview = query.surfaceToolPreview();
    expect(preview).toMatchObject({ kind: 'path', width: 4, corners: [p(0, 0), p(30, 0)], cursor: p(30, 10) });
    expect(preview!.label).toBe(`10' · 153 sq ft`);
  });

  it('has no area before a second point', () => {
    const preview = playSession(drawPath([p(0, 0)], { finish: false })).surfaceToolPreview();

    expect(preview).toMatchObject({ kind: 'path', area: 0 });
  });
});

describe('changing a path', () => {
  /** A 100' straight path, 10' wide: 1,000 sq ft. */
  const driveway = drawPath([p(0, 0), p(100, 0)], { width: 10, material: 'surface.gravel' });
  const idOf = (editor: ReturnType<typeof createEditor>) => editor.query.surfaces()[0]!.surfaceId;

  function selected() {
    const editor = createEditor({ newId: sequentialIds() });
    play(editor, driveway);
    play(editor, selectSurface(idOf(editor)));
    return editor;
  }

  it('shows the width of a selected path, and nothing of the kind for a shape', () => {
    expect(selected().query.selection()).toMatchObject({ kind: 'surface', pathWidth: `10'` });

    const editor = createEditor({ newId: sequentialIds() });
    play(editor, drawSurface(p(0, 0), p(10, 10), 'surface.gravel'));
    play(editor, selectSurface(idOf(editor)));
    expect(editor.query.selection()).toMatchObject({ kind: 'surface', pathWidth: null });
  });

  it('retypes the width, and the area follows', () => {
    const editor = selected();

    play(editor, [{ size: 'pathWidth', typed: `12'` }]);
    expect(editor.query.surfaces()[0]!.label).toBe('Gravel · 1,200 sq ft'); // shown before it is kept
    play(editor, ['enter']);

    expect(editor.query.surfaces()[0]!.area).toBeCloseTo(1200, 6);
    expect(editor.query.selection()).toMatchObject({ pathWidth: `12'`, area: '1,200 sq ft' });
  });

  it('puts the width back with Escape', () => {
    const editor = selected();

    play(editor, [{ size: 'pathWidth', typed: '12' }, 'escape']);

    expect(editor.query.surfaces()[0]!.area).toBeCloseTo(1000, 6);
  });

  it('is one undo step', () => {
    const editor = selected();
    play(editor, [{ size: 'pathWidth', typed: '12' }, 'enter']);

    play(editor, ['undo']);
    expect(editor.query.surfaces()[0]!.area).toBeCloseTo(1000, 6);
    play(editor, ['redo']);
    expect(editor.query.surfaces()[0]!.area).toBeCloseTo(1200, 6);
  });

  it('turns away text that is not a width, and a width no path can have', () => {
    const editor = selected();

    play(editor, [{ size: 'pathWidth', typed: 'wide' }]);
    expect(editor.query.sizeEdit()?.error).toBe(NOT_A_SIZE);
    play(editor, [{ size: 'pathWidth', typed: '3"' }]);
    expect(editor.query.sizeEdit()?.error).toBe(SIZE_DOES_NOT_FIT);
    play(editor, [{ size: 'pathWidth', typed: '500' }]);
    expect(editor.query.sizeEdit()?.error).toBe(SIZE_DOES_NOT_FIT);
    play(editor, ['enter']);

    expect(editor.query.surfaces()[0]!.area).toBeCloseTo(1000, 6);
  });

  it('ignores a width typed for a shape', () => {
    const editor = createEditor({ newId: sequentialIds() });
    play(editor, drawSurface(p(0, 0), p(10, 10), 'surface.gravel'));
    play(editor, [...selectSurface(idOf(editor)), { size: 'pathWidth', typed: '4' }]);

    expect(editor.query.sizeEdit()).toBeNull();
    expect(editor.query.surfaces()[0]!.area).toBe(100);
  });

  it('keeps the rounded corners when the width changes', () => {
    const editor = createEditor({ newId: sequentialIds() });
    play(editor, drawPath([p(0, 0), p(30, 0), p(30, 30)], { width: 4 }));
    play(editor, [...selectSurface(idOf(editor)), { size: 'pathWidth', typed: '6' }, 'enter']);

    // Width 6: the corner arc is a quarter circle of radius 6, replacing two 6' straight bits.
    expect(editor.query.surfaces()[0]!.area).toBeCloseTo(6 * (60 - 12 + 3 * Math.PI), 0);
  });

  it('names, recolors, moves and deletes a path like any surface', () => {
    const editor = selected();
    const id = idOf(editor);

    play(editor, [
      { command: { type: 'renameSurface', surfaceId: id, name: 'Driveway' } },
      { command: { type: 'setSurfaceMaterial', surfaceId: id, material: 'surface.asphalt' } },
    ]);
    expect(editor.query.surfaces()[0]!.label).toBe('Driveway · 1,000 sq ft');
    expect(editor.query.surfaces()[0]!.materialName).toBe('Asphalt');

    const before = editor.query.surfaces()[0]!.outline;
    play(editor, dragSurface(id, p(50, 0), p(50, 20)));
    const after = editor.query.surfaces()[0]!.outline;
    expect(after.map((o) => o.y)).toEqual(before.map((o) => o.y + 20));
    expect(editor.query.surfaces()[0]!.area).toBeCloseTo(1000, 6);

    play(editor, [...selectSurface(id), { command: { type: 'deleteSurface', surfaceId: id } }]);
    expect(editor.query.surfaces()).toEqual([]);
  });
});

describe('a path in a plan', () => {
  it('is copied with the plan', () => {
    const editor = createEditor({ newId: sequentialIds() });
    play(editor, drawPath([p(0, 0), p(30, 0), p(30, 30)], { width: 4 }));
    const original = editor.query.activePlan().id;

    play(editor, [{ command: { type: 'duplicatePlan', planId: original } }]);
    expect(editor.query.activePlan().id).not.toBe(original);
    expect(editor.query.surfaces().map((s) => s.pathWidth)).toEqual([4]);

    // Changing the copy leaves the original alone.
    play(editor, [...selectSurface(editor.query.surfaces()[0]!.surfaceId), { size: 'pathWidth', typed: '8' }, 'enter', { command: { type: 'switchToNextPlan' } }]);
    expect(editor.query.surfaces().map((s) => s.pathWidth)).toEqual([4]);
  });

  it('is something later drawing snaps to', () => {
    const query = playSession([...drawPath([p(0, 0), p(30, 0), p(30, 30)], { width: 4 }), ...drawSurface(p(30.4, 0.3), p(50, 20), 'surface.lawn')]);

    // The rectangle's corner pulled onto the path's bend at (30, 0).
    expect(query.surfaces()[1]!.outline).toContainEqual(p(30, 0));
  });
});
