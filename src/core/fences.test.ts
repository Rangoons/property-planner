import { describe, expect, it } from 'vitest';
import { createEditor } from './editor';
import { migrateProject, ProjectFileError } from './migrations';
import { SCHEMA_VERSION } from './model';
import {
  clickGround,
  drawDeck,
  drawFence,
  drawRoom,
  dragFencePoint,
  drawSurface,
  play,
  playSession,
  selectFence,
  sequentialIds,
  type SessionStep,
} from './testing/session';

const p = (x: number, y: number) => ({ x, y });

/** A pasture: 100' × 50'. */
const PASTURE = [p(0, 0), p(100, 0), p(100, 50), p(0, 50)];

/** The id of the fence a user session draws (ids are deterministic). */
const idOf = (steps: SessionStep[], index = 0) => playSession(steps).fences()[index]!.fenceId;

describe('drawing a fence', () => {
  it('clicks points into a chain and Enter ends it', () => {
    const query = playSession(drawFence([p(0, 0), p(24, 0), p(24, 16)]));

    const [fence] = query.fences();
    expect(query.fences()).toHaveLength(1);
    expect(fence!.points).toEqual([p(0, 0), p(24, 0), p(24, 16)]);
    expect(fence!.closed).toBe(false);
    expect(fence!.style).toBe('board');
    expect(fence!.length).toBe(40);
    expect(fence!.segments.map((s) => s.length)).toEqual([24, 16]);
    expect(fence!.label).toBe(`Board fence · 40'`);
  });

  it('ends open with a double click on the last point', () => {
    const query = playSession([...drawFence([p(0, 0), p(24, 0)], { end: false }), ...clickGround(p(24, 0))]);

    expect(query.fences()).toHaveLength(1);
    expect(query.fences()[0]!.closed).toBe(false);
    expect(query.fenceToolPreview()).toBeNull();
  });

  it('closes into a loop when the first point is clicked again', () => {
    const query = playSession(drawFence(PASTURE, { end: 'close' }));

    const [fence] = query.fences();
    expect(fence!.closed).toBe(true);
    expect(fence!.points).toEqual(PASTURE);
    expect(fence!.segments).toHaveLength(4);
    expect(fence!.length).toBe(300);
  });

  it('will not close a fence of two points, and keeps drawing', () => {
    const query = playSession(drawFence([p(0, 0), p(20, 0)], { end: 'close' }));

    expect(query.fences()).toEqual([]);
    expect(query.fenceToolPreview()!.points).toEqual([p(0, 0), p(20, 0)]);
  });

  it('does nothing with a single point', () => {
    expect(playSession(drawFence([p(5, 5)])).fences()).toEqual([]);
  });

  it('snaps points to the 1 ft grid at any angle', () => {
    const query = playSession(drawFence([p(0.2, 0.1), p(10.4, 7.6)]));

    expect(query.fences()[0]!.points).toEqual([p(0, 0), p(10, 8)]);
  });

  it('locks to 45° steps with Shift', () => {
    const query = playSession([
      ...drawFence([p(0, 0)], { end: false }),
      ...clickGround(p(20.3, 3), { shift: true }),
      'enter',
    ]);

    expect(query.fences()[0]!.points).toEqual([p(0, 0), p(20, 0)]);
  });

  it('snaps to a house corner', () => {
    const query = playSession([...drawRoom(p(0, 0), p(20, 20)), ...drawFence([p(40.3, 0), p(20.4, 0.3)])]);

    expect(query.fences()[0]!.points[1]).toEqual(p(20, 0));
  });

  it('snaps to a surface corner', () => {
    const query = playSession([...drawSurface(p(0, 0), p(30, 20)), ...drawFence([p(60, 0), p(30.4, 20.3)])]);

    expect(query.fences()[0]!.points[1]).toEqual(p(30, 20));
  });

  it('snaps to a deck corner', () => {
    const query = playSession([...drawDeck(p(10.5, 10.5), p(20, 20)), ...drawFence([p(40, 10.5), p(10.8, 10.9)])]);

    expect(query.fences()[0]!.points[1]).toEqual(p(10.5, 10.5));
  });

  it('previews the last run while drawing', () => {
    const query = playSession([
      ...drawFence([p(0, 0), p(10, 0)], { end: false }),
      { tool: { type: 'pointerMove', point: p(10, 12.2) } },
    ]);

    expect(query.fenceToolPreview()!.label).toBe(`12'`);
    expect(query.fenceToolPreview()!.closes).toBe(false);
  });

  it('drops the fence being drawn with Escape', () => {
    const query = playSession([...drawFence([p(0, 0), p(10, 0)], { end: false }), 'escape']);

    expect(query.fences()).toEqual([]);
    expect(query.fenceToolPreview()).toBeNull();
  });

  it('keeps the fence so far when another tool is picked', () => {
    const query = playSession([...drawFence([p(0, 0), p(10, 0)], { end: false }), { selectTool: 'select' }]);

    expect(query.fences()).toHaveLength(1);
  });

  it('is one undo step for the whole fence', () => {
    const drawn = drawFence(PASTURE, { end: 'close' });

    expect(playSession([...drawn, 'undo']).fences()).toEqual([]);
    expect(playSession([...drawn, 'undo', 'redo']).fences()).toHaveLength(1);
  });

  it('leaves nothing to undo until the fence is finished', () => {
    const editor = createEditor({ newId: sequentialIds() });
    play(editor, drawFence(PASTURE, { end: false }));

    expect(editor.query.canUndo()).toBe(false);
  });

  it('is part of the yard, so it is hidden below ground like the rest', () => {
    const query = playSession([...drawFence(PASTURE, { end: 'close' }), { command: { type: 'addLevel', where: 'below' } }]);

    expect(query.yardShown()).toBe(false);
    expect(query.fences()).toEqual([]);
  });
});

