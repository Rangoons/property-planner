// What the plan's yard adds up to, for the area summary: the length of fence
// of each style and the area of surface of each material. Gates and gaps are
// not fence (see `fenceRunLength`), and overlapping surfaces each count
// their whole area.

import { FENCE_STYLE_IDS, FENCE_STYLES, fenceRunLength } from './fences';
import type { FenceStyle, SwatchId, Yard } from './model';
import { swatchById } from './swatches';
import { surfaceViews } from './yard';

/** Total fence length in feet by style, only for styles the yard uses, in the order the Yard tab offers them. */
export function fenceTotals(yard: Yard): { style: FenceStyle; name: string; length: number }[] {
  return FENCE_STYLE_IDS.flatMap((style) => {
    const fences = yard.fences.filter((fence) => fence.style === style);
    if (fences.length === 0) return [];
    return [{ style, name: FENCE_STYLES[style].name, length: fences.reduce((sum, fence) => sum + fenceRunLength(fence), 0) }];
  });
}

/** Total surface area in sq ft by material, only for materials the yard uses, in the order each first appears (bottom layer first). */
export function surfaceTotals(yard: Yard): { material: SwatchId; name: string; area: number }[] {
  const totals = new Map<SwatchId, number>();
  for (const surface of surfaceViews(yard)) {
    totals.set(surface.material, (totals.get(surface.material) ?? 0) + surface.area);
  }
  return [...totals].map(([material, area]) => ({ material, name: swatchById(material)?.name ?? material, area }));
}
