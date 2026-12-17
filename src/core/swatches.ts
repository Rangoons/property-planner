// Swatch sets (SPEC.md §4.5): the named colors and materials the pickers
// offer. Static catalog data, not user data: the project stores only swatch
// ids. Paint, floors, siding, countertops, cabinet colors and backsplash.

import type { SwatchId } from './model';

/** A tileable image bundled with the app, in `public/textures/`. See its CREDITS.md. */
export interface SwatchTexture {
  /** File name without the `.jpg`. */
  file: string;
  /** How many feet one copy of the image covers, along each side. */
  sizeFeet: number;
}

export interface Swatch {
  id: SwatchId;
  /** Shown under the swatch, e.g. "Warm white". */
  name: string;
  /**
   * sRGB hex. A plain swatch's color; for a textured one, a tint the
   * texture is multiplied by (white leaves it as photographed).
   */
  color: string;
  texture?: SwatchTexture;
  /** 0 is mirror-smooth, 1 fully matte. */
  roughness: number;
}

export interface SwatchGroup {
  /** e.g. "Whites", "Dark wood". */
  name: string;
  swatches: readonly Swatch[];
}

export interface SwatchSet {
  /** Also the prefix of every swatch id in the set, e.g. `paint` for `paint.sage`. */
  id: string;
  /** The catalog category, e.g. "Paint". */
  name: string;
  groups: readonly SwatchGroup[];
}

const WHITE = '#ffffff';
/** Eggshell wall paint. */
const PAINT_ROUGHNESS = 0.85;

const paint = (slug: string, name: string, color: string): Swatch => ({
  id: `paint.${slug}`,
  name,
  color,
  roughness: PAINT_ROUGHNESS,
});

const floor = (
  slug: string,
  name: string,
  file: string,
  sizeFeet: number,
  roughness: number,
  tint = WHITE,
): Swatch => ({ id: `floor.${slug}`, name, color: tint, texture: { file, sizeFeet }, roughness });

export const PAINT: SwatchSet = {
  id: 'paint',
  name: 'Paint',
  groups: [
    {
      name: 'Whites',
      swatches: [
        paint('bright-white', 'Bright white', '#f4f4f0'),
        paint('warm-white', 'Warm white', '#f2ede1'),
        paint('cool-white', 'Cool white', '#eceff0'),
        paint('alabaster', 'Alabaster', '#ede8dc'),
        paint('soft-cream', 'Soft cream', '#efe5cf'),
        paint('linen', 'Linen', '#e8dfcf'),
        paint('chalk', 'Chalk', '#e6e3dc'),
      ],
    },
    {
      name: 'Greiges',
      swatches: [
        paint('pale-greige', 'Pale greige', '#ddd6ca'),
        paint('agreeable-greige', 'Agreeable greige', '#d0c9bd'),
        paint('fog', 'Fog', '#cdcec8'),
        paint('soft-gray', 'Soft gray', '#bcb9b1'),
        paint('mushroom', 'Mushroom', '#bdb4a6'),
        paint('stone', 'Stone', '#aea595'),
        paint('warm-taupe', 'Warm taupe', '#9d9182'),
      ],
    },
    {
      name: 'Blues',
      swatches: [
        paint('sky-haze', 'Sky haze', '#cfdadf'),
        paint('powder-blue', 'Powder blue', '#b8cad5'),
        paint('blue-gray', 'Blue gray', '#9aa7ad'),
        paint('slate-blue', 'Slate blue', '#7a8e9b'),
        paint('denim', 'Denim', '#557088'),
        paint('navy', 'Navy', '#2e3b4b'),
      ],
    },
    {
      name: 'Greens',
      swatches: [
        paint('mint-whisper', 'Mint whisper', '#d8e0d3'),
        paint('celadon', 'Celadon', '#c2ccb7'),
        paint('sage', 'Sage', '#afb8a0'),
        paint('eucalyptus', 'Eucalyptus', '#949f8c'),
        paint('olive', 'Olive', '#7a7c5c'),
        paint('forest', 'Forest', '#3e5043'),
      ],
    },
    {
      name: 'Darks',
      swatches: [
        paint('charcoal', 'Charcoal', '#3e4042'),
        paint('iron', 'Iron', '#474744'),
        paint('soft-black', 'Soft black', '#2b2b2a'),
        paint('chocolate', 'Chocolate', '#4a3a31'),
        paint('oxblood', 'Oxblood', '#5a2c2b'),
      ],
    },
  ],
};

