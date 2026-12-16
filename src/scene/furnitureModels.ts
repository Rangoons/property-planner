// How each catalog item is drawn: simple shapes in one consistent style
// (SPEC.md §5). Shared by the 3D items and the catalog thumbnails.

import { catalogEntry } from '../core/catalog';

/** Which color a part takes: from one of the item's options, or a fixed one. */
export type PartMaterial = 'fabric' | 'wood' | 'color' | 'bedding' | 'metal';

/**
 * One shape, as fractions of the item's size. x runs across the width
 * (-0.5 left to 0.5 right, seen from the front), y from the front (-0.5)
 * to the back (0.5), and z from the floor (0) to the top (1).
 */
export interface Part {
  shape: 'box' | 'cylinder';
  x: [number, number];
  y: [number, number];
  z: [number, number];
  material: PartMaterial;
}

const box = (x: [number, number], y: [number, number], z: [number, number], material: PartMaterial): Part => ({
  shape: 'box',
  x,
  y,
  z,
  material,
});

/** Four square legs at the corners, `size` wide, inset by `inset`. */
function legs(size: number, top: number, material: PartMaterial = 'wood', inset = 0): Part[] {
  const lo = -0.5 + inset;
  const hi = 0.5 - inset;
  return [
    box([lo, lo + size], [lo, lo + size], [0, top], material),
    box([hi - size, hi], [lo, lo + size], [0, top], material),
    box([lo, lo + size], [hi - size, hi], [0, top], material),
    box([hi - size, hi], [hi - size, hi], [0, top], material),
  ];
}

function seat(armWidth: number): Part[] {
  return [
    box([-0.5, 0.5], [-0.5, 0.5], [0.12, 0.42], 'fabric'),
    box([-0.5 + armWidth, 0.5 - armWidth], [-0.45, 0.25], [0.42, 0.55], 'fabric'),
    box([-0.5, 0.5], [0.25, 0.5], [0.42, 1], 'fabric'),
    box([-0.5, -0.5 + armWidth], [-0.5, 0.25], [0.42, 0.75], 'fabric'),
    box([0.5 - armWidth, 0.5], [-0.5, 0.25], [0.42, 0.75], 'fabric'),
    ...legs(0.04, 0.12, 'wood', 0.03),
  ];
}

const table = (legSize: number): Part[] => [box([-0.5, 0.5], [-0.5, 0.5], [0.9, 1], 'wood'), ...legs(legSize, 0.9, 'wood', 0.03)];

const cabinet = (): Part[] => [
  box([-0.5, 0.5], [-0.5, 0.5], [0.08, 1], 'wood'),
  box([-0.46, 0.46], [-0.52, -0.5], [0.55, 0.6], 'metal'),
  ...legs(0.05, 0.08, 'wood', 0.02),
];

function bed(): Part[] {
  return [
    box([-0.5, 0.5], [-0.5, 0.5], [0, 0.22], 'wood'),
    box([-0.47, 0.47], [-0.48, 0.44], [0.22, 0.42], 'bedding'),
    box([-0.48, 0.48], [-0.49, 0.18], [0.22, 0.44], 'fabric'),
    box([-0.42, -0.04], [0.22, 0.4], [0.42, 0.5], 'bedding'),
    box([0.04, 0.42], [0.22, 0.4], [0.42, 0.5], 'bedding'),
    box([-0.5, 0.5], [0.46, 0.5], [0, 1], 'wood'),
  ];
}

/**
 * A straight stair as solid steps, climbing from the front to the back.
 * The top riser meets the floor above at the back edge, so there is one
 * tread fewer than risers.
 */
export function stairParts(risers: number): Part[] {
  const treads = Math.max(1, risers - 1);
  return Array.from({ length: treads }, (_, i) =>
    box([-0.5, 0.5], [-0.5 + i / treads, -0.5 + (i + 1) / treads], [0, (i + 1) / risers], 'wood'),
  );
}

const MODELS: Record<string, Part[]> = {
  'furniture.sofa': seat(0.08),
  'furniture.armchair': seat(0.18),
  'furniture.coffee-table': table(0.06),
  'furniture.dining-table': table(0.04),
  'furniture.dining-chair': [
    box([-0.5, 0.5], [-0.5, 0.5], [0.4, 0.48], 'wood'),
    box([-0.5, 0.5], [0.4, 0.5], [0.48, 1], 'wood'),
    ...legs(0.1, 0.4),
  ],
  'furniture.bar-stool': [
    { shape: 'cylinder', x: [-0.5, 0.5], y: [-0.5, 0.5], z: [0.9, 1], material: 'wood' },
    { shape: 'cylinder', x: [-0.07, 0.07], y: [-0.07, 0.07], z: [0.02, 0.9], material: 'metal' },
    { shape: 'cylinder', x: [-0.35, 0.35], y: [-0.35, 0.35], z: [0.35, 0.38], material: 'metal' },
    { shape: 'cylinder', x: [-0.38, 0.38], y: [-0.38, 0.38], z: [0, 0.02], material: 'metal' },
  ],
  'furniture.bed-queen': bed(),
  'furniture.bed-king': bed(),
  'furniture.nightstand': cabinet(),
  'furniture.dresser': cabinet(),
  'furniture.desk': [
    box([-0.5, 0.5], [-0.5, 0.5], [0.93, 1], 'wood'),
    box([0.15, 0.48], [-0.48, 0.48], [0.55, 0.93], 'wood'),
    ...legs(0.03, 0.93, 'wood', 0.02),
  ],
  'furniture.rug': [box([-0.5, 0.5], [-0.5, 0.5], [0, 1], 'color')],
  // For a 9' ceiling; placed stairs draw their own steps (see stairParts).
  'stairs.straight': stairParts(16),
};

/** A plain box the item's size, for anything without a model. */
const FALLBACK: Part[] = [box([-0.5, 0.5], [-0.5, 0.5], [0, 1], 'wood')];

export function modelParts(catalogId: string): Part[] {
  return MODELS[catalogId] ?? FALLBACK;
}

const FIXED_COLORS: Record<'bedding' | 'metal', string> = { bedding: '#f4f2ee', metal: '#3a3a3a' };

/** The color of a part, from the item's chosen options (or the catalog defaults). */
export function partColor(catalogId: string, options: Record<string, string>, material: PartMaterial): string {
  if (material === 'bedding' || material === 'metal') return FIXED_COLORS[material];
  const option = catalogEntry(catalogId)?.options.find((o) => o.id === material);
  const choiceId = options[material] ?? option?.default;
  return option?.choices.find((c) => c.id === choiceId)?.color ?? '#b8a48a';
}
