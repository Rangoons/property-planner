import { describe, expect, it } from 'vitest';
import { drawRoom, playSession } from './testing/session';
import { formatArea, formatLength, parseLength } from './units';

describe('reading typed sizes', () => {
  it.each([
    ['12', 12, `12'`],
    ['12.5', 12.5, `12' 6"`],
    [`12'6"`, 12.5, `12' 6"`],
    [`12' 6"`, 12.5, `12' 6"`],
    ['150"', 12.5, `12' 6"`],
    ['12 ft', 12, `12'`],
    ['  10 feet ', 10, `10'`],
    [`12'`, 12, `12'`],
    ['6"', 0.5, `6"`],
    ['6 in', 0.5, `6"`],
    ['12 ft 6 in', 12.5, `12' 6"`],
    [`12' 6.5"`, 12 + 6.5 / 12, `12' 7"`],
    ['.5', 0.5, `6"`],
    [`12'6`, 12.5, `12' 6"`],
  ])('reads %s as %d ft and shows it as %s', (text, feet, shown) => {
    expect(parseLength(text)).toBeCloseTo(feet, 9);
    expect(formatLength(parseLength(text)!)).toBe(shown);
  });

  it.each(['', 'abc', '12 cows', '-4', '0', `0' 0"`, '1.2.3', `6" 12'`, `12' 13"`])(
    'rejects %j',
    (text) => {
      expect(parseLength(text)).toBeNull();
    },
  );
});

describe('formatting lengths in feet and inches', () => {
  it.each([
    [12.5, `12' 6"`],
    [12, `12'`],
    [0.5, `6"`],
    [10.25, `10' 3"`],
    [3.99, `4'`],
    [7 + 11.6 / 12, `8'`],
    [0, `0"`],
  ])('shows %d ft as %s', (feet, text) => {
    expect(formatLength(feet)).toBe(text);
  });

  it('shows sizes in the Room tool preview as the drag grows', () => {
    const query = playSession([
      { selectTool: 'room' },
      { tool: { type: 'pointerDown', point: { x: 0, y: 0 } } },
      { tool: { type: 'pointerMove', point: { x: 4, y: 3 } } },
    ]);
    expect(query.roomToolPreview()?.label).toBe(`3' 6" × 2' 6"`);
  });

  it('snaps the preview to the grid', () => {
    const query = playSession([
      { selectTool: 'room' },
      { tool: { type: 'pointerDown', point: { x: 0.1, y: 0.2 } } },
      { tool: { type: 'pointerMove', point: { x: 8.7, y: 6.3 } } },
    ]);
    expect(query.roomToolPreview()?.from).toEqual({ x: 0, y: 0 });
    expect(query.roomToolPreview()?.to).toEqual({ x: 8.5, y: 6.5 });
  });

  it('labels room areas in whole square feet', () => {
    // Inside: 11' 6" × 9' 6" = 109.25 sq ft.
    expect(playSession(drawRoom({ x: 0, y: 0 }, { x: 12, y: 10 })).roomLabels()[0]?.text).toBe('Room 1\n109 sq ft');
  });
});

describe('formatting an area', () => {
  it('rounds to a whole number and groups thousands', () => {
    expect(formatArea(120.4)).toBe('120 sq ft');
    expect(formatArea(1200)).toBe('1,200 sq ft');
    expect(formatArea(12345.6)).toBe('12,346 sq ft');
  });
});
