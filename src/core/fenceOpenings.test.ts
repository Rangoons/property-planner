import { describe, expect, it } from 'vitest';
import { createEditor, NOT_A_SIZE, SIZE_DOES_NOT_FIT } from './editor';
import { migrateProject, ProjectFileError } from './migrations';
import type { Vec2 } from './model';
import {
  brushTerrain,
  click,
  dragFenceOpening,
  dragFencePoint,
  drawFence,
  placeItem,
  play,
  playSession,
  selectFence,
  selectFenceOpening,
  sequentialIds,
  type SessionStep,
} from './testing/session';

const p = (x: number, y: number): Vec2 => ({ x, y });

/** A 24' board fence along the south edge, then up 16'. */
const bent: SessionStep[] = drawFence([p(0, 0), p(24, 0), p(24, 16)]);
/** A straight 24' board fence, and the same as a dry-stacked stone wall. */
const board: SessionStep[] = drawFence([p(0, 0), p(24, 0)]);
const stone: SessionStep[] = drawFence([p(0, 0), p(24, 0)], { style: 'stone' });

type Query = ReturnType<typeof playSession>;

const openings = (query: Query, index = 0) => query.fences()[index]!.openings;
const centers = (query: Query, index = 0) => openings(query, index).map((o) => o.center);
const widths = (query: Query, index = 0) => openings(query, index).map((o) => o.width);

/** The ids of the first fence and its first gate or gap, after a session. */
const idsOf = (steps: SessionStep[]) => {
  const fence = playSession(steps).fences()[0]!;
  return { fenceId: fence.fenceId, openingId: fence.openings[0]!.openingId };
};

