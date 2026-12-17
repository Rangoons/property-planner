import { describe, expect, it } from 'vitest';
import type { Queries, SurfaceView } from './editor';
import { brushTerrain, drawFence, drawPath, drawShape, drawSurface, placeItem, playSession, type SessionStep } from './testing/session';

const p = (x: number, y: number) => ({ x, y });

/** The same stroke, again and again, for a hill that isn't a bump. */
const times = (n: number, steps: SessionStep[]): SessionStep[] => Array.from({ length: n }, () => steps).flat();

/** A hill 24 ft across centered on (40, 40). */
const hill: SessionStep[] = times(8, brushTerrain('raise', 24, [p(40, 40)]));

describe('yard items on the terrain', () => {
  it('sit on flat ground at height 0', () => {
    const query = playSession(placeItem('tree.deciduous', p(40, 40)));

    expect(query.yardItems()[0]!.elevation).toBe(0);
  });

  it('stand at the ground height under their center', () => {
    const query = playSession([...placeItem('tree.deciduous', p(40, 40)), ...hill]);

    const [tree] = query.yardItems();
    expect(tree!.elevation).toBeGreaterThan(1);
    expect(tree!.elevation).toBe(query.groundHeight(p(40, 40)));
  });

  it('rise with the ground right away when it is sculpted under them, and their plan position never changes', () => {
    const before = playSession(placeItem('bed.raised', p(40, 40)));
    const after = playSession([...placeItem('bed.raised', p(40, 40)), ...hill]);

    expect(after.yardItems()[0]!.position).toEqual(before.yardItems()[0]!.position);
    expect(after.yardItems()[0]!.elevation).toBeGreaterThan(before.yardItems()[0]!.elevation);
  });

  it('stay at 0 when the hill is somewhere else', () => {
    const query = playSession([...placeItem('tree.deciduous', p(-100, -100)), ...hill]);

    expect(query.yardItems()[0]!.elevation).toBe(0);
  });

  it('rise with a brush stroke that is still being dragged', () => {
    const query = playSession([
      ...placeItem('tree.deciduous', p(40, 40)),
      { selectTool: 'terrain' },
      { brushSize: 24 },
      { tool: { type: 'pointerDown', point: p(40, 40) } },
      { tool: { type: 'pointerMove', point: p(41, 40) } },
    ]);

    expect(query.yardItems()[0]!.elevation).toBe(query.groundHeight(p(40, 40)));
    expect(query.yardItems()[0]!.elevation).toBeGreaterThan(0);
  });

  it('drop back when the sculpting is undone', () => {
    const query = playSession([...placeItem('tree.deciduous', p(40, 40)), ...hill, ...Array(8).fill('undo')]);

    expect(query.yardItems()[0]!.elevation).toBe(0);
  });
});

/** The triangles of a draped surface: each corner as plan x, y and height. */
const triangles = (surface: SurfaceView) => {
  const { positions, indices } = surface.mesh;
  const corner = (index: number) => ({ x: positions[index * 3]!, y: positions[index * 3 + 1]!, h: positions[index * 3 + 2]! });
  const out = [];
  for (let i = 0; i < indices.length; i += 3) out.push([corner(indices[i]!), corner(indices[i + 1]!), corner(indices[i + 2]!)] as const);
  return out;
};
const planArea = (surface: SurfaceView) =>
  triangles(surface).reduce((sum, [a, b, c]) => sum + Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2, 0);
const longestEdge = (surface: SurfaceView) =>
  Math.max(...triangles(surface).flatMap(([a, b, c]) => [[a, b], [b, c], [c, a]].map(([m, n]) => Math.hypot(m!.x - n!.x, m!.y - n!.y))));
const sitsOnGround = (query: Queries, surface: SurfaceView) =>
  surface.mesh.positions.every((_, i) => {
    if (i % 3 !== 0) return true;
    const x = surface.mesh.positions[i]!;
    const y = surface.mesh.positions[i + 1]!;
    return Math.abs(surface.mesh.positions[i + 2]! - query.groundHeight(p(x, y))) < 1e-9;
  });