describe('fence styles and heights', () => {
  it('draws a board fence 4 ft tall by default and a stone wall 3 ft', () => {
    const query = playSession([
      ...drawFence([p(0, 0), p(20, 0)], { style: 'board' }),
      ...drawFence([p(0, 10), p(20, 10)], { style: 'stone' }),
    ]);

    expect(query.fences().map((f) => [f.style, f.styleName, f.height])).toEqual([
      ['board', 'Board fence', 4],
      ['stone', 'Dry-stacked stone wall', 3],
    ]);
  });

  it('keeps the picked style for the next fence', () => {
    const query = playSession([...drawFence([p(0, 0), p(20, 0)], { style: 'stone' }), ...drawFence([p(0, 10), p(20, 10)])]);

    expect(query.pickedFenceStyle()).toBe('stone');
    expect(query.fences().map((f) => f.style)).toEqual(['stone', 'stone']);
  });

  it('offers the Fence tool only in the Yard tab', () => {
    const editor = createEditor({ newId: sequentialIds() });
    editor.selectTool('fence');
    editor.pickFenceStyle('stone');

    expect(editor.query.activeTool()).toBe('select');
    editor.setMode('yard');
    editor.pickFenceStyle('stone');
    expect(editor.query.activeTool()).toBe('fence');
  });

  const drawn = drawFence([p(0, 0), p(30, 0), p(30, 20)]);

  it('shows the selected fence’s style, height and the length of the selected run', () => {
    const selection = playSession([...drawn, ...selectFence(idOf(drawn), 1)]).selection();

    expect(selection).toEqual({
      kind: 'fence',
      id: idOf(drawn),
      style: 'board',
      styleName: 'Board fence',
      height: `4'`,
      closed: false,
      length: `50'`,
      segment: { index: 1, count: 2, length: `20'` },
    });
  });

  it('types a height', () => {
    const query = playSession([...drawn, ...selectFence(idOf(drawn)), { size: 'fenceHeight', typed: `6'` }, 'enter']);

    expect(query.fences()[0]!.height).toBe(6);
    expect(query.selection()).toMatchObject({ height: `6'` });
  });

  it('previews a typed height until Enter, and Escape puts it back', () => {
    const typing: SessionStep[] = [...drawn, ...selectFence(idOf(drawn)), { size: 'fenceHeight', typed: '5' }];

    expect(playSession(typing).fences()[0]!.height).toBe(5);
    expect(playSession([...typing, 'escape']).fences()[0]!.height).toBe(4);
  });

  it('refuses a height that makes no sense', () => {
    const typed = (text: string) => playSession([...drawn, ...selectFence(idOf(drawn)), { size: 'fenceHeight', typed: text }]);

    expect(typed('tall').sizeEdit()!.error).not.toBeNull();
    expect(typed('0').sizeEdit()!.error).not.toBeNull();
    expect(typed('40').sizeEdit()!.error).not.toBeNull();
    expect(typed('40').fences()[0]!.height).toBe(4);
  });

  it('is one undo step', () => {
    const typed: SessionStep[] = [...drawn, ...selectFence(idOf(drawn)), { size: 'fenceHeight', typed: '6' }, 'enter'];

    expect(playSession([...typed, 'undo']).fences()[0]!.height).toBe(4);
    expect(playSession([...typed, 'undo', 'redo']).fences()[0]!.height).toBe(6);
  });

  it('changes the style of a selected fence, and a default height follows the style', () => {
    const query = playSession([...drawn, { command: { type: 'setFenceStyle', fenceId: idOf(drawn), style: 'stone' } }]);

    expect(query.fences()[0]).toMatchObject({ style: 'stone', styleName: 'Dry-stacked stone wall', height: 3 });
    const back = playSession([...drawn, { command: { type: 'setFenceStyle', fenceId: idOf(drawn), style: 'stone' } }, 'undo']);
    expect(back.fences()[0]).toMatchObject({ style: 'board', height: 4 });
  });

  it('keeps a typed height when the style changes', () => {
    const query = playSession([
      ...drawn,
      ...selectFence(idOf(drawn)),
      { size: 'fenceHeight', typed: '6' },
      'enter',
      { command: { type: 'setFenceStyle', fenceId: idOf(drawn), style: 'stone' } },
    ]);

    expect(query.fences()[0]).toMatchObject({ style: 'stone', height: 6 });
  });
});