describe('placing a gate or gap', () => {
  it('snaps a single gate dropped near a board fence into the fence', () => {
    const query = playSession([...bent, ...placeItem('gate.single', p(10.2, 0.8))]);

    expect(openings(query)).toEqual([
      expect.objectContaining({ style: 'gate.single', kind: 'gate', name: 'Single gate', center: p(10, 0), width: 3, segment: 0, angle: 0, height: 4 }),
    ]);
  });

  it('puts a double gate on a board fence and a gap on a stone wall', () => {
    expect(openings(playSession([...board, ...placeItem('gate.double', p(12, 0))]))).toEqual([
      expect.objectContaining({ style: 'gate.double', kind: 'gate', name: 'Double gate', double: true, width: 6 }),
    ]);
    expect(openings(playSession([...stone, ...placeItem('gap.stone', p(12, 0))]))).toEqual([
      expect.objectContaining({ style: 'gap.stone', kind: 'gap', name: 'Gap', double: false, width: 3, height: 3 }),
    ]);
  });

  it('goes in the run it is dropped on, and so along its second run too', () => {
    const query = playSession([...bent, ...placeItem('gate.single', p(24.4, 9.1))]);

    expect(openings(query)).toEqual([expect.objectContaining({ center: p(24, 9), segment: 1, offset: 33, angle: Math.PI / 2 })]);
  });

  it('shows the gate on the fence it would snap to before it is dropped', () => {
    const query = playSession([...bent, { pickItem: 'gate.double' }, { tool: { type: 'pointerMove', point: p(5.1, -0.9) } }]);

    expect(query.fenceOpeningPreview()).toMatchObject({ style: 'gate.double', center: p(5, 0), width: 6 });
    expect(query.isPlacingFenceOpening()).toBe(true);
    expect(openings(query)).toEqual([]);
  });

  it('selects the new gate and goes back to the select tool', () => {
    const query = playSession([...board, ...placeItem('gate.double', p(12, 0))]);

    expect(query.selection()).toMatchObject({ kind: 'fenceOpening', name: 'Double gate', openingKind: 'gate', width: `6'`, height: `4'` });
    expect(query.activeTool()).toBe('select');
    expect(query.isPlacingFenceOpening()).toBe(false);
  });

  it('is offered only in the Yard tab', () => {
    const editor = createEditor({ newId: sequentialIds() });
    play(editor, [...board, { mode: 'build' }]);
    editor.pickItem('gate.single');

    expect(editor.query.isPlacingFenceOpening()).toBe(false);
    expect(editor.query.activeTool()).toBe('select');
  });

  it('puts no gate in a stone wall and no gap in a board fence', () => {
    const gateOnStone = playSession([...stone, { pickItem: 'gate.single' }, { tool: { type: 'pointerMove', point: p(12, 0) } }]);
    const gapOnBoard = playSession([...board, { pickItem: 'gap.stone' }, { tool: { type: 'pointerMove', point: p(12, 0) } }]);

    expect(gateOnStone.fenceOpeningPreview()).toBeNull();
    expect(gapOnBoard.fenceOpeningPreview()).toBeNull();
    expect(openings(playSession([...stone, ...placeItem('gate.double', p(12, 0))]))).toEqual([]);
    expect(openings(playSession([...board, ...placeItem('gap.stone', p(12, 0))]))).toEqual([]);
  });

  it('goes on the fence of the right style when two fences are close', () => {
    const both = [...board, ...drawFence([p(0, 1), p(24, 1)], { style: 'stone' })];

    expect(openings(playSession([...both, ...placeItem('gate.single', p(12, 0.9))]), 0)).toHaveLength(1);
    expect(openings(playSession([...both, ...placeItem('gap.stone', p(12, 0.2))]), 1)).toHaveLength(1);
  });

  it('places nothing when dropped away from every fence', () => {
    const query = playSession([...board, { pickItem: 'gate.single' }, { tool: { type: 'pointerMove', point: p(12, 6) } }]);

    expect(query.fenceOpeningPreview()).toBeNull();
    expect(query.isPlacingFenceOpening()).toBe(true);
    expect(openings(playSession([...board, ...placeItem('gate.single', p(12, 6))]))).toEqual([]);
  });

  it("keeps the gate within the fence's ends", () => {
    expect(centers(playSession([...board, ...placeItem('gate.single', p(0.2, 0.3))]))).toEqual([p(1.5, 0)]);
    expect(centers(playSession([...board, ...placeItem('gate.single', p(23.9, -0.2))]))).toEqual([p(22.5, 0)]);
  });

  it('never runs past a fence point, even around a corner', () => {
    const query = playSession([...bent, ...placeItem('gate.double', p(23, 0.2))]);

    // 6' wide: it stays on the first run, clear of the corner at 24'.
    expect(openings(query)).toEqual([expect.objectContaining({ segment: 0, center: p(21, 0), width: 6 })]);
  });

  it('slides a new gate clear of one already there', () => {
    const query = playSession([...board, ...placeItem('gate.single', p(12, 0)), ...placeItem('gate.single', p(12.4, 0))]);

    expect(centers(query)).toEqual([p(12, 0), p(15, 0)]);
  });

  it('places nothing when the run has no room left', () => {
    const short = drawFence([p(0, 0), p(4, 0)]);
    const query = playSession([...short, ...placeItem('gate.single', p(2, 0)), ...placeItem('gate.single', p(2, 0.3))]);

    expect(centers(query)).toEqual([p(2, 0)]);
  });

  it('is one undo step', () => {
    const steps = [...board, ...placeItem('gate.single', p(12, 0))];

    expect(openings(playSession([...steps, 'undo']))).toEqual([]);
    expect(openings(playSession([...steps, 'undo', 'redo']))).toHaveLength(1);
  });

  it('can go on a closed fence’s closing run', () => {
    const loop = drawFence([p(0, 0), p(100, 0), p(100, 50), p(0, 50)], { end: 'close' });
    const query = playSession([...loop, ...placeItem('gate.single', p(0.3, 25))]);

    expect(openings(query)).toEqual([expect.objectContaining({ center: p(0, 25), segment: 3, offset: 275 })]);
  });
});

