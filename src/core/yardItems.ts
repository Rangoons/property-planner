// Yard items: the trees and raised beds placed in a plan's yard. They are
// ordinary catalog items (items.ts), but they belong to the yard, not to a
// level, and stand on the ground rather than on a floor. They snap to the
// 1 ft outdoor grid, never to walls.
//
// Every function takes a yard and returns the next one, or the same object
// when nothing changes, so the editor can tell a no-op from an edit.

import { catalogEntry, defaultOptions, type CatalogEntry } from './catalog';
import { itemSize, itemView, normalizeRotation, type ItemView } from './items';
import type { Id, Item, Vec2, Yard } from './model';
import { terrainHeight } from './terrain';

/** The biggest canopy, bed width or bed length that can be typed, in feet. */
export const MAX_YARD_ITEM_SPAN = 100;
/** The tallest a tree can be typed, in feet. */
export const MAX_TREE_HEIGHT = 150;

/** Whether a catalog id is an outdoor item, placed in the yard rather than on a level. */
export const isYardItem = (catalogId: string): boolean => catalogEntry(catalogId)?.category === 'yard';

/** A size change: `width` is a tree's canopy or a bed's width; `depth` is a bed's length. */
export interface YardItemSize {
  width?: number;
  depth?: number;
  height?: number;
}

/** An item being dragged: the ground point it was grabbed at, and where it is now (snapped). */
export interface YardItemMove {
  itemId: Id;
  /** How far the grab point was from the item's center. */
  grab: Vec2;
  position: Vec2;
}

export const hasYardItem = (yard: Yard, itemId: Id): boolean => yard.items.some((i) => i.id === itemId);

/** A new yard item of a catalog entry, at its mature (default) size. Null for an entry that isn't a yard entry. */
export function newYardItem(entry: CatalogEntry, id: Id, position: Vec2, rotationDeg: number): Item | null {
  if (entry.category !== 'yard') return null;
  return { id, catalogId: entry.id, position: { ...position }, rotationDeg: normalizeRotation(rotationDeg), options: defaultOptions(entry) };
}

/**
 * The yard's items as the shell draws them, with the one being dragged shown
 * where it is now. Each stands at the ground height under its center (its
 * `elevation`), so it rides along when the terrain is sculpted; its plan
 * position never changes.
 */
export function yardItemViews(yard: Yard, moving?: YardItemMove | null): ItemView[] {
  return yard.items.flatMap((item) => {
    const view = itemView(moving?.itemId === item.id ? { ...item, position: moving.position } : item);
    return view ? [{ ...view, elevation: terrainHeight(yard.terrain, view.position) + view.elevation }] : [];
  });
}

export const addYardItem = (yard: Yard, item: Item): Yard => ({ ...yard, items: [...yard.items, item] });

export const removeYardItem = (yard: Yard, itemId: Id): Yard =>
  hasYardItem(yard, itemId) ? { ...yard, items: yard.items.filter((i) => i.id !== itemId) } : yard;

function editYardItem(yard: Yard, itemId: Id, edit: (item: Item, entry: CatalogEntry) => Item): Yard {
  const item = yard.items.find((i) => i.id === itemId);
  const entry = item && catalogEntry(item.catalogId);
  if (!item || !entry) return yard;
  const next = edit(item, entry);
  return next === item ? yard : { ...yard, items: yard.items.map((i) => (i === item ? next : i)) };
}

export const moveYardItem = (yard: Yard, itemId: Id, position: Vec2): Yard =>
  editYardItem(yard, itemId, (item) =>
    item.position.x === position.x && item.position.y === position.y ? item : { ...item, position: { ...position } },
  );

/** Turns an item by `byDeg`, counterclockwise from above. */
export const rotateYardItem = (yard: Yard, itemId: Id, byDeg: number): Yard =>
  editYardItem(yard, itemId, (item) => {
    const rotationDeg = normalizeRotation(item.rotationDeg + byDeg);
    return rotationDeg === item.rotationDeg ? item : { ...item, rotationDeg };
  });

/** Whether a size is one a yard item can take: more than nothing and no more than the limit. */
export const fitsYardItem = (feet: number, max: number): boolean => Number.isFinite(feet) && feet > 0 && feet <= max;

/**
 * Changes a tree's canopy (its width, which also sets its depth: a tree is
 * round) and height, or a bed's width and length (depth). A bed's height is
 * fixed. A size that doesn't fit, or isn't for this kind of item, leaves the
 * item as it was.
 */
export function resizeYardItem(item: Item, entry: CatalogEntry, change: YardItemSize): Item {
  const tree = entry.yardKind === 'tree';
  const size = itemSize(entry, item);
  const width = change.width ?? size.width;
  const depth = tree ? width : (change.depth ?? size.depth);
  const height = change.height ?? size.height;
  if (!entry.yardKind) return item;
  if (!fitsYardItem(width, MAX_YARD_ITEM_SPAN) || !fitsYardItem(depth, MAX_YARD_ITEM_SPAN)) return item;
  if (!fitsYardItem(height, MAX_TREE_HEIGHT) || (!tree && height !== size.height)) return item;
  if (change.depth !== undefined && tree) return item;
  if (width === size.width && depth === size.depth && height === size.height) return item;
  return { ...item, size: { ...item.size, width, depth, height } };
}

export const resizeYardItemIn = (yard: Yard, itemId: Id, change: YardItemSize): Yard =>
  editYardItem(yard, itemId, (item, entry) => resizeYardItem(item, entry, change));