describe('posts', () => {
  const posts = (steps: SessionStep[], index = 0) => playSession(steps).fences()[index]!.posts;

  it('stand at the style’s spacing along a board fence, ends included', () => {
    expect(posts(drawFence([p(0, 0), p(24, 0)]))).toEqual([p(0, 0), p(8, 0), p(16, 0), p(24, 0)]);
  });

  it('stand at every corner', () => {
    const corners = posts(drawFence([p(0, 0), p(16, 0), p(16, 8)]));

    expect(corners).toEqual([p(0, 0), p(8, 0), p(16, 0), p(16, 8)]);
  });

  it('divide a run that isn’t a whole number of bays into equal bays no longer than the spacing', () => {
    const run = posts(drawFence([p(0, 0), p(20, 0)]));

    expect(run.map((post) => post.x)).toEqual([0, 6.666667, 13.333333, 20]);
    expect(run.every((post) => post.y === 0)).toBe(true);
  });

  it('follow a run at any angle', () => {
    expect(posts(drawFence([p(0, 0), p(12, 16)], { style: 'stone' }))).toEqual([p(0, 0), p(6, 8), p(12, 16)]);
  });

  it('are wider apart on a stone wall', () => {
    expect(posts(drawFence([p(0, 0), p(30, 0)], { style: 'stone' })).map((post) => post.x)).toEqual([0, 10, 20, 30]);
  });

  it('have no doubled post where a closed fence joins up', () => {
    const square = posts(drawFence([p(0, 0), p(16, 0), p(16, 16), p(0, 16)], { end: 'close' }));

    expect(square).toHaveLength(8);
    expect(square.filter((post) => post.x === 0 && post.y === 0)).toHaveLength(1);
  });

  it('count 40 around the 100\' × 50\' pasture', () => {
    expect(posts(drawFence(PASTURE, { end: 'close' }))).toHaveLength(40);
  });
});