export const FLOORS: SwatchSet = {
  id: 'floor',
  name: 'Floors',
  groups: [
    {
      name: 'Light wood',
      swatches: [
        floor('oak-light', 'Light oak', 'laminate-floor-02', 5.6, 0.6),
        floor('honey-pine', 'Honey pine', 'laminate-floor-03', 6.8, 0.6),
      ],
    },
    {
      name: 'Medium wood',
      swatches: [
        floor('oak-natural', 'Natural oak', 'oak-wood-planks', 3.9, 0.6),
        floor('hickory', 'Hickory', 'wood-floor', 5.6, 0.6),
      ],
    },
    {
      name: 'Dark wood',
      swatches: [
        floor('walnut', 'Dark walnut', 'dark-wooden-planks', 6.6, 0.6),
        floor('espresso', 'Espresso', 'plank-flooring-04', 6.6, 0.55),
      ],
    },
    {
      name: 'Luxury vinyl plank',
      swatches: [
        floor('lvp-weathered-gray', 'Weathered gray', 'laminate-floor-02', 5.6, 0.5, '#c4c1bb'),
        floor('lvp-coastal-oak', 'Coastal oak', 'oak-wood-planks', 3.9, 0.5, '#e4ddd2'),
      ],
    },
    {
      name: 'Tile',
      swatches: [
        floor('tile-white', 'White stacked tile', 'long-white-tiles', 4.2, 0.3),
        floor('tile-gray-stone', 'Gray stone', 'large-grey-tiles', 9.8, 0.5),
        floor('tile-terracotta', 'Terracotta', 'terracotta-floor-tiles', 6.8, 0.6),
      ],
    },
    {
      name: 'Carpet',
      swatches: [
        floor('carpet-dove-gray', 'Dove gray', 'poly-wool-herringbone', 0.9, 1),
        floor('carpet-oatmeal', 'Oatmeal', 'poly-wool-herringbone', 0.9, 1, '#f3e6cf'),
        floor('carpet-sisal', 'Natural sisal', 'hessian-230', 0.9, 1),
      ],
    },
    {
      name: 'Concrete',
      swatches: [
        floor('concrete-polished', 'Polished concrete', 'concrete-floor-worn-001', 9.8, 0.4),
        floor('concrete-charcoal', 'Charcoal concrete', 'hangar-concrete-floor', 6.6, 0.5),
      ],
    },
  ],
};

/** Exterior siding: painted and semi-transparent stains, so a little gloss. */
const SIDING_ROUGHNESS = 0.8;

const siding = (slug: string, name: string, file: string, sizeFeet: number, tint = WHITE, roughness = SIDING_ROUGHNESS): Swatch => ({
  id: `siding.${slug}`,
  name,
  color: tint,
  texture: { file, sizeFeet },
  roughness,
});

// Board and batten: 1 ft boards with battens over the joints, running up the
// wall. The texture is near white, so each swatch's tint is its color.
const boardAndBatten = (slug: string, name: string, tint: string) =>
  siding(`board-batten-${slug}`, name, 'siding-board-and-batten', 4, tint);

export const SIDING: SwatchSet = {
  id: 'siding',
  name: 'Siding',
  groups: [
    {
      name: 'Board and batten, painted',
      swatches: [
        boardAndBatten('white', 'White', '#f1efe9'),
        boardAndBatten('cream', 'Cream', '#ece2cb'),
        boardAndBatten('greige', 'Greige', '#cbc3b5'),
        boardAndBatten('sage', 'Sage', '#a9b39b'),
        boardAndBatten('slate-blue', 'Slate blue', '#7d8f9b'),
        boardAndBatten('charcoal', 'Charcoal', '#4a4c4e'),
        boardAndBatten('black', 'Black', '#2d2d2c'),
        boardAndBatten('barn-red', 'Barn red', '#7b3229'),
      ],
    },
    {
      name: 'Board and batten, stained',
      swatches: [
        boardAndBatten('cedar', 'Natural cedar', '#c48a5c'),
        boardAndBatten('honey', 'Honey', '#d2a468'),
        boardAndBatten('driftwood', 'Driftwood gray', '#a39c90'),
        boardAndBatten('walnut', 'Walnut', '#6e4a33'),
        boardAndBatten('ebony', 'Ebony', '#3b2c24'),
      ],
    },
    {
      name: 'Horizontal lap',
      swatches: [
        siding('lap-white', 'White lap', 'siding-lap', 6.4, '#f1efe9'),
        siding('lap-gray', 'Gray lap', 'siding-lap', 6.4, '#b9b8b2'),
        siding('lap-blue', 'Blue lap', 'siding-lap', 6.4, '#8b9ead'),
        siding('lap-sage', 'Sage lap', 'siding-lap', 6.4, '#a9b39b'),
      ],
    },
    {
      name: 'Brick',
      swatches: [
        siding('brick-red', 'Red brick', 'red-brick', 4.6, WHITE, 0.9),
        siding('brick-brown', 'Brown brick', 'red-brick', 4.6, '#c8b6a6', 0.9),
      ],
    },
    {
      name: 'Stucco',
      swatches: [
        siding('stucco-white', 'White stucco', 'white-stucco', 6.6, '#f3f0ea', 0.95),
        siding('stucco-sand', 'Sand stucco', 'white-stucco', 6.6, '#e2d3b8', 0.95),
        siding('stucco-gray', 'Gray stucco', 'white-stucco', 6.6, '#bdbab4', 0.95),
      ],
    },
  ],
};