describe('moving a gate or gap', () => {
  const placed = [...board, ...placeItem('gate.single', p(12, 0))];
  const ids = idsOf(placed);
  const dragGate = (from: Vec2, to: Vec2) => dragFenceOpening(ids.fenceId, ids.openingId, from, to);

  it('slides along the fence, on the grid', () => {
    expect(centers(playSession([...placed, ...dragGate(p(12, 0), p(14.9, 0.4))]))).toEqual([p(15, 0)]);
  });

  it("stops at the fence's end", () => {
    expect(centers(playSession([...placed, ...dragGate(p(12, 0), p(25.5, -0.3))]))).toEqual([p(22.5, 0)]);
  });

  it('shows the gate where it would land while dragging, and selects it', () => {
    const [mode, down, move] = dragGate(p(12, 0), p(16, 0));
    const query = playSession([...placed, click({ kind: 'ground' }), mode!, down!, move!]);

    expect(centers(query)).toEqual([p(16, 0)]);
    expect(query.isDraggingFence()).toBe(true);
    expect(query.selection()).toMatchObject({ kind: 'fenceOpening', id: ids.openingId });
  });

  it('stays where it last fit when the pointer leaves the fence', () => {
    const [mode, down] = dragGate(p(12, 0), p(18, 0));
    const away: SessionStep[] = [mode!, down!, { tool: { type: 'pointerMove', point: p(18, 0) } }, { tool: { type: 'pointerMove', point: p(18, 9) } }];

    expect(centers(playSession([...placed, ...away]))).toEqual([p(18, 0)]);
    expect(centers(playSession([...placed, ...away, { tool: { type: 'pointerUp', point: p(18, 9) } }]))).toEqual([p(18, 0)]);
    expect(centers(playSession([...placed, ...dragGate(p(12, 0), p(18, 9))]))).toEqual([p(12, 0)]);
  });

  it('cannot overlap another gate', () => {
    const two = [...placed, ...placeItem('gate.single', p(6, 0))];
    const query = playSession([...two, ...dragFenceOpening(ids.fenceId, ids.openingId, p(12, 0), p(6.5, 0))]);

    // Nearest room clear of the gate at 6' is 9', not 3'.
    expect(centers(query)).toEqual([p(9, 0), p(6, 0)]);
  });

  it('can hop to another board fence, but not to a stone wall', () => {
    const fences = [...placed, ...drawFence([p(0, 10), p(24, 10)]), ...drawFence([p(0, 20), p(24, 20)], { style: 'stone' })];
    const hopped = playSession([...fences, ...dragGate(p(12, 0), p(8, 10))]);
    const refused = playSession([...fences, ...dragGate(p(12, 0), p(8, 20))]);

    expect(openings(hopped, 0)).toEqual([]);
    expect(centers(hopped, 1)).toEqual([p(8, 10)]);
    expect(hopped.selection()).toMatchObject({ kind: 'fenceOpening' });
    expect(centers(refused, 0)).toEqual([p(12, 0)]);
  });

  it('is one undo step', () => {
    const query = playSession([...placed, ...dragGate(p(12, 0), p(16, 0)), 'undo']);

    expect(centers(query)).toEqual([p(12, 0)]);
  });
});