describe('segment lengths', () => {
  const drawn = drawFence([p(0, 0), p(30, 0), p(30, 20)]);

  it('are read for each run', () => {
    const [fence] = playSession(drawn).fences();

    expect(fence!.segments.map((s) => s.label)).toEqual([`30'`, `20'`]);
  });

  it('moves the end point of a typed run, along its direction', () => {
    const query = playSession([...drawn, ...selectFence(idOf(drawn), 0), { size: 'fenceLength', typed: `40'` }, 'enter']);

    expect(query.fences()[0]!.points).toEqual([p(0, 0), p(40, 0), p(30, 20)]);
    expect(query.fences()[0]!.segments[0]!.length).toBe(40);
  });

  it('keeps the angle of a run that isn’t square', () => {
    const query = playSession([
      ...drawFence([p(0, 0), p(30, 40)]),
      ...selectFence(idOf(drawn), 0),
      { size: 'fenceLength', typed: `25'` },
      'enter',
    ]);

    expect(query.fences()[0]!.points).toEqual([p(0, 0), p(15, 20)]);
  });

  it('shows the typed length on the selection while previewing, and puts it back on Escape', () => {
    const typing: SessionStep[] = [...drawn, ...selectFence(idOf(drawn), 0), { size: 'fenceLength', typed: '35' }];

    expect(playSession(typing).fences()[0]!.points[1]).toEqual(p(35, 0));
    expect(playSession(typing).selection()).toMatchObject({ segment: { length: `35'` } });
    expect(playSession([...typing, 'escape']).fences()[0]!.points[1]).toEqual(p(30, 0));
  });

  it('moves the last run’s end of a closed fence', () => {
    const query = playSession([
      ...drawFence(PASTURE, { end: 'close' }),
      ...selectFence(idOf(drawn), 3),
      { size: 'fenceLength', typed: `60'` },
      'enter',
    ]);

    // The closing run goes from (0, 50) back to (0, 0): its end is the first point.
    expect(query.fences()[0]!.points[0]).toEqual(p(0, -10));
  });

  it('refuses a length that makes no sense', () => {
    const typed = (text: string) => playSession([...drawn, ...selectFence(idOf(drawn), 0), { size: 'fenceLength', typed: text }]);

    expect(typed('long').sizeEdit()!.error).not.toBeNull();
    expect(typed('0').sizeEdit()!.error).not.toBeNull();
    expect(typed('0').fences()[0]!.points[1]).toEqual(p(30, 0));
  });

  it('is one undo step', () => {
    const typed: SessionStep[] = [...drawn, ...selectFence(idOf(drawn), 0), { size: 'fenceLength', typed: '40' }, 'enter'];

    expect(playSession([...typed, 'undo']).fences()[0]!.points[1]).toEqual(p(30, 0));
    expect(playSession([...typed, 'undo', 'redo']).fences()[0]!.points[1]).toEqual(p(40, 0));
  });
});

describe('two fences sharing an end point', () => {
  /** A stone wall along the road that turns into a board fence at (30, 0). */
  const meeting: SessionStep[] = [
    ...drawFence([p(0, 0), p(30, 0)], { style: 'stone' }),
    ...drawFence([p(30.3, 0.2), p(30, 20)], { style: 'board' }),
  ];

  it('starts a new fence on another fence’s point, and both keep their own styles', () => {
    const [stone, board] = playSession(meeting).fences();

    expect(stone).toMatchObject({ style: 'stone', height: 3, points: [p(0, 0), p(30, 0)] });
    expect(board).toMatchObject({ style: 'board', height: 4, points: [p(30, 0), p(30, 20)] });
  });

  it('ends a new fence on another fence’s point', () => {
    const query = playSession([...drawFence([p(0, 0), p(30, 0)]), ...drawFence([p(30, 20), p(29.8, 0.3)], { style: 'stone' })]);

    expect(query.fences()[1]!.points).toEqual([p(30, 20), p(30, 0)]);
  });

  it('changing style partway along ends the fence there and carries on from its end point', () => {
    const query = playSession([
      ...drawFence([p(0, 0), p(30, 0)], { style: 'stone', end: false }),
      { pickFenceStyle: 'board' },
      ...clickGround(p(30, 20)),
      'enter',
    ]);

    expect(query.fences().map((f) => [f.style, f.points])).toEqual([
      ['stone', [p(0, 0), p(30, 0)]],
      ['board', [p(30, 0), p(30, 20)]],
    ]);
  });

  it('moves together when the shared point is dragged', () => {
    const query = playSession([...meeting, ...dragFencePoint(idOf(meeting), 1, p(30, 0), p(35, 5))]);

    expect(query.fences().map((f) => f.points)).toEqual([
      [p(0, 0), p(35, 5)],
      [p(35, 5), p(30, 20)],
    ]);
  });

  it('moves together when a typed length moves the shared end', () => {
    const query = playSession([...meeting, ...selectFence(idOf(meeting), 0), { size: 'fenceLength', typed: '40' }, 'enter']);

    expect(query.fences().map((f) => f.points)).toEqual([
      [p(0, 0), p(40, 0)],
      [p(40, 0), p(30, 20)],
    ]);
  });

  it('lets one be deleted without the other', () => {
    const query = playSession([...meeting, ...selectFence(idOf(meeting)), { command: { type: 'deleteSelection' } }]);

    expect(query.fences().map((f) => f.style)).toEqual(['board']);
  });
});