const L = [p(0, 0), p(80, 0), p(80, 40), p(40, 40), p(40, 80), p(0, 80)];

describe('surfaces on the terrain', () => {
  it('lie flat at height 0 on flat ground', () => {
    const surface = playSession(drawSurface(p(0, 0), p(20, 10))).surfaces()[0]!;

    expect(surface.outlineHeights).toEqual([0, 0, 0, 0]);
    expect(surface.mesh.positions.filter((_, i) => i % 3 === 2).every((h) => h === 0)).toBe(true);
    expect(planArea(surface)).toBeCloseTo(200);
  });

  it('report the ground height under each outline point', () => {
    const query = playSession([...drawSurface(p(36, 36), p(60, 60)), ...hill]);

    const surface = query.surfaces()[0]!;
    expect(surface.outlineHeights).toEqual(surface.outline.map((corner) => query.groundHeight(corner)));
    expect(Math.max(...surface.outlineHeights)).toBeGreaterThan(0.5);
  });

  it('follow a slope with no gaps: the triangles cover exactly the surface, and each corner is on the ground', () => {
    const query = playSession([...drawShape(L), ...hill]);

    const surface = query.surfaces()[0]!;
    expect(planArea(surface)).toBeCloseTo(4800, 3);
    expect(sitsOnGround(query, surface)).toBe(true);
    expect(Math.max(...surface.mesh.positions.filter((_, i) => i % 3 === 2))).toBeGreaterThan(1);
  });

  it('are cut into triangles no bigger than a terrain cell, so they cannot float across a hollow', () => {
    const query = playSession([...drawSurface(p(0, 0), p(60, 60)), ...hill]);

    expect(longestEdge(query.surfaces()[0]!)).toBeLessThanOrEqual(4);
  });

  it('follow a path across a hill', () => {
    const query = playSession([...drawPath([p(0, 40), p(40, 40), p(80, 60)], { width: 8 }), ...hill]);

    const surface = query.surfaces()[0]!;
    expect(sitsOnGround(query, surface)).toBe(true);
    expect(planArea(surface)).toBeCloseTo(surface.area, 3);
    expect(Math.max(...surface.outlineHeights)).toBeGreaterThan(0.5);
  });

  it('move with the ground the moment it is sculpted, and keep their plan outline and area', () => {
    const before = playSession(drawSurface(p(30, 30), p(70, 70))).surfaces()[0]!;
    const after = playSession([...drawSurface(p(30, 30), p(70, 70)), ...hill]).surfaces()[0]!;

    expect(after.outline).toEqual(before.outline);
    expect(after.area).toBe(before.area);
    expect(after.label).toBe(before.label);
    expect(after.center).toEqual(before.center);
    expect(Math.max(...after.outlineHeights)).toBeGreaterThan(Math.max(...before.outlineHeights));
  });

  it('follow a brush stroke that is still being dragged', () => {
    const query = playSession([
      ...drawSurface(p(30, 30), p(70, 70)),
      { selectTool: 'terrain' },
      { brushSize: 24 },
      { tool: { type: 'pointerDown', point: p(40, 40) } },
      { tool: { type: 'pointerMove', point: p(41, 40) } },
    ]);

    const surface = query.surfaces()[0]!;
    expect(sitsOnGround(query, surface)).toBe(true);
    expect(Math.max(...surface.mesh.positions.filter((_, i) => i % 3 === 2))).toBeGreaterThan(0);
  });

  it('drop back flat when the sculpting is undone', () => {
    const query = playSession([...drawSurface(p(30, 30), p(70, 70)), ...hill, ...Array(8).fill('undo')]);

    expect(query.surfaces()[0]!.outlineHeights).toEqual([0, 0, 0, 0]);
  });
});

