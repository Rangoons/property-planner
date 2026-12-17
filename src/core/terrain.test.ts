import { describe, expect, it } from 'vitest';
import { createEditor, type Queries } from './editor';
import { exportProjectFile, importProjectFile, readProjectFile, type ImageCodec } from './projectFile';
import { migrateProject } from './migrations';
import { createMemoryStorage } from './storage';
import { brushTerrain, drawRoom, play, playSession, sequentialIds, type SessionStep } from './testing/session';

const p = (x: number, y: number) => ({ x, y });
const next: SessionStep = { command: { type: 'setupNext' } };

// A 1000 × 800 pixel satellite image, 100 pixels = 52 ft, turned a quarter: 416 ft wide and 520 ft long on the plan.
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

/** The same stroke, again and again, for a hill that isn't a bump. */
const times = (n: number, steps: SessionStep[]): SessionStep[] => Array.from({ length: n }, () => steps).flat();

describe('the Terrain tool', () => {
  it('belongs to the Yard tab, and opens it', () => {
    const query = playSession([{ selectTool: 'terrain' }]);

    expect(query.mode()).toBe('yard');
    expect(query.activeTool()).toBe('terrain');
  });

  it('is not in the other tabs', () => {
    const editor = createEditor({ newId: sequentialIds() });
    editor.setMode('decorate');

    editor.selectTool('terrain');

    expect(editor.query.activeTool()).toBe('select');
  });

  it('starts with the raise brush at a middling size, and remembers what was chosen', () => {
    const fresh = playSession([]);
    expect(fresh.terrainBrush()).toBe('raise');
    expect(fresh.brushSize()).toBeGreaterThan(4);
    expect(fresh.brushSize()).toBeLessThan(100);

    const chosen = playSession([{ terrainBrush: 'lower' }, { brushSize: 35 }]);
    expect(chosen.terrainBrush()).toBe('lower');
    expect(chosen.brushSize()).toBe(35);
  });

  it('keeps the brush size between the smallest and largest', () => {
    expect(playSession([{ brushSize: 1 }]).brushSize()).toBe(4);
    expect(playSession([{ brushSize: 5000 }]).brushSize()).toBe(100);
  });

  it('does nothing when the yard is hidden below ground level', () => {
    const query = playSession([{ command: { type: 'addLevel', where: 'below' } }, ...brushTerrain('raise', 20, [p(40, 40)])]);

    expect(query.groundHeight(p(40, 40))).toBe(0);
  });
});

describe('the raise brush', () => {
  it('leaves untouched ground at height 0', () => {
    const query = playSession([]);

    expect(query.groundHeight(p(10, 10))).toBe(0);
  });

  it('lifts the ground under the stroke, most at the brush center', () => {
    const query = playSession(brushTerrain('raise', 20, [p(40, 40)]));

    const center = query.groundHeight(p(40, 40));
    const nearby = query.groundHeight(p(44, 40));
    expect(center).toBeGreaterThan(0);
    expect(nearby).toBeGreaterThan(0);
    expect(nearby).toBeLessThan(center);
  });

  it('leaves the ground outside the brush alone', () => {
    const query = playSession(brushTerrain('raise', 20, [p(40, 40)]));

    expect(query.groundHeight(p(52, 40))).toBe(0);
    expect(query.groundHeight(p(40, -30))).toBe(0);
  });

  it('reaches as far as the size says', () => {
    const small = playSession(brushTerrain('raise', 12, [p(40, 40)]));
    const large = playSession(brushTerrain('raise', 60, [p(40, 40)]));

    expect(small.groundHeight(p(60, 40))).toBe(0);
    expect(large.groundHeight(p(60, 40))).toBeGreaterThan(0);
  });

  it('raises more along a longer stroke and more again on a second pass', () => {
    const dab = playSession(brushTerrain('raise', 20, [p(40, 40)]));
    const sweep = playSession(brushTerrain('raise', 20, [p(0, 40), p(40, 40), p(80, 40)]));
    const twice = playSession([...brushTerrain('raise', 20, [p(0, 40), p(80, 40)]), ...brushTerrain('raise', 20, [p(0, 40), p(80, 40)])]);

    expect(sweep.groundHeight(p(40, 40))).toBeGreaterThan(dab.groundHeight(p(40, 40)));
    expect(sweep.groundHeight(p(0, 40))).toBeGreaterThan(0);
    expect(sweep.groundHeight(p(80, 40))).toBeGreaterThan(0);
    expect(twice.groundHeight(p(40, 40))).toBeCloseTo(sweep.groundHeight(p(40, 40)) * 2, 1);
  });

  it('does the same however many moves the pointer takes to get there', () => {
    const quick = playSession(brushTerrain('raise', 20, [p(0, 40), p(80, 40)]));
    const slow = playSession(brushTerrain('raise', 20, [p(0, 40), p(7, 40), p(8, 40), p(33, 40), p(61, 40), p(80, 40)]));

    for (const x of [0, 10, 40, 70, 80]) expect(slow.groundHeight(p(x, 40))).toBeCloseTo(quick.groundHeight(p(x, 40)), 6);
  });

  it('never makes a hill taller than the limit', () => {
    const query = playSession(times(300, brushTerrain('raise', 40, [p(40, 40)])));

    expect(query.groundHeight(p(40, 40))).toBeLessThanOrEqual(30);
    expect(query.groundHeight(p(40, 40))).toBeGreaterThan(20);
  });
});

