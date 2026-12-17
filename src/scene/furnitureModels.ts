// How each catalog item is drawn: simple shapes in one consistent style
// (SPEC.md §5). Shared by the 3D items and the catalog thumbnails.

import { DEFAULT_CABINET_LOOK, HARDWARE_FINISHES, type CabinetLook, type DoorStyle, type HardwareStyle } from '../core/cabinetLooks';
import { APPLIANCE_FINISH, catalogEntry, COUNTERTOP_THICKNESS, type ItemSize } from '../core/catalog';
import type { SinkView } from '../core/sinks';
import { swatchById } from '../core/swatches';

/** Which color a part takes: from one of the item's options, or a fixed one. */
export type PartMaterial =
  | 'fabric'
  | 'wood'
  | 'color'
  | 'bedding'
  | 'metal'
  | 'carcass'
  | 'door'
  | 'toeKick'
  | 'hardware'
  | 'glass'
  /** An appliance's stainless, black or white. */
  | 'finish'
  /** Black glass: cooktops and oven and microwave windows. */
  | 'darkGlass'
  /** Cast-iron grates and burners. */
  | 'grate'
  /** A sink's stainless basin. */
  | 'basin'
  /** Yard plants and beds, in fixed colors. */
  | 'trunk'
  | 'leaves'
  | 'pine'
  | 'blossom'
  | 'fruit'
  | 'timber'
  | 'soil';

/**
 * One shape, as fractions of the item's size. x runs across the width
 * (-0.5 left to 0.5 right, seen from the front), y from the front (-0.5)
 * to the back (0.5), and z from the floor (0) to the top (1).
 */