describe('typing a gate’s width', () => {
  const placed = [...board, ...placeItem('gate.single', p(12, 0))];
  const select = selectFenceOpening(idsOf(placed).fenceId, idsOf(placed).openingId);

  it('sets the width, growing about its center', () => {
    const query = playSession([...placed, ...select, { size: 'fenceOpeningWidth', typed: `5'` }, 'enter']);

    expect(openings(query)).toEqual([expect.objectContaining({ center: p(12, 0), width: 5 })]);
    expect(query.selection()).toMatchObject({ width: `5'` });
  });

  it('previews a size until Enter, and Escape puts it back', () => {
    const typing = [...placed, ...select, { size: 'fenceOpeningWidth', typed: '6' } as SessionStep];

    expect(widths(playSession(typing))).toEqual([6]);
    expect(widths(playSession([...typing, 'escape']))).toEqual([3]);
    expect(widths(playSession([...typing, 'enter', 'undo']))).toEqual([3]);
  });

  it('slides along the fence to make room for a wider gate near an end', () => {
    const near = [...board, ...placeItem('gate.single', p(2, 0))];
    const query = playSession([...near, ...selectFenceOpening(idsOf(near).fenceId, idsOf(near).openingId), { size: 'fenceOpeningWidth', typed: '8' }, 'enter']);

    expect(openings(query)).toEqual([expect.objectContaining({ center: p(4, 0), width: 8 })]);
  });

  it('refuses a width that does not fit the run, or is not a size', () => {
    const typed = (text: string) => playSession([...placed, ...select, { size: 'fenceOpeningWidth', typed: text }]);

    expect(typed('30').sizeEdit()?.error).toBe(SIZE_DOES_NOT_FIT);
    expect(typed('6"').sizeEdit()?.error).toBe(SIZE_DOES_NOT_FIT);
    expect(typed('wide').sizeEdit()?.error).toBe(NOT_A_SIZE);
    expect(widths(typed('30'))).toEqual([3]);
  });

  it('refuses a width that would run past a fence point', () => {
    const bentGate = [...bent, ...placeItem('gate.single', p(10, 0))];
    const query = playSession([...bentGate, ...selectFenceOpening(idsOf(bentGate).fenceId, idsOf(bentGate).openingId), { size: 'fenceOpeningWidth', typed: '30' }]);

    expect(query.sizeEdit()?.error).toBe(SIZE_DOES_NOT_FIT);
  });

  it('slides clear of another gate for a wider width, and refuses one that cannot fit between', () => {
    const two = [...placed, ...placeItem('gate.single', p(15, 0))];
    const query = playSession([...two, ...select, { size: 'fenceOpeningWidth', typed: '6' }]);

    // It slides back to clear the other gate (that leaves 13.5' from the fence's start)...
    expect(openings(query)).toEqual([expect.objectContaining({ center: p(10.5, 0), width: 6 }), expect.objectContaining({ center: p(15, 0) })]);
    // ...but cannot grow past that.
    expect(playSession([...two, ...select, { size: 'fenceOpeningWidth', typed: '14' }]).sizeEdit()?.error).toBe(SIZE_DOES_NOT_FIT);
  });
});

describe('selecting and deleting', () => {
  const placed = [...board, ...placeItem('gate.single', p(12, 0))];
  const { fenceId, openingId } = idsOf(placed);

  it('selects a gate by clicking it, in the Yard tab only', () => {
    expect(playSession([...placed, ...selectFenceOpening(fenceId, openingId)]).selection()).toMatchObject({ kind: 'fenceOpening', id: openingId, fenceId, name: 'Single gate' });
    expect(playSession([...placed, { mode: 'build' }, click({ kind: 'fenceOpening', fenceId, openingId })]).selection()).toBeNull();
  });

  it('deletes the selected gate, with undo', () => {
    const deleted = [...placed, ...selectFenceOpening(fenceId, openingId), { command: { type: 'deleteSelection' } } as SessionStep];

    expect(openings(playSession(deleted))).toEqual([]);
    expect(playSession(deleted).selection()).toBeNull();
    expect(openings(playSession([...deleted, 'undo']))).toHaveLength(1);
  });

  it('is deleted with its fence', () => {
    const query = playSession([...placed, ...selectFence(fenceId), { command: { type: 'deleteSelection' } }, 'undo']);

    expect(openings(query)).toHaveLength(1);
    expect(playSession([...placed, { command: { type: 'deleteFence', fenceId } }]).fences()).toEqual([]);
  });

  it('is not selectable once the Yard tab is left', () => {
    const query = playSession([...placed, ...selectFenceOpening(fenceId, openingId), { mode: 'decorate' }]);

    expect(query.selection()).toBeNull();
  });
});

