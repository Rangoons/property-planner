// Sinks (SPEC.md §4.6): single or double basin, dropped into a sink base
// and cut into the countertop over it. A sink isn't an item of its own: it
// is kept on its sink base's options, so it moves and goes with the base.

import type { HardwareFinish } from './cabinetLooks';
import { catalogEntry, type SinkShape } from './catalog';
import { toFrame, type Footprint } from './footprints';
import type { Item, Vec2 } from './model';

/** The sink base option that holds its sink's catalog id. */
export const SINK_OPTION = 'sink';

/** The cabinet sinks drop into. */
export const SINK_BASE_ID = 'cabinet.sink-base';

/** At least this much cabinet is left each side of the cutout, and front to back, in feet. */
const SIDE_MARGIN = 1.5 / 12;
const DEPTH_MARGIN = 2 / 12;

/** A sink in a sink base, centered on it. */
export interface SinkView extends SinkShape {
  /** e.g. `sink.double`. */
  catalogId: string;
  name: string;
  /** The faucet's finish: the sink base's hardware finish, which is the kitchen's unless it has its own. */
  faucetFinish: HardwareFinish;
}

export const isSink = (catalogId: string) => catalogEntry(catalogId)?.sink !== undefined;
export const isSinkBase = (catalogId: string) => catalogId === SINK_BASE_ID;

/** The sink in a sink base `size` big, shrunk to fit a narrow one; undefined when it has none. */
export function sinkIn(
  item: Pick<Item, 'catalogId' | 'options'>,
  size: { width: number; depth: number },
  faucetFinish: HardwareFinish,
): SinkView | undefined {
  if (!isSinkBase(item.catalogId)) return undefined;
  const catalogId = item.options[SINK_OPTION];
  const entry = catalogId === undefined ? undefined : catalogEntry(catalogId);
  if (!entry?.sink) return undefined;
  const { sink } = entry;
  return {
    ...sink,
    width: Math.max(0, Math.min(sink.width, size.width - 2 * SIDE_MARGIN)),
    depth: Math.max(0, Math.min(sink.depth, size.depth - 2 * DEPTH_MARGIN)),
    catalogId: entry.id,
    name: entry.name,
    faucetFinish,
  };
}

/** The hole a sink needs in the countertop, on the plan. */
export function sinkCutout(base: Footprint, sink: Pick<SinkShape, 'width' | 'depth'>): Footprint {
  return { center: base.center, rotationDeg: base.rotationDeg, width: sink.width, depth: sink.depth };
}

/** Whether `point` is on the footprint. */
export function footprintHas(footprint: Footprint, point: Vec2): boolean {
  const local = toFrame({ origin: footprint.center, rotationDeg: footprint.rotationDeg }, point);
  return Math.abs(local.x) <= footprint.width / 2 && Math.abs(local.y) <= footprint.depth / 2;
}

/** The sink base with the given sink in it (or none for null); the same item when nothing changes or it isn't a sink base. */
export function withSink(item: Item, sinkId: string | null): Item {
  if (!isSinkBase(item.catalogId) || (sinkId !== null && !isSink(sinkId))) return item;
  if ((item.options[SINK_OPTION] ?? null) === sinkId) return item;
  const { [SINK_OPTION]: _, ...options } = item.options;
  return { ...item, options: sinkId === null ? options : { ...options, [SINK_OPTION]: sinkId } };
}