export interface Part {
  shape: 'box' | 'cylinder' | 'sphere' | 'cone';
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

const round = (shape: 'cylinder' | 'sphere' | 'cone', x: [number, number], y: [number, number], z: [number, number], material: PartMaterial): Part => ({
  shape,
  x,
  y,
  z,
  material,
});

/** A trunk (a hair of the canopy's width, scaled by the item's size) under a canopy. */
const trunk = (top: number): Part => round('cylinder', [-0.025, 0.025], [-0.025, 0.025], [0, top], 'trunk');

const MODELS: Record<string, Part[]> = {
  // Trees and shrubs (the yard catalog): x and y are the canopy, z the height.
  'tree.deciduous': [trunk(0.55), round('sphere', [-0.5, 0.5], [-0.5, 0.5], [0.3, 1], 'leaves')],
  'tree.evergreen': [trunk(0.2), round('cone', [-0.5, 0.5], [-0.5, 0.5], [0.12, 1], 'pine')],
  'tree.fruit': [
    trunk(0.5),
    round('sphere', [-0.5, 0.5], [-0.5, 0.5], [0.3, 1], 'leaves'),
    round('sphere', [-0.3, -0.18], [-0.3, -0.18], [0.5, 0.62], 'fruit'),
    round('sphere', [0.12, 0.24], [0.05, 0.17], [0.55, 0.67], 'fruit'),
    round('sphere', [-0.1, 0.02], [0.2, 0.32], [0.4, 0.52], 'fruit'),
  ],
  'tree.ornamental': [trunk(0.5), round('sphere', [-0.5, 0.5], [-0.5, 0.5], [0.28, 1], 'blossom')],
  'tree.shrub': [round('sphere', [-0.5, 0.5], [-0.5, 0.5], [0, 1], 'leaves')],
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
  'sink.single': sinkThumbnail(1),
  'sink.double': sinkThumbnail(2),
};

/** A plain box the item's size, for anything without a model. */
const FALLBACK: Part[] = [box([-0.5, 0.5], [-0.5, 0.5], [0, 1], 'wood')];

/**
 * The parts of an item's model. Cabinets, and appliances built into one,
 * are laid out for their size and drawn in their look; a sink base draws
 * the sink in it, with the faucet in the cabinet's hardware finish.
 */
export function modelParts(catalogId: string, size?: ItemSize, look: CabinetLook = DEFAULT_CABINET_LOOK, sink?: SinkView): Part[] {
  const kind = catalogId.startsWith('cabinet.') ? catalogId.slice('cabinet.'.length) : null;
  if (kind && size && sink) {
    const [carcass, ...rest] = cabinetParts(kind, size, look);
    return [...openTop(carcass!, size, sink), ...rest, ...sinkParts(size, sink)];
  }
  if (kind && size) return cabinetParts(kind, size, look);
  const sized = size ?? catalogEntry(catalogId)?.defaultSize;
  if (catalogId === 'bed.raised' && sized) return bedParts(sized);
  const appliance = sized && applianceParts(catalogId, sized, look);
  if (appliance) return appliance;
  return MODELS[catalogId] ?? FALLBACK;
}

/** A raised bed: a timber frame, 2" boards, around soil filled most of the way up. */
function bedParts(size: ItemSize): Part[] {
  const { box } = feetParts(size);
  const board = 2 * (1 / 12);
  const [w, d, h] = [size.width / 2, size.depth / 2, size.height];
  return [
    box([-w + board, w - board], [-d + board, d - board], [0, h * 0.85], 'soil'),
    box([-w, w], [-d, -d + board], [0, h], 'timber'),
    box([-w, w], [d - board, d], [0, h], 'timber'),
    box([-w, -w + board], [-d + board, d - board], [0, h], 'timber'),
    box([w - board, w], [-d + board, d - board], [0, h], 'timber'),
  ];
}

// Cabinets (SPEC.md §4.6): generated for any size, door style and hardware.

const INCH = 1 / 12;
const TOE_KICK_HEIGHT = 4 * INCH;
const TOE_KICK_DEPTH = 3 * INCH;
const DOOR_THICKNESS = 0.75 * INCH;
/** The reveal between doors and drawer fronts, where the cabinet box shows. */
const REVEAL = 0.125 * INCH;
/** Widest a single door gets before the opening takes a pair. */
const MAX_SINGLE_DOOR = 24 * INCH;
const DRAWER_HEIGHT = 6 * INCH;
/** The width of a shaker or raised-panel frame's stiles and rails. */
const FRAME = 2.25 * INCH;
/** How far a framed door's panel sits back from its face. */
const PANEL_RECESS = 0.375 * INCH;

/** One door or drawer front, in feet from the cabinet's left end and from its bottom. */
interface Front {
  x: [number, number];
  z: [number, number];
  /** Where the pull goes. */
  pull: 'drawer' | 'left' | 'right' | 'none';
}

/** Doors filling an opening: one, or a pair when it is wide. Hinged on the outside, pulls toward the middle. */
function doors(x0: number, x1: number, z: [number, number]): Front[] {
  if (x1 - x0 <= MAX_SINGLE_DOOR) return [{ x: [x0, x1], z, pull: 'right' }];
  const mid = (x0 + x1) / 2;
  return [
    { x: [x0, mid], z, pull: 'right' },
    { x: [mid, x1], z, pull: 'left' },
  ];
}

function cabinetFronts(kind: string, size: ItemSize): { fronts: Front[]; toeKick: boolean; pullHigh: boolean } {
  const { width, height } = size;
  const floor = kind !== 'upper';
  const bottom = floor ? TOE_KICK_HEIGHT : 0;
  const drawer: [number, number] = [height - DRAWER_HEIGHT, height];
  switch (kind) {
    case 'drawer-base': {
      // A shallow top drawer over two deep ones.
      const lower = (height - DRAWER_HEIGHT - bottom) / 2;
      return {
        fronts: [
          { x: [0, width], z: drawer, pull: 'drawer' },
          { x: [0, width], z: [bottom + lower, bottom + 2 * lower], pull: 'drawer' },
          { x: [0, width], z: [bottom, bottom + lower], pull: 'drawer' },
        ],
        toeKick: true,
        pullHigh: false,
      };
    }
    case 'sink-base':
      // A false drawer front over the doors: nothing behind it but the sink.
      return {
        fronts: [{ x: [0, width], z: drawer, pull: 'none' }, ...doors(0, width, [bottom, height - DRAWER_HEIGHT])],
        toeKick: true,
        pullHigh: true,
      };
    case 'tall': {
      const split = bottom + (height - bottom) * 0.6;
      return {
        fronts: [...doors(0, width, [split, height]), ...doors(0, width, [bottom, split])],
        toeKick: true,
        pullHigh: false,
      };
    }
    case 'upper':
      return { fronts: doors(0, width, [0, height]), toeKick: false, pullHigh: false };
    case 'wall-oven': {
      // Doors above and below the oven (see applianceParts).
      const [ovenBottom, ovenTop] = wallOvenSpan(size);
      return {
        fronts: [...doors(0, width, [ovenTop, height]), ...doors(0, width, [bottom, ovenBottom])],
        toeKick: true,
        pullHigh: true,
      };
    }
    default:
      // Base and corner base: a drawer over doors.
      return {
        fronts: [{ x: [0, width], z: drawer, pull: 'drawer' }, ...doors(0, width, [bottom, height - DRAWER_HEIGHT])],
        toeKick: true,
        pullHigh: true,
      };
  }
}

/** A box given in feet: x from the cabinet's left end, y from its front (negative is in front of it), z from its bottom. */
type FeetBox = (x: [number, number], y: [number, number], z: [number, number], material: PartMaterial) => Part;

/**
 * One door or drawer front in a door style, its face at y = 0. Shaker and
 * raised-panel fronts are a frame round a recessed panel (raised in the
 * middle for raised panel); glass fronts put glass in the frame; slab
 * fronts are flat. Drawer fronts get a narrower frame.
 */
function frontParts(at: FeetBox, style: DoorStyle, [x0, x1]: [number, number], [z0, z1]: [number, number]): Part[] {
  if (style === 'slab') return [at([x0, x1], [0, DOOR_THICKNESS], [z0, z1], 'door')];
  const frame = Math.min(FRAME, (x1 - x0) / 4, (z1 - z0) / 4);
  const [ix0, ix1, iz0, iz1] = [x0 + frame, x1 - frame, z0 + frame, z1 - frame];
  const parts = [
    at([x0, ix0], [0, DOOR_THICKNESS], [z0, z1], 'door'),
    at([ix1, x1], [0, DOOR_THICKNESS], [z0, z1], 'door'),
    at([ix0, ix1], [0, DOOR_THICKNESS], [z0, iz0], 'door'),
    at([ix0, ix1], [0, DOOR_THICKNESS], [iz1, z1], 'door'),
  ];
  if (style === 'glass') return [...parts, at([ix0, ix1], [PANEL_RECESS, PANEL_RECESS + 0.125 * INCH], [iz0, iz1], 'glass')];
  parts.push(at([ix0, ix1], [PANEL_RECESS, DOOR_THICKNESS], [iz0, iz1], 'door'));
  if (style === 'raised-panel') {
    // The raised middle of the panel, a bevel's width in from the frame.
    const bevel = Math.min(1.25 * INCH, (ix1 - ix0) / 4, (iz1 - iz0) / 4);
    parts.push(at([ix0 + bevel, ix1 - bevel], [0.125 * INCH, PANEL_RECESS], [iz0 + bevel, iz1 - bevel], 'door'));
  }
  return parts;
}

/** A pull, knob or cup pull centered at (x, z) on a front. A cup pull is for drawers; doors take a knob with it. */
function hardwareParts(at: FeetBox, style: HardwareStyle, drawer: boolean, x: number, z: number, upright: boolean): Part[] {
  const kind = style === 'cup-pull' && !drawer ? 'knob' : style;
  const sized = (across: number, up: number, out: number) =>
    at([x - across / 2, x + across / 2], [-out, 0], [z - up / 2, z + up / 2], 'hardware');
  if (kind === 'knob') return [sized(1.25 * INCH, 1.25 * INCH, 1 * INCH)];
  if (kind === 'cup-pull') return [sized(3.5 * INCH, 1.25 * INCH, 0.75 * INCH)];
  const [length, thickness] = [4 * INCH, 0.5 * INCH];
  return [upright ? sized(thickness, length, thickness) : sized(length, thickness, thickness)];
}

function cabinetParts(kind: string, size: ItemSize, look: CabinetLook): Part[] {
  const { width, depth, height } = size;
  const { fronts, toeKick, pullHigh } = cabinetFronts(kind, size);
  // Feet to fractions of the item's size, with x from the left end and y from the front.
  const fx = (feet: number) => feet / width - 0.5;
  const fy = (feet: number) => feet / depth - 0.5;
  const fz = (feet: number) => feet / height;
  // Fronts' faces are at the item's front (y = 0); the box starts DOOR_THICKNESS behind them.
  const at: FeetBox = (x, y, z, material) => box([fx(x[0]), fx(x[1])], [fy(y[0]), fy(y[1])], [fz(z[0]), fz(z[1])], material);
  const bottom = toeKick ? TOE_KICK_HEIGHT : 0;
  const parts: Part[] = [box([-0.5, 0.5], [fy(DOOR_THICKNESS), 0.5], [fz(bottom), 1], 'carcass')];
  if (toeKick) parts.push(box([-0.5, 0.5], [fy(DOOR_THICKNESS + TOE_KICK_DEPTH), 0.5], [0, fz(bottom)], 'toeKick'));
  // Glass fronts are for uppers; anything else that somehow has them shows shaker.
  const style = look.doorStyle === 'glass' && kind !== 'upper' ? 'shaker' : look.doorStyle;
  const pullLength = 4 * INCH;
  for (const front of fronts) {
    const [x0, x1] = [front.x[0] + REVEAL, front.x[1] - REVEAL];
    const [z0, z1] = [Math.max(front.z[0], bottom) + REVEAL, front.z[1] - REVEAL];
    parts.push(...frontParts(at, style, [x0, x1], [z0, z1]));
    if (front.pull === 'none') continue;
    if (front.pull === 'drawer') {
      parts.push(...hardwareParts(at, look.hardware, true, (x0 + x1) / 2, (z0 + z1) / 2, false));
    } else {
      // Near the opening edge, on the frame: low on uppers, high on base doors.
      const x = front.pull === 'right' ? x1 - 1.125 * INCH : x0 + 1.125 * INCH;
      const z = kind === 'upper' ? z0 + 2 * INCH + pullLength / 2 : pullHigh ? z1 - 2 * INCH - pullLength / 2 : (z0 + z1) / 2;
      parts.push(...hardwareParts(at, look.hardware, false, x, z, true));
    }
  }
  return parts;
}

const FIXED_COLORS: Record<
  'bedding' | 'metal' | 'toeKick' | 'glass' | 'darkGlass' | 'grate' | 'basin' | 'trunk' | 'leaves' | 'pine' | 'blossom' | 'fruit' | 'timber' | 'soil',
  string
> = {
  bedding: '#f4f2ee',
  metal: '#3a3a3a',
  toeKick: '#4a4642',
  glass: '#c9d8dc',
  darkGlass: '#17191b',
  grate: '#2b2b2b',
  basin: '#b8bbbd',
  trunk: '#6b5238',
  leaves: '#6a9a4f',
  pine: '#2f6b4a',
  blossom: '#e3a0b5',
  fruit: '#c8402f',
  timber: '#9c7b55',
  soil: '#4e3b2a',
};

/** Mixes an sRGB hex color toward black by `amount` (0 to 1). */
function darken(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const channel = (shift: number) => Math.round(((n >> shift) & 255) * (1 - amount));
  return `#${((channel(16) << 16) | (channel(8) << 8) | channel(0)).toString(16).padStart(6, '0')}`;
}

/** The color of a part, from the item's chosen options (or the catalog defaults), and a cabinet's look. */
export function partColor(
  catalogId: string,
  options: Record<string, string>,
  material: PartMaterial,
  look: CabinetLook = DEFAULT_CABINET_LOOK,
): string {
  if (material in FIXED_COLORS) return FIXED_COLORS[material as keyof typeof FIXED_COLORS];
  const cabinetColor = () => swatchById(look.color)?.color ?? '#f2efe8';
  // The box a touch darker than the doors, so reveals show.
  if (material === 'door') return cabinetColor();
  if (material === 'carcass') return darken(cabinetColor(), 0.1);
  if (material === 'hardware') return hardwareFinish(look).color;
  const option = catalogEntry(catalogId)?.options.find((o) => o.id === material);
  const choiceId = options[material] ?? option?.default;
  return option?.choices.find((c) => c.id === choiceId)?.color ?? '#b8a48a';
}

const hardwareFinish = (look: CabinetLook) => HARDWARE_FINISHES.find((f) => f.id === look.hardwareFinish) ?? HARDWARE_FINISHES[0]!;

/** How a part's surface reflects light, beyond its color. */
export interface PartSurface {
  roughness: number;
  metalness: number;
  /** Below 1 for see-through parts such as glass. */
  opacity: number;
}

/** How each appliance finish reflects light. */
const FINISH_SURFACES: Record<string, { roughness: number; metalness: number }> = {
  'finish.stainless': { roughness: 0.35, metalness: 0.85 },
  'finish.black': { roughness: 0.3, metalness: 0.3 },
  'finish.white': { roughness: 0.25, metalness: 0 },
};

export function partSurface(
  material: PartMaterial,
  look: CabinetLook = DEFAULT_CABINET_LOOK,
  options: Record<string, string> = {},
): PartSurface {
  if (material === 'finish') {
    return { ...(FINISH_SURFACES[options[APPLIANCE_FINISH] ?? 'finish.stainless'] ?? FINISH_SURFACES['finish.stainless']!), opacity: 1 };
  }
  if (material === 'basin') return { roughness: 0.3, metalness: 0.85, opacity: 1 };
  if (material === 'darkGlass') return { roughness: 0.08, metalness: 0.1, opacity: 1 };
  if (material === 'hardware') {
    const finish = hardwareFinish(look);
    return { roughness: finish.roughness, metalness: finish.metalness, opacity: 1 };
  }
  if (material === 'glass') return { roughness: 0.05, metalness: 0, opacity: 0.35 };
  if (material === 'door' || material === 'carcass') {
    return { roughness: swatchById(look.color)?.roughness ?? 0.5, metalness: 0, opacity: 1 };
  }
  return { roughness: 0.8, metalness: 0, opacity: 1 };
}

/** Boxes and cylinders given in feet: x from the item's center, y from its center (front negative), z up from its bottom. */
function feetParts(size: ItemSize) {
  const fx = (x: number) => x / size.width;
  const fy = (y: number) => y / size.depth;
  const fz = (z: number) => z / size.height;
  const part =
    (shape: Part['shape']) =>
    ([x0, x1]: [number, number], [y0, y1]: [number, number], [z0, z1]: [number, number], material: PartMaterial): Part => ({
      shape,
      x: [fx(x0), fx(x1)],
      y: [fy(y0), fy(y1)],
      z: [fz(z0), fz(z1)],
      material,
    });
  return { box: part('box'), cylinder: part('cylinder') };
}

// Sinks (SPEC.md §4.6): undermount basins under the countertop's cutout, and a faucet behind them.

const BASIN_WALL = 0.5 * INCH;

/** A sink base's box, open at the top where the basins go down into it. */
function openTop(carcass: Part, size: ItemSize, sink: SinkView): Part[] {
  const top = size.height + COUNTERTOP_THICKNESS;
  const below = (top - sink.basinDepth - BASIN_WALL) / size.height;
  const [hx, hy] = [sink.width / 2 / size.width + BASIN_WALL / size.width, sink.depth / 2 / size.depth + BASIN_WALL / size.depth];
  const [x0, x1] = carcass.x;
  const [y0, y1] = carcass.y;
  const z: [number, number] = [below, carcass.z[1]];
  return [
    { ...carcass, z: [carcass.z[0], below] },
    { ...carcass, x: [x0, -hx], z },
    { ...carcass, x: [hx, x1], z },
    { ...carcass, x: [-hx, hx], y: [y0, -hy], z },
    { ...carcass, x: [-hx, hx], y: [hy, y1], z },
  ];
}

function sinkParts(size: ItemSize, sink: SinkView): Part[] {
  const { box, cylinder } = feetParts(size);
  const top = size.height + COUNTERTOP_THICKNESS;
  const floor = top - sink.basinDepth;
  const [hw, hd] = [sink.width / 2, sink.depth / 2];
  const parts: Part[] = [];
  // Each basin: a floor and four walls, open at the top.
  const basinWidth = (sink.width - (sink.basins - 1) * BASIN_WALL) / sink.basins;
  for (let i = 0; i < sink.basins; i++) {
    const x0 = -hw + i * (basinWidth + BASIN_WALL);
    const x1 = x0 + basinWidth;
    parts.push(
      box([x0, x1], [-hd, hd], [floor - BASIN_WALL, floor], 'basin'),
      box([x0 - BASIN_WALL, x0], [-hd, hd], [floor - BASIN_WALL, top - 0.01], 'basin'),
      box([x1, x1 + BASIN_WALL], [-hd, hd], [floor - BASIN_WALL, top - 0.01], 'basin'),
      box([x0, x1], [-hd - BASIN_WALL, -hd], [floor - BASIN_WALL, top - 0.01], 'basin'),
      box([x0, x1], [hd, hd + BASIN_WALL], [floor - BASIN_WALL, top - 0.01], 'basin'),
    );
  }
  // A gooseneck faucet behind the middle of the sink.
  const y = hd + 2 * INCH;
  const stem = 1.25 * INCH;
  const reach = 8 * INCH;
  parts.push(
    cylinder([-1.25 * INCH, 1.25 * INCH], [y - 1.25 * INCH, y + 1.25 * INCH], [top, top + 1 * INCH], 'hardware'),
    cylinder([-stem / 2, stem / 2], [y - stem / 2, y + stem / 2], [top, top + 14 * INCH], 'hardware'),
    box([-stem / 2, stem / 2], [y - reach, y + stem / 2], [top + 13 * INCH, top + 14 * INCH], 'hardware'),
    box([-stem / 2, stem / 2], [y - reach, y - reach + stem], [top + 10 * INCH, top + 14 * INCH], 'hardware'),
    box([1.75 * INCH, 2.25 * INCH], [y - 0.5 * INCH, y + 3 * INCH], [top + 6 * INCH, top + 6.5 * INCH], 'hardware'),
  );
  return parts;
}

/** A sink on its own, for the catalog: its cutout seen from above, with the basins in it. */
function sinkThumbnail(basins: number): Part[] {
  const gap = 0.04;
  const width = (0.84 - (basins - 1) * gap) / basins;
  return [
    box([-0.5, 0.5], [-0.5, 0.5], [0, 0.5], 'basin'),
    ...Array.from({ length: basins }, (_, i): Part => {
      const x0 = -0.42 + i * (width + gap);
      return box([x0, x0 + width], [-0.4, 0.4], [0.5, 1], 'grate');
    }),
  ];
}

// Appliances (SPEC.md §4.6): simple shapes in their finish.

function applianceParts(catalogId: string, size: ItemSize, look: CabinetLook): Part[] | null {
  const { box, cylinder } = feetParts(size);
  const [hw, hd, h] = [size.width / 2, size.depth / 2, size.height];
  const front = -hd;
  /** A bar handle standing off a front at `y`, `length` long, across or upright. */
  const handle = (x: number, z: number, length: number, upright: boolean, y = front): Part =>
    upright
      ? box([x - 0.375 * INCH, x + 0.375 * INCH], [y - 1.5 * INCH, y - 0.75 * INCH], [z - length / 2, z + length / 2], 'finish')
      : box([x - length / 2, x + length / 2], [y - 1.5 * INCH, y - 0.75 * INCH], [z - 0.375 * INCH, z + 0.375 * INCH], 'finish');
  const gap = 0.25 * INCH;
  switch (catalogId) {
    case 'appliance.refrigerator': {
      // French doors over a freezer drawer.
      const drawerTop = h * 0.32;
      return [
        box([-hw, hw], [front + 1 * INCH, hd], [TOE_KICK_HEIGHT, h], 'finish'),
        box([-hw, hw], [front + 3 * INCH, hd], [0, TOE_KICK_HEIGHT], 'toeKick'),
        box([-hw, hw], [front, front + 1 * INCH], [TOE_KICK_HEIGHT, drawerTop - gap], 'finish'),
        box([-hw, -gap], [front, front + 1 * INCH], [drawerTop, h], 'finish'),
        box([gap, hw], [front, front + 1 * INCH], [drawerTop, h], 'finish'),
        handle(-2 * INCH, drawerTop + (h - drawerTop) / 2, 24 * INCH, true),
        handle(2 * INCH, drawerTop + (h - drawerTop) / 2, 24 * INCH, true),
        handle(0, drawerTop - 3 * INCH, 20 * INCH, false),
      ];
    }
    case 'appliance.range': {
      // An oven under a cooktop with four grates, and a backguard with the knobs.
      const top = h;
      const ovenTop = h - 6 * INCH;
      const parts = [
        box([-hw, hw], [front + 1 * INCH, hd], [TOE_KICK_HEIGHT, top - 1 * INCH], 'finish'),
        box([-hw, hw], [front + 3 * INCH, hd], [0, TOE_KICK_HEIGHT], 'toeKick'),
        box([-hw + 1 * INCH, hw - 1 * INCH], [front, front + 1 * INCH], [10 * INCH, ovenTop], 'finish'),
        box([-hw + 4 * INCH, hw - 4 * INCH], [front - 0.1 * INCH, front], [14 * INCH, ovenTop - 6 * INCH], 'darkGlass'),
        handle(0, ovenTop - 2 * INCH, size.width - 6 * INCH, false),
        box([-hw + 1 * INCH, hw - 1 * INCH], [front, front + 1 * INCH], [TOE_KICK_HEIGHT, 9.5 * INCH], 'finish'),
        box([-hw, hw], [front, hd - 2 * INCH], [top - 1 * INCH, top], 'darkGlass'),
        box([-hw, hw], [hd - 2 * INCH, hd], [top - 1 * INCH, top + 3 * INCH], 'finish'),
      ];
      for (const x of [-hw / 2, hw / 2]) {
        for (const y of [front + (hd * 2 - 2 * INCH) * 0.28, front + (hd * 2 - 2 * INCH) * 0.72]) {
          parts.push(cylinder([x - 3 * INCH, x + 3 * INCH], [y - 3 * INCH, y + 3 * INCH], [top, top + 0.75 * INCH], 'grate'));
        }
      }
      for (let i = 0; i < 4; i++) {
        const x = -hw + (size.width * (i + 0.5)) / 4;
        parts.push(cylinder([x - 0.75 * INCH, x + 0.75 * INCH], [front + 1 * INCH - 1.5 * INCH, front + 1 * INCH], [ovenTop + 1.5 * INCH, ovenTop + 3 * INCH], 'grate'));
      }
      return parts;
    }
    case 'appliance.cooktop': {
      // A base cabinet with a glass cooktop set on the countertop over it.
      const top = h + COUNTERTOP_THICKNESS;
      const parts = cabinetParts('base', size, look);
      parts.push(box([-hw + 1 * INCH, hw - 1 * INCH], [front + 2 * INCH, hd - 3 * INCH], [top, top + 0.25 * INCH], 'darkGlass'));
      for (const x of [-hw / 2, hw / 2]) {
        for (const y of [front + hd * 0.6, hd * 0.4]) {
          parts.push(cylinder([x - 3.5 * INCH, x + 3.5 * INCH], [y - 3.5 * INCH, y + 3.5 * INCH], [top + 0.25 * INCH, top + 0.3 * INCH], 'grate'));
        }
      }
      return parts;
    }
    case 'appliance.wall-oven': {
      // A tall cabinet with an oven set into it, its doors above and below.
      const parts = cabinetParts('wall-oven', size, look);
      const [ovenBottom, ovenTop] = wallOvenSpan(size);
      parts.push(
        box([-hw + 1 * INCH, hw - 1 * INCH], [front - 0.25 * INCH, front + DOOR_THICKNESS], [ovenBottom, ovenTop], 'finish'),
        box([-hw + 4 * INCH, hw - 4 * INCH], [front - 0.35 * INCH, front - 0.25 * INCH], [ovenBottom + 4 * INCH, ovenTop - 9 * INCH], 'darkGlass'),
        box([-hw + 4 * INCH, hw - 4 * INCH], [front - 0.35 * INCH, front - 0.25 * INCH], [ovenTop - 4 * INCH, ovenTop - 1.5 * INCH], 'darkGlass'),
        handle(0, ovenTop - 6.5 * INCH, size.width - 8 * INCH, false, front - 0.25 * INCH),
      );
      return parts;
    }
    case 'appliance.dishwasher':
      return [
        box([-hw, hw], [front + 1 * INCH, hd], [TOE_KICK_HEIGHT, h], 'carcass'),
        box([-hw, hw], [front + 3 * INCH, hd], [0, TOE_KICK_HEIGHT], 'toeKick'),
        box([-hw + gap, hw - gap], [front, front + 1 * INCH], [TOE_KICK_HEIGHT, h - gap], 'finish'),
        handle(0, h - 3 * INCH, size.width - 4 * INCH, false),
      ];
    case 'appliance.microwave':
      return [
        box([-hw, hw], [front, hd], [0, h], 'finish'),
        box([-hw + 1.5 * INCH, hw - 8 * INCH], [front - 0.1 * INCH, front], [2 * INCH, h - 2 * INCH], 'darkGlass'),
        box([hw - 7 * INCH, hw - 1.5 * INCH], [front - 0.1 * INCH, front], [2 * INCH, h - 2 * INCH], 'darkGlass'),
        handle(hw - 8.75 * INCH, h / 2, h - 5 * INCH, true),
      ];
    case 'appliance.range-hood': {
      // A canopy with a chimney up from it, against the wall.
      const canopy = 6 * INCH;
      return [
        box([-hw, hw], [front, hd], [0, canopy * 0.5], 'finish'),
        box([-hw + 2 * INCH, hw - 2 * INCH], [front + 3 * INCH, hd], [canopy * 0.5, canopy], 'finish'),
        box([-5 * INCH, 5 * INCH], [hd - 10 * INCH, hd], [canopy, h], 'finish'),
      ];
    }
    default:
      return null;
  }
}

/** Where a wall oven sits in its cabinet, in feet from the bottom: 30" tall, its top at about eye level. */
function wallOvenSpan(size: ItemSize): [number, number] {
  const top = Math.min(size.height - 12 * INCH, 60 * INCH);
  return [top - 30 * INCH, top];
}