describe('the fence around a gate or gap', () => {
  it('leaves a whole fence as one run', () => {
    const [segment] = playSession(board).fences()[0]!.segments;

    expect(segment!.runs).toMatchObject([{ from: p(0, 0), to: p(24, 0), length: 24 }]);
  });

  it('stops the rails at the gate’s edges', () => {
    const query = playSession([...board, ...placeItem('gate.single', p(12, 0))]);

    expect(query.fences()[0]!.segments[0]!.runs).toMatchObject([
      { from: p(0, 0), to: p(10.5, 0), length: 10.5 },
      { from: p(13.5, 0), to: p(24, 0), length: 10.5 },
    ]);
    expect(query.fences()[0]!.openings[0]!.edges).toEqual([p(10.5, 0), p(13.5, 0)]);
  });

  it('stops the stones at a gap’s edges', () => {
    const query = playSession([...stone, ...placeItem('gap.stone', p(12, 0))]);

    expect(query.fences()[0]!.segments[0]!.runs.map((r) => [r.from.x, r.to.x])).toEqual([
      [0, 10.5],
      [13.5, 24],
    ]);
  });

  it('leaves no run for a gate that takes a whole run, and keeps the other runs', () => {
    const query = playSession([...bent, ...placeItem('gate.double', p(12, 0)), ...placeItem('gate.single', p(24, 8))]);
    const runs = query.fences()[0]!.segments.map((s) => s.runs.length);

    expect(runs).toEqual([2, 2]);
  });

  it('puts a post at each edge of a gate', () => {
    const query = playSession([...board, ...placeItem('gate.single', p(12, 0))]);

    // Posts every 8' (24' in three bays), and one each side of the gate.
    expect(query.fences()[0]!.posts.map((post) => post.x)).toEqual([0, 8, 10.5, 13.5, 16, 24]);
  });

  it('drops a post that would stand inside a gate or gap', () => {
    const query = playSession([...board, ...placeItem('gate.double', p(8, 0))]);

    expect(query.fences()[0]!.posts.map((post) => post.x)).toEqual([0, 5, 11, 16, 24]);
    expect(playSession([...stone, ...placeItem('gap.stone', p(8, 0))]).fences()[0]!.posts.map((post) => post.x)).toEqual([0, 6.5, 9.5, 16, 24]);
  });

  it('keeps the post at a fence point beside a gate that touches it', () => {
    const query = playSession([...board, ...placeItem('gate.single', p(0, 0))]);

    expect(query.fences()[0]!.posts.map((post) => post.x)).toEqual([0, 3, 8, 16, 24]);
  });

  it('puts the post for an edge on the grid only where it falls', () => {
    const query = playSession([...bent, ...placeItem('gate.single', p(24, 8))]);

    expect(query.fences()[0]!.posts.filter((post) => post.x === 24).map((post) => post.y)).toEqual([0, 6.5, 9.5, 16]);
  });
});