describe('the lower brush', () => {
  it('digs the ground down by as much as raise lifts it', () => {
    const up = playSession(brushTerrain('raise', 20, [p(40, 40)]));
    const down = playSession(brushTerrain('lower', 20, [p(40, 40)]));

    expect(down.groundHeight(p(40, 40))).toBeLessThan(0);
    expect(down.groundHeight(p(40, 40))).toBeCloseTo(-up.groundHeight(p(40, 40)), 6);
    expect(down.groundHeight(p(44, 40))).toBeCloseTo(-up.groundHeight(p(44, 40)), 6);
  });

  it('undoes a raise', () => {
    const query = playSession([...brushTerrain('raise', 20, [p(40, 40)]), ...brushTerrain('lower', 20, [p(40, 40)])]);

    expect(query.groundHeight(p(40, 40))).toBe(0);
    expect(query.groundHeight(p(44, 40))).toBe(0);
    expect(Object.keys(query.activePlan().yard.terrain.heights)).toEqual([]);
  });
});

describe('the ground past the satellite image', () => {
  // The image covers x from -208 to 208 on the plan, and is centered 52 ft north of the origin.
  const edge = 208;
  const hill = times(12, brushTerrain('raise', 100, [p(edge - 60, 0), p(edge - 10, 0), p(edge - 1, 0), p(edge + 30, 0)]));

  it('has the image where these numbers say it does', () => {
    const image = playSession(propertySetup).groundImage()!;

    expect(image.center.x).toBeCloseTo(0, 6);
    expect(image.center.y).toBeCloseTo(52, 6);
    expect(image.heightFeet / 2).toBeCloseTo(edge, 6);
  });

  it('stays at height 0 at the image’s edge and beyond, whatever is brushed there', () => {
    const query = playSession([...propertySetup, ...hill]);

    expect(query.groundHeight(p(edge - 40, 0))).toBeGreaterThan(1);
    expect(query.groundHeight(p(edge, 0))).toBe(0);
    for (const beyond of [1, 5, 30, 200]) expect(query.groundHeight(p(edge + beyond, 0))).toBe(0);
  });

  it('has no cliff at the edge: the ground never steps by more than a foot over a foot', () => {
    const query = playSession([...propertySetup, ...hill]);

    let steepest = 0;
    for (let x = edge - 80; x < edge + 40; x += 1) {
      steepest = Math.max(steepest, Math.abs(query.groundHeight(p(x + 1, 0)) - query.groundHeight(p(x, 0))));
    }
    expect(steepest).toBeLessThanOrEqual(1);
  });

  it('does not change at all when a stroke is entirely beyond the edge', () => {
    const editor = createEditor({ newId: sequentialIds() });
    play(editor, [...propertySetup, ...brushTerrain('raise', 20, [p(edge + 100, 0)])]);

    expect(editor.query.groundHeight(p(edge + 100, 0))).toBe(0);
    expect(editor.query.activePlan().yard.terrain.heights).toEqual({});
    expect(editor.query.canUndo()).toBe(true); // setup is the only step
    play(editor, ['undo']);
    expect(editor.query.groundImage()).toBeNull();
  });
});