describe('selecting, dragging and deleting', () => {
  const drawn = drawFence(PASTURE, { end: 'close' });

  it('selects a run by clicking it, in the Yard tab only', () => {
    expect(playSession([...drawn, ...selectFence(idOf(drawn), 2)]).selection()).toMatchObject({ kind: 'fence', segment: { index: 2 } });
    const build = playSession([...drawn, { mode: 'build' }, { tool: { type: 'click', target: { kind: 'fence', fenceId: idOf(drawn), segment: 2 } } }]);
    expect(build.selection()).toBeNull();
  });

  it('selects the run that starts at a clicked post', () => {
    const query = playSession([...drawn, { mode: 'yard' }, { tool: { type: 'click', target: { kind: 'fencePoint', fenceId: idOf(drawn), index: 1 } } }]);

    expect(query.selection()).toMatchObject({ kind: 'fence', segment: { index: 1 } });
  });

  it('drops the selection when the Yard tab is left', () => {
    expect(playSession([...drawn, ...selectFence(idOf(drawn)), { mode: 'decorate' }]).selection()).toBeNull();
  });

  it('drags a point, showing the fence move and keeping the length of the other runs honest', () => {
    const editor = createEditor({ newId: sequentialIds() });
    play(editor, drawn);
    play(editor, [
      { mode: 'yard' },
      { tool: { type: 'pointerDown', point: p(100, 50), target: { kind: 'fencePoint', fenceId: idOf(drawn), index: 2 } } },
      { tool: { type: 'pointerMove', point: p(120.2, 59.7) } },
    ]);

    expect(editor.query.isDraggingFence()).toBe(true);
    expect(editor.query.fences()[0]!.points[2]).toEqual(p(120, 60));
    expect(editor.query.canUndo()).toBe(true); // only the drawing so far
    play(editor, [{ tool: { type: 'pointerUp', point: p(120.2, 59.7) } }]);
    expect(editor.query.isDraggingFence()).toBe(false);
    expect(editor.query.fences()[0]!.points).toEqual([p(0, 0), p(100, 0), p(120, 60), p(0, 50)]);
    expect(editor.query.selection()).toMatchObject({ kind: 'fence' });
  });

  it('drags a point as one undo step, and redoes it', () => {
    const dragged: SessionStep[] = [...drawn, ...dragFencePoint(idOf(drawn), 2, p(100, 50), p(110, 60))];

    expect(playSession(dragged).fences()[0]!.points[2]).toEqual(p(110, 60));
    expect(playSession([...dragged, 'undo']).fences()[0]!.points[2]).toEqual(p(100, 50));
    expect(playSession([...dragged, 'undo', 'redo']).fences()[0]!.points[2]).toEqual(p(110, 60));
  });

  it('snaps a dragged point onto another point and does not stick to itself', () => {
    const query = playSession([...drawn, ...dragFencePoint(idOf(drawn), 2, p(100, 50), p(100.4, 0.3))]);

    // (100, 0) is another point of the same fence; the move would double it, so nothing moves.
    expect(query.fences()[0]!.points[2]).toEqual(p(100, 50));
    const withHouse: SessionStep[] = [...drawRoom(p(200, 0), p(220, 20)), ...drawn];
    const onHouse = playSession([...withHouse, ...dragFencePoint(idOf(withHouse), 2, p(100, 50), p(199.6, 20.2))]);
    expect(onHouse.fences()[0]!.points[2]).toEqual(p(200, 20));
  });

  it('does not drag with the Select tool outside the Yard tab', () => {
    const query = playSession([
      ...drawn,
      { mode: 'build' },
      { tool: { type: 'pointerDown', point: p(100, 50), target: { kind: 'fencePoint', fenceId: idOf(drawn), index: 2 } } },
      { tool: { type: 'pointerMove', point: p(110, 60) } },
      { tool: { type: 'pointerUp', point: p(110, 60) } },
    ]);

    expect(query.fences()[0]!.points[2]).toEqual(p(100, 50));
  });

  it('deletes a selected fence, with undo and redo', () => {
    const deleted: SessionStep[] = [...drawn, ...selectFence(idOf(drawn)), { command: { type: 'deleteSelection' } }];

    expect(playSession(deleted).fences()).toEqual([]);
    expect(playSession(deleted).selection()).toBeNull();
    expect(playSession([...deleted, 'undo']).fences()).toHaveLength(1);
    expect(playSession([...deleted, 'undo', 'redo']).fences()).toEqual([]);
  });

  it('drops the selection when undo takes the fence away', () => {
    expect(playSession([...drawn, ...selectFence(idOf(drawn)), 'undo']).selection()).toBeNull();
  });
});