describe('gates and gaps on a fence that changes', () => {
  const placed = [...board, ...placeItem('gate.single', p(12, 0))];
  const { fenceId } = idsOf(placed);

  it('stays where it is when the fence stretches or a point at its start moves', () => {
    expect(centers(playSession([...placed, ...dragFencePoint(fenceId, 1, p(24, 0), p(30, 0))]))).toEqual([p(12, 0)]);
    expect(centers(playSession([...placed, ...dragFencePoint(fenceId, 0, p(0, 0), p(-6, 0))]))).toEqual([p(12, 0)]);
    expect(openings(playSession([...placed, ...dragFencePoint(fenceId, 0, p(0, 0), p(-6, 0))]))[0]!.offset).toBe(18);
  });

  it('slides to stay in a run that gets too short to hold it where it was', () => {
    const query = playSession([...placed, ...dragFencePoint(fenceId, 1, p(24, 0), p(10, 0))]);

    expect(openings(query)).toEqual([expect.objectContaining({ center: p(8.5, 0), width: 3 })]);
  });

  it('narrows to fit a run that gets short, and goes when none is left', () => {
    expect(widths(playSession([...placed, ...dragFencePoint(fenceId, 1, p(24, 0), p(2, 0))]))).toEqual([2]);
    const typedShort = (length: string) => [...placed, ...selectFence(fenceId, 0), { size: 'fenceLength', typed: length } as SessionStep, 'enter' as const];
    expect(widths(playSession(typedShort(`2'`)))).toEqual([2]);
    // A run shorter than the narrowest gate holds nothing.
    expect(openings(playSession(typedShort('6"')))).toEqual([]);
    expect(openings(playSession([...typedShort('6"'), 'undo']))).toEqual([expect.objectContaining({ center: p(12, 0), width: 3 })]);
  });

  it('is kept when the fence’s length is typed', () => {
    const query = playSession([...placed, ...selectFence(fenceId, 0), { size: 'fenceLength', typed: `40'` }, 'enter']);

    expect(centers(query)).toEqual([p(12, 0)]);
  });

  it('stays on its own run when another run’s point moves', () => {
    const steps = [...bent, ...placeItem('gate.single', p(24, 8))];
    const fenceOf = idsOf(steps).fenceId;
    const moved = playSession([...steps, ...dragFencePoint(fenceOf, 0, p(0, 0), p(-10, 0))]);

    expect(openings(moved)).toEqual([expect.objectContaining({ center: p(24, 8), segment: 1, offset: 42 })]);
  });

  it('turns with a run whose end point swings', () => {
    const query = playSession([...placed, ...dragFencePoint(fenceId, 1, p(24, 0), p(0, 24))]);

    // The point at (12, 0) is now 12' along the new run's line only by projection: the gate keeps its spot along the run.
    expect(openings(query)).toEqual([expect.objectContaining({ segment: 0, width: 3, angle: Math.PI / 2 })]);
  });

  it('follows a shared point moved from the other fence', () => {
    const joined = [...board, ...drawFence([p(24, 0), p(24, 20)]), ...placeItem('gate.single', p(24, 10))];
    const firstId = playSession(joined).fences()[0]!.fenceId;
    const query = playSession([...joined, ...dragFencePoint(firstId, 1, p(24, 0), p(24, -10))]);

    expect(openings(query, 1)).toEqual([expect.objectContaining({ center: p(24, 10), width: 3 })]);
  });

  it('is undone with the point', () => {
    const query = playSession([...placed, ...dragFencePoint(fenceId, 1, p(24, 0), p(2, 0)), 'undo']);

    expect(openings(query)).toEqual([expect.objectContaining({ center: p(12, 0), width: 3 })]);
  });

  it('becomes a gap in a fence that turns to stone, and a gate again going back', () => {
    const toStone = playSession([...placed, { command: { type: 'setFenceStyle', fenceId, style: 'stone' } }]);

    expect(openings(toStone)).toEqual([expect.objectContaining({ style: 'gap.stone', kind: 'gap', center: p(12, 0), width: 3 })]);
    const back = playSession([...placed, { command: { type: 'setFenceStyle', fenceId, style: 'stone' } }, { command: { type: 'setFenceStyle', fenceId, style: 'board' } }]);
    expect(openings(back)).toEqual([expect.objectContaining({ style: 'gate.single', center: p(12, 0), width: 3 })]);
  });

  it('becomes a double gate when a wide gap goes back to a board fence', () => {
    const wide = [...stone, ...placeItem('gap.stone', p(12, 0))];
    const wideId = idsOf(wide);
    const query = playSession([
      ...wide,
      ...selectFenceOpening(wideId.fenceId, wideId.openingId),
      { size: 'fenceOpeningWidth', typed: '6' },
      'enter',
      { command: { type: 'setFenceStyle', fenceId: wideId.fenceId, style: 'board' } },
    ]);

    expect(openings(query)).toEqual([expect.objectContaining({ style: 'gate.double', width: 6 })]);
  });
});

describe('saving gates and gaps', () => {
  it('keeps them through export and import', () => {
    const editor = createEditor({ newId: sequentialIds() });
    play(editor, [...board, ...placeItem('gate.double', p(12, 0))]);
    const project = editor.query.project();

    const reopened = createEditor({ project: migrateProject(JSON.parse(JSON.stringify(project))) });

    expect(openings(reopened.query)).toEqual(openings(editor.query));
    expect(openings(reopened.query)).toHaveLength(1);
  });

  it('opens a project saved before gates existed, with none', () => {
    const project = playSession(board).project();
    const query = createEditor({ project: migrateProject(project) }).query;

    expect(project.plans[0]!.yard.fences[0]).not.toHaveProperty('openings');
    expect(openings(query)).toEqual([]);
  });

  it('is damaged when a fence has a gate that makes no sense', () => {
    const project = playSession(board).project();
    const [plan] = project.plans;
    const [fence] = plan!.yard.fences;
    const withOpenings = (list: unknown) => () =>
      migrateProject({ ...project, plans: [{ ...plan, yard: { ...plan!.yard, fences: [{ ...fence, openings: list }] } }] });
    const gate = { id: 'g', style: 'gate.single', offset: 12, width: 3 };

    expect(withOpenings([gate])).not.toThrow();
    expect(withOpenings([{ ...gate, style: 'portcullis' }])).toThrow(ProjectFileError);
    expect(withOpenings([{ ...gate, width: 0 }])).toThrow(ProjectFileError);
    expect(withOpenings([{ ...gate, offset: 'middle' }])).toThrow(ProjectFileError);
    expect(withOpenings('gate')).toThrow(ProjectFileError);
  });
});