describe('one stroke is one undo step', () => {
  const stroke = brushTerrain('raise', 20, [p(0, 40), p(30, 40), p(60, 40)]);

  it('undoes whole, and redoes whole', () => {
    const done = playSession(stroke);
    const undone = playSession([...stroke, 'undo']);
    const redone = playSession([...stroke, 'undo', 'redo']);

    expect(done.groundHeight(p(30, 40))).toBeGreaterThan(0);
    expect(undone.groundHeight(p(30, 40))).toBe(0);
    expect(undone.groundHeight(p(0, 40))).toBe(0);
    expect(undone.canUndo()).toBe(false);
    expect(redone.groundHeight(p(30, 40))).toBe(done.groundHeight(p(30, 40)));
  });

  it('counts two strokes as two steps', () => {
    const query = playSession([...stroke, ...brushTerrain('raise', 20, [p(0, 80), p(60, 80)]), 'undo']);

    expect(query.groundHeight(p(30, 80))).toBe(0);
    expect(query.groundHeight(p(30, 40))).toBeGreaterThan(0);
  });

  it('shows the ground rising as the pointer drags, and is an undo step only on release', () => {
    const editor = createEditor({ newId: sequentialIds() });
    play(editor, [{ selectTool: 'terrain' }, { tool: { type: 'pointerDown', point: p(0, 40) } }, { tool: { type: 'pointerMove', point: p(40, 40) } }]);

    expect(editor.query.groundHeight(p(20, 40))).toBeGreaterThan(0);
    expect(editor.query.canUndo()).toBe(false);
    expect(editor.query.project().plans[0]!.yard.terrain.heights).toEqual({});

    play(editor, [{ tool: { type: 'pointerUp', point: p(40, 40) } }]);

    expect(editor.query.canUndo()).toBe(true);
    expect(editor.query.groundHeight(p(20, 40))).toBeGreaterThan(0);
  });

  it('puts a stroke down if the tool is changed halfway', () => {
    const editor = createEditor({ newId: sequentialIds() });
    play(editor, [{ selectTool: 'terrain' }, { tool: { type: 'pointerDown', point: p(0, 40) } }, { selectTool: 'select' }]);

    expect(editor.query.groundHeight(p(0, 40))).toBe(0);
    expect(editor.query.canUndo()).toBe(false);
  });

  it('is not an undo step when the brush size or brush is changed', () => {
    const query = playSession([{ terrainBrush: 'lower' }, { brushSize: 50 }]);

    expect(query.canUndo()).toBe(false);
  });
});

describe('the brush cursor', () => {
  it('follows the pointer while the Terrain tool is out, at the brush’s radius', () => {
    const editor = createEditor({ newId: sequentialIds() });
    play(editor, [{ selectTool: 'terrain' }, { brushSize: 30 }, { tool: { type: 'pointerMove', point: p(12, 7) } }]);

    expect(editor.query.brushCursor()).toEqual({ center: p(12, 7), radius: 15, brush: 'raise' });
    play(editor, [{ selectTool: 'select' }]);
    expect(editor.query.brushCursor()).toBeNull();
  });
});

