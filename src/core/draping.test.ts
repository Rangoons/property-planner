import { describe, expect, it } from 'vitest';
import { groundProfile, profileBetween } from './draping';
import { flatTerrain, terrainHeight } from './terrain';

const p = (x: number, y: number) => ({ x, y });
// One peak 3 ft high at plan (20, 20); the ground eases down to 0 four feet away on each side.
const peak = { cellSize: 4, heights: { '5,5': 3 } };

describe('the ground under a run', () => {
  it('is just its two ends on flat ground', () => {
    expect(groundProfile(flatTerrain(), p(0, 0), p(30, 0))).toEqual([
      { at: p(0, 0), distance: 0, ground: 0 },
      { at: p(30, 0), distance: 30, ground: 0 },
    ]);
  });

  it('has a sample at each end and at least every half cell between, measured along the plan', () => {
    const samples = groundProfile(peak, p(0, 20), p(40, 20));

    expect(samples[0]!.distance).toBe(0);
    expect(samples[samples.length - 1]!.distance).toBe(40);
    expect(samples.some((s) => s.ground === 3 && s.at.x === 20)).toBe(true);
    for (const [i, s] of samples.entries()) {
      expect(s.ground).toBe(terrainHeight(peak, s.at));
      if (i > 0) expect(s.distance - samples[i - 1]!.distance).toBeLessThanOrEqual(2 + 1e-9);
    }
  });

  it('follows a diagonal run too', () => {
    const samples = groundProfile(peak, p(8, 8), p(32, 32));

    expect(Math.max(...samples.map((s) => s.ground))).toBe(3);
    expect(samples[samples.length - 1]!.distance).toBeCloseTo(Math.hypot(24, 24));
  });
});

describe('the ground under part of a run, for a gate or gap', () => {
  it('starts and ends exactly at the span, with the ground between', () => {
    const samples = profileBetween(peak, p(0, 20), p(40, 20), 17, 23);

    expect(samples[0]).toEqual({ at: p(17, 20), distance: 17, ground: terrainHeight(peak, p(17, 20)) });
    expect(samples[samples.length - 1]).toEqual({ at: p(23, 20), distance: 23, ground: terrainHeight(peak, p(23, 20)) });
    expect(samples.some((s) => s.at.x === 20 && s.ground === 3)).toBe(true);
  });

  it('is empty for no span', () => {
    expect(profileBetween(peak, p(0, 0), p(10, 0), 5, 5)).toEqual([]);
  });
});