describe('fences and plans', () => {
  it('are copied with the plan and edited in each plan on its own', () => {
    const drawn = drawFence(PASTURE, { end: 'close' });
    const query = playSession([
      ...drawn,
      { command: { type: 'duplicatePlan', planId: playSession([]).activePlan().id } },
      ...selectFence(idOf(drawn)),
      { command: { type: 'deleteSelection' } },
    ]);

    expect(query.fences()).toEqual([]);
    const original = playSession([
      ...drawFence(PASTURE, { end: 'close' }),
      { command: { type: 'duplicatePlan', planId: playSession([]).activePlan().id } },
      { command: { type: 'switchToNextPlan' } },
    ]);
    expect(original.fences()).toHaveLength(1);
  });
});

describe('a project saved before fences', () => {
  /** What the app saved at schema version 4: a yard of surfaces, items and terrain, without fences. */
  function oldProject() {
    const project = playSession([]).project();
    return {
      ...project,
      schemaVersion: 4,
      plans: project.plans.map(({ yard: { fences: _, ...yard }, ...plan }) => ({ ...plan, yard })),
    };
  }

  it('opens with no fences', () => {
    const project = migrateProject(oldProject());

    expect(project.schemaVersion).toBe(SCHEMA_VERSION);
    expect(createEditor({ project }).query.fences()).toEqual([]);
  });

  it('can then be drawn on', () => {
    const editor = createEditor({ project: migrateProject(oldProject()), newId: sequentialIds() });

    play(editor, drawFence([p(0, 0), p(10, 0)]));
    expect(editor.query.fences()).toHaveLength(1);
  });

  it('is damaged when a plan has a fence that makes no sense', () => {
    const project = playSession([]).project();
    const [plan] = project.plans;
    const fence = { id: 'f', style: 'board', height: 4, closed: false, points: [p(0, 0), p(10, 0)] };
    const withFences = (fences: unknown[]) => () => migrateProject({ ...project, plans: [{ ...plan, yard: { ...plan!.yard, fences } }] });

    expect(withFences([fence])).not.toThrow();
    expect(withFences([{ ...fence, style: 'hedge' }])).toThrow(ProjectFileError);
    expect(withFences([{ ...fence, points: [p(0, 0)] }])).toThrow(ProjectFileError);
    expect(withFences([{ ...fence, closed: true }])).toThrow(ProjectFileError);
  });
});