const countertop = (slug: string, name: string, color: string, roughness: number): Swatch => ({
  id: `countertop.${slug}`,
  name,
  color,
  roughness,
});

export const COUNTERTOPS: SwatchSet = {
  id: 'countertop',
  name: 'Countertops',
  groups: [
    {
      name: 'Stone',
      swatches: [
        countertop('white-quartz', 'White quartz', '#eeece7', 0.25),
        countertop('marble', 'Marble', '#e6e4df', 0.2),
        countertop('dark-granite', 'Dark granite', '#2e2d2c', 0.2),
        countertop('soapstone', 'Soapstone', '#4b5250', 0.6),
      ],
    },
    {
      name: 'Wood and concrete',
      swatches: [
        countertop('butcher-block', 'Butcher block', '#b98552', 0.55),
        countertop('concrete', 'Concrete', '#a3a19c', 0.7),
      ],
    },
  ],
};

/** Cabinet paint is semi-gloss; stained wood a little duller. */
const cabinetPaint = (slug: string, name: string, color: string): Swatch => ({ id: `cab.${slug}`, name, color, roughness: 0.45 });
const cabinetStain = (slug: string, name: string, color: string): Swatch => ({ id: `cab.${slug}`, name, color, roughness: 0.55 });

/** Cabinet colors (SPEC.md §4.6): painted colors and wood stains. */
export const CABINET_COLORS: SwatchSet = {
  id: 'cab',
  name: 'Cabinet colors',
  groups: [
    {
      name: 'Painted',
      swatches: [
        cabinetPaint('white', 'White', '#f2efe8'),
        cabinetPaint('cream', 'Cream', '#ebe2cd'),
        cabinetPaint('greige', 'Greige', '#c9c1b3'),
        cabinetPaint('light-gray', 'Light gray', '#c3c3be'),
        cabinetPaint('sage', 'Sage', '#a3ae94'),
        cabinetPaint('forest', 'Forest green', '#3f5446'),
        cabinetPaint('slate-blue', 'Slate blue', '#6f8494'),
        cabinetPaint('navy', 'Navy', '#2f3c4f'),
        cabinetPaint('charcoal', 'Charcoal', '#434547'),
        cabinetPaint('black', 'Black', '#262626'),
      ],
    },
    {
      name: 'Wood stains',
      swatches: [
        cabinetStain('natural-maple', 'Natural maple', '#dcb98a'),
        cabinetStain('white-oak', 'White oak', '#c9ab84'),
        cabinetStain('honey-oak', 'Honey oak', '#c08a4f'),
        cabinetStain('cherry', 'Cherry', '#8e4a33'),
        cabinetStain('walnut', 'Walnut', '#6a4630'),
        cabinetStain('espresso', 'Espresso', '#3b2a22'),
      ],
    },
  ],
};

const backsplash = (slug: string, name: string, file: string, sizeFeet: number, tint: string, roughness: number): Swatch => ({
  id: `backsplash.${slug}`,
  name,
  color: tint,
  texture: { file, sizeFeet },
  roughness,
});

/** Backsplash (SPEC.md §4.6): glazed tile and stone slabs. The textures are near white; each swatch's tint is its color. */
export const BACKSPLASHES: SwatchSet = {
  id: 'backsplash',
  name: 'Backsplash',
  groups: [
    {
      name: 'Subway tile',
      swatches: [
        backsplash('subway-white', 'White subway tile', 'backsplash-subway', 1, WHITE, 0.15),
        backsplash('subway-gray', 'Gray subway tile', 'backsplash-subway', 1, '#c9c9c4', 0.15),
        backsplash('subway-sage', 'Sage subway tile', 'backsplash-subway', 1, '#b4bfa6', 0.15),
      ],
    },
    {
      name: 'Zellige',
      swatches: [
        backsplash('zellige-white', 'Zellige', 'backsplash-zellige', 1, WHITE, 0.1),
        backsplash('zellige-green', 'Green zellige', 'backsplash-zellige', 1, '#7f9a84', 0.1),
        backsplash('zellige-blue', 'Blue zellige', 'backsplash-zellige', 1, '#7d97ad', 0.1),
        backsplash('zellige-terracotta', 'Terracotta zellige', 'backsplash-zellige', 1, '#cf9a7c', 0.1),
      ],
    },
    {
      name: 'Stone slab',
      swatches: [
        backsplash('marble-slab', 'Marble slab', 'backsplash-marble', 4, WHITE, 0.2),
        backsplash('soapstone-slab', 'Soapstone slab', 'backsplash-marble', 4, '#5a605e', 0.5),
      ],
    },
  ],
};