describe('gates and gaps on sloping ground', () => {
  /** The same stroke, again and again, for a hill that isn't a bump: 24 ft across, centered on (40, 40). */
  const hill: SessionStep[] = Array.from({ length: 8 }, () => brushTerrain('raise', 24, [p(40, 40)])).flat();
  const across = (style?: 'stone') => drawFence([p(0, 40), p(80, 40)], style ? { style } : {});

  it('lies on flat ground at the fence’s height', () => {
    const [gate] = openings(playSession([...board, ...placeItem('gate.single', p(12, 0))]));

    expect(gate!.rail.map((r) => [r.distance, r.base, r.top])).toEqual([
      [10.5, 0, 4],
      [13.5, 0, 4],
    ]);
  });

  it('follows the ground from edge to edge, its top the ground plus the fence’s height', () => {
    const query = playSession([...hill, ...across(), ...placeItem('gate.single', p(40, 40))]);
    const [gate] = openings(query);

    expect(gate!.rail[0]).toMatchObject({ at: p(38.5, 40), distance: 38.5 });
    expect(gate!.rail.at(-1)).toMatchObject({ at: p(41.5, 40), distance: 41.5 });
    // The ground bends at the terrain's grid lines (x = 40 here), so the top does not run straight from edge to edge.
    expect(gate!.rail.length).toBeGreaterThan(2);
    for (const point of gate!.rail) {
      expect(point.base).toBe(query.groundHeight(point.at));
      expect(point.top).toBeCloseTo(point.base + 4, 9);
    }
    expect(gate!.rail[0]!.base).toBeGreaterThan(1);
  });

  it('stops the rails at the gate’s edges, each run on the ground', () => {
    const query = playSession([...hill, ...across(), ...placeItem('gate.double', p(40, 40))]);
    const [before, after] = query.fences()[0]!.segments[0]!.runs;

    expect(before!.rail[0]!.distance).toBe(0);
    expect(before!.rail.at(-1)).toMatchObject({ distance: 37, at: p(37, 40) });
    expect(after!.rail[0]).toMatchObject({ distance: 43, at: p(43, 40) });
    expect(after!.rail.at(-1)!.distance).toBe(80);
    for (const point of [...before!.rail, ...after!.rail]) {
      expect(point.base).toBe(query.groundHeight(point.at));
      expect(point.top).toBeCloseTo(point.base + 4, 9);
    }
  });

  it('puts the posts either side of a gap on the ground, as tall as the wall', () => {
    const query = playSession([...hill, ...across('stone'), ...placeItem('gap.stone', p(40, 40))]);
    const fence = query.fences()[0]!;
    const edge = fence.standingPosts.filter((post) => post.at.x === 38.5 || post.at.x === 41.5);

    expect(edge).toHaveLength(2);
    for (const post of edge) {
      expect(post.base).toBe(query.groundHeight(post.at));
      expect(post.top).toBeCloseTo(post.base + 3, 9);
    }
    expect(fence.standingPosts.map((post) => post.at)).toEqual(fence.posts);
  });

  it('follows the ground again after the hill is raised under a gate', () => {
    const before = playSession([...across(), ...placeItem('gate.single', p(40, 40))]);
    const after = playSession([...across(), ...placeItem('gate.single', p(40, 40)), ...hill]);

    expect(openings(before)[0]!.rail.every((r) => r.base === 0)).toBe(true);
    expect(openings(after)[0]!.rail.every((r) => r.base > 1)).toBe(true);
  });
});