describe('fences on the terrain', () => {
  const run = [p(0, 40), p(80, 40)];

  it('stand at height 0 on flat ground, posts as tall as the fence', () => {
    const [fence] = playSession(drawFence(run)).fences();

    expect(fence!.standingPosts.map((post) => post.base)).toEqual(Array(fence!.posts.length).fill(0));
    expect(fence!.standingPosts.every((post) => post.top === 4)).toBe(true);
    expect(fence!.segments[0]!.rail.map((r) => [r.base, r.top])).toEqual([[0, 4], [0, 4]]);
  });

  it('put each post on the ground where it stands, straight up, as tall as the fence', () => {
    const query = playSession([...drawFence(run), ...hill]);

    const [fence] = query.fences();
    expect(fence!.standingPosts.map((post) => post.at)).toEqual(fence!.posts);
    for (const post of fence!.standingPosts) {
      expect(post.base).toBe(query.groundHeight(post.at));
      expect(post.top - post.base).toBeCloseTo(4);
    }
    expect(Math.max(...fence!.standingPosts.map((post) => post.base))).toBeGreaterThan(1);
  });

  it('follow the ground along each run, with the height measured up from it', () => {
    const query = playSession([...drawFence(run), ...hill]);

    const [segment] = query.fences()[0]!.segments;
    const { rail } = segment!;
    expect(rail[0]!.at).toEqual(p(0, 40));
    expect(rail[0]!.distance).toBe(0);
    expect(rail[rail.length - 1]!.at).toEqual(p(80, 40));
    expect(rail[rail.length - 1]!.distance).toBe(80);
    for (const [i, point] of rail.entries()) {
      expect(point.base).toBe(query.groundHeight(point.at));
      expect(point.top - point.base).toBeCloseTo(4);
      if (i > 0) expect(point.distance - rail[i - 1]!.distance).toBeLessThanOrEqual(4);
    }
    expect(Math.max(...rail.map((r) => r.base))).toBeGreaterThan(1);
  });

  it('measure a stone wall from the ground too', () => {
    const query = playSession([...drawFence(run, { style: 'stone' }), ...hill]);

    const [fence] = query.fences();
    expect(fence!.segments[0]!.rail.every((r) => Math.abs(r.top - r.base - 3) < 1e-9)).toBe(true);
    expect(fence!.standingPosts.every((post) => Math.abs(post.top - post.base - 3) < 1e-9)).toBe(true);
  });

  it('follow the height the user types, still measured from the ground', () => {
    const query = playSession([
      ...drawFence(run),
      { command: { type: 'setFenceHeight', fenceId: playSession(drawFence(run)).fences()[0]!.fenceId, height: 6 } },
      ...hill,
    ]);

    const fence = query.fences()[0]!;
    expect(fence.segments[0]!.rail.every((r) => Math.abs(r.top - r.base - 6) < 1e-9)).toBe(true);
  });

  it('move with the ground the moment it is sculpted, and keep their 2D points, posts and length', () => {
    const before = playSession(drawFence(run)).fences()[0]!;
    const after = playSession([...drawFence(run), ...hill]).fences()[0]!;

    expect(after.points).toEqual(before.points);
    expect(after.posts).toEqual(before.posts);
    expect(after.length).toBe(before.length);
    expect(after.label).toBe(before.label);
    expect(after.segments.map((s) => [s.from, s.to, s.length, s.label])).toEqual(before.segments.map((s) => [s.from, s.to, s.length, s.label]));
    expect(Math.max(...after.standingPosts.map((post) => post.base))).toBeGreaterThan(0);
  });

  it('drape every run of a closed fence', () => {
    const query = playSession([...drawFence([p(20, 20), p(60, 20), p(60, 60), p(20, 60)], { end: 'close' }), ...hill]);

    const fence = query.fences()[0]!;
    expect(fence.segments).toHaveLength(4);
    for (const segment of fence.segments) {
      for (const point of segment.rail) expect(point.base).toBe(query.groundHeight(point.at));
    }
  });

  it('follow a brush stroke that is still being dragged', () => {
    const query = playSession([
      ...drawFence(run),
      { selectTool: 'terrain' },
      { brushSize: 24 },
      { tool: { type: 'pointerDown', point: p(40, 40) } },
      { tool: { type: 'pointerMove', point: p(41, 40) } },
    ]);

    const fence = query.fences()[0]!;
    expect(fence.standingPosts.every((post) => post.base === query.groundHeight(post.at))).toBe(true);
    expect(Math.max(...fence.standingPosts.map((post) => post.base))).toBeGreaterThan(0);
  });
});