const surface = (slug: string, name: string, color: string, roughness: number): Swatch => ({
  id: `surface.${slug}`,
  name,
  color,
  roughness,
});

/** Yard surface materials. Plain colors for now; textures can be added to the swatches later. */
export const SURFACES: SwatchSet = {
  id: 'surface',
  name: 'Surfaces',
  groups: [
    {
      name: 'Drives and paths',
      swatches: [
        surface('gravel', 'Gravel', '#a39d92', 0.95),
        surface('crushed-stone', 'Crushed stone', '#8b8f91', 0.95),
        surface('asphalt', 'Asphalt', '#45474a', 0.9),
        surface('concrete', 'Concrete', '#b9b8b2', 0.85),
      ],
    },
    {
      name: 'Patios',
      swatches: [
        surface('pavers', 'Pavers', '#b0735a', 0.85),
        surface('flagstone', 'Flagstone', '#8d8478', 0.9),
      ],
    },
    {
      name: 'Planting',
      swatches: [
        surface('mulch', 'Mulch', '#5b3d2a', 1),
        surface('garden-soil', 'Garden soil', '#4a3524', 1),
        surface('lawn', 'Lawn', '#5f8f3e', 1),
        surface('wildflower-meadow', 'Wildflower meadow', '#8aa04a', 1),
      ],
    },
  ],
};

const decking = (slug: string, name: string, color: string, roughness: number): Swatch => ({
  id: `decking.${slug}`,
  name,
  color,
  roughness,
});

/**
 * Decking (ADR-0001): offered under Floors in Decorate, but only for decks.
 * Floor swatches don't apply to decks and decking doesn't apply to rooms. A
 * deck's railing takes the same swatches. Plain colors for now.
 */
export const DECKING: SwatchSet = {
  id: 'decking',
  name: 'Decking',
  groups: [
    {
      name: 'Wood',
      swatches: [decking('cedar', 'Cedar', '#a8794f', 0.9), decking('pressure-treated', 'Pressure-treated', '#9c9467', 0.9)],
    },
    {
      name: 'Composite',
      swatches: [decking('gray-composite', 'Gray composite', '#8a8987', 0.8), decking('brown-composite', 'Brown composite', '#6a4c39', 0.8)],
    },
  ],
};

export const SWATCH_SETS: readonly SwatchSet[] = [PAINT, FLOORS, SIDING, COUNTERTOPS, CABINET_COLORS, BACKSPLASHES, SURFACES, DECKING];

/** Decks that were never given decking show this: cedar. */
export const DEFAULT_DECKING: SwatchId = 'decking.cedar';

/** The material the Surface tool starts out with. */
export const DEFAULT_SURFACE: SwatchId = 'surface.gravel';

/** Backsplash on a wall face that was never given one: white subway tile. */
export const DEFAULT_BACKSPLASH: SwatchId = 'backsplash.subway-white';

/** Countertops whose run has no material chosen show this. */
export const DEFAULT_COUNTERTOP: SwatchId = 'countertop.white-quartz';

/** Outside wall faces that were never sided show this: white board and batten. */
export const DEFAULT_SIDING: SwatchId = 'siding.board-batten-white';

/** Wall faces that were never painted show this. */
export const DEFAULT_PAINT: SwatchId = 'paint.bright-white';

const byId = new Map(SWATCH_SETS.flatMap((set) => set.groups.flatMap((g) => g.swatches.map((s) => [s.id, { set, swatch: s }] as const))));

export function swatchById(id: SwatchId): Swatch | undefined {
  return byId.get(id)?.swatch;
}

/** The name to show for a swatch, or the id itself when there is no such swatch. */
export const swatchName = (id: SwatchId): string => swatchById(id)?.name ?? id;

/** The set a swatch belongs to, or undefined for an unknown id. */
export function swatchSetOf(id: SwatchId): SwatchSet | undefined {
  return byId.get(id)?.set;
}