describe('the terrain and the house', () => {
  const room = drawRoom(p(0, 0), p(13, 10.5));
  const raised = brushTerrain('raise', 100, [p(-40, 5), p(60, 5)]);
  const lowered = brushTerrain('lower', 40, [p(-12, 5), p(-12, 15)]);

  /** The middle of each triangle of a mesh. */
  function centers(query: Queries) {
    const mesh = query.terrainMesh()!;
    const at = (v: number) => p(mesh.positions[v * 3]!, mesh.positions[v * 3 + 1]!);
    const found: { x: number; y: number }[] = [];
    for (let t = 0; t < mesh.indices.length; t += 3) {
      const [a, b, c] = [at(mesh.indices[t]!), at(mesh.indices[t + 1]!), at(mesh.indices[t + 2]!)];
      found.push(p((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3));
    }
    return found;
  }

  it('has no mesh while the ground is flat', () => {
    expect(playSession(room).terrainMesh()).toBeNull();
  });

  it('is not drawn inside the house’s footprint, walls included', () => {
    const query = playSession([...room, ...raised]);

    const found = centers(query);
    expect(found.length).toBeGreaterThan(1000);
    // From the outside face of the walls (a quarter foot out from the wall lines) all the way in.
    const inside = found.filter((c) => c.x > -0.2 && c.x < 13.2 && c.y > -0.2 && c.y < 10.7);
    expect(inside).toEqual([]);
    // ...but right up to them.
    expect(found.some((c) => c.x < -0.2 && c.x > -1.5 && c.y > 2 && c.y < 8)).toBe(true);
    expect(found.some((c) => c.x > 13.2 && c.x < 14.5 && c.y > 2 && c.y < 8)).toBe(true);
  });

  it('is drawn over a floor above the ground, since the ground goes on under it', () => {
    const upstairs: SessionStep = { command: { type: 'addLevel', where: 'above' } };
    const query = playSession([...room, upstairs, ...drawRoom(p(20, 0), p(33, 10.5)), ...raised]);

    expect(centers(query).some((c) => c.x > 22 && c.x < 30 && c.y > 2 && c.y < 8)).toBe(true);
  });

  it('shows the lowered ground beside the house, below the floor, up to the wall', () => {
    const query = playSession([...room, ...lowered]);

    expect(query.groundHeight(p(-12, 5))).toBeLessThan(-0.5);
    expect(query.groundHeight(p(-2, 5))).toBeLessThan(0);
    expect(centers(query).some((c) => c.x < -0.2 && c.x > -1.5 && c.y > 2 && c.y < 8)).toBe(true);
  });

  it('leaves the house exactly as it was whatever is done to the terrain', () => {
    const before = playSession(room);
    const after = playSession([...room, ...raised, ...lowered]);

    expect(after.levels()).toEqual(before.levels());
    expect(after.wallSolids()).toEqual(before.wallSolids());
    expect(after.roomFloors()).toEqual(before.roomFloors());
  });

  it('keeps the same mesh object until the terrain or the house changes', () => {
    const editor = createEditor({ newId: sequentialIds() });
    play(editor, [...room, ...raised]);

    const mesh = editor.query.terrainMesh();
    expect(editor.query.terrainMesh()).toBe(mesh);
    play(editor, [{ brushSize: 30 }]);
    expect(editor.query.terrainMesh()).toBe(mesh);
    play(editor, drawRoom(p(30, 0), p(40, 10)));
    expect(editor.query.terrainMesh()).not.toBe(mesh);
  });
});

describe('the terrain and plans', () => {
  const todayId = () => playSession([]).activePlan().id;
  const duplicate: SessionStep = { command: { type: 'duplicatePlan', planId: todayId() } };
  const sculpt = brushTerrain('raise', 20, [p(40, 40)]);

  it('is copied when a plan is duplicated, and then sculpted on its own', () => {
    const copied = playSession([...sculpt, duplicate]);
    const height = copied.groundHeight(p(40, 40));
    expect(height).toBeGreaterThan(0);

    const copyChanged = playSession([...sculpt, duplicate, ...brushTerrain('raise', 20, [p(40, 40)])]);
    expect(copyChanged.groundHeight(p(40, 40))).toBeGreaterThan(height);
    const original = playSession([...sculpt, duplicate, ...brushTerrain('raise', 20, [p(40, 40)]), { command: { type: 'switchPlan', planId: todayId() } }]);
    expect(original.groundHeight(p(40, 40))).toBe(height);
  });
});

describe('saving the terrain', () => {
  const codec: ImageCodec<string> = { encode: async (image) => image, decode: async (data) => data };

  it('stores a coarse grid, and only the nodes that were sculpted', () => {
    const { cellSize, heights } = playSession(brushTerrain('raise', 20, [p(40, 40)])).activePlan().yard.terrain;

    expect(cellSize).toBe(4);
    // A brush 20 ft across touches the nodes within 10 ft of its center: about 20 of them.
    const nodes = Object.keys(heights);
    expect(nodes.length).toBeGreaterThan(10);
    expect(nodes.length).toBeLessThan(30);
    expect(heights['10,10']).toBeGreaterThan(0);
    expect(JSON.stringify(heights).length).toBeLessThan(600);
  });

  it('survives export and import', async () => {
    const storage = createMemoryStorage<string>();
    const source = createEditor({ newId: sequentialIds() });
    play(source, [...brushTerrain('raise', 20, [p(0, 40), p(60, 40)]), ...brushTerrain('lower', 30, [p(-50, -50)])]);
    const text = await exportProjectFile(source, storage, codec, new Date('2026-03-01T12:00:00Z'));

    const editor = createEditor({ newId: sequentialIds() });
    await importProjectFile(editor, createMemoryStorage<string>(), await readProjectFile(text, codec));

    for (const point of [p(0, 40), p(30, 40), p(60, 40), p(-50, -50), p(10, 10)]) {
      expect(editor.query.groundHeight(point)).toBe(source.query.groundHeight(point));
    }
    expect(editor.query.groundHeight(p(30, 40))).toBeGreaterThan(0);
    expect(editor.query.groundHeight(p(-50, -50))).toBeLessThan(0);
  });

  it('opens flat from a project saved before the terrain, and can then be sculpted', () => {
    const current = playSession([]);
    const [plan] = current.project().plans;
    const { terrain: _, ...yard } = plan!.yard;
    const old = { ...current.project(), schemaVersion: 2, plans: [{ ...plan!, yard }] };

    const editor = createEditor({ project: migrateProject(old), newId: sequentialIds() });

    expect(editor.query.groundHeight(p(40, 40))).toBe(0);
    play(editor, brushTerrain('raise', 20, [p(40, 40)]));
    expect(editor.query.groundHeight(p(40, 40))).toBeGreaterThan(0);
  });

  it('is damaged when the terrain makes no sense', () => {
    const current = playSession([]).project();
    const broken = (terrain: unknown) => () => migrateProject({ ...current, plans: [{ ...current.plans[0], yard: { surfaces: [], fences: [], items: [], terrain } }] });

    expect(broken({ cellSize: 4, heights: { '1,2': 3 } })).not.toThrow();
    expect(broken({ cellSize: 0, heights: {} })).toThrow();
    expect(broken({ cellSize: 4, heights: { nonsense: 3 } })).toThrow();
    expect(broken({ cellSize: 4, heights: { '1,2': 'tall' } })).toThrow();
  });
});
