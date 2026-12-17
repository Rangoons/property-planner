// Cabinet door styles, colors and hardware (SPEC.md §4.6). A level's
// kitchen has one look that every cabinet on it takes; "just this cabinet"
// gives one cabinet its own door style, color, hardware or finish, kept on
// the item's options, and "match kitchen" removes them again.

import { catalogEntry } from './catalog';
import type { Item, KitchenLook, Level, SwatchId } from './model';
import { swatchSetOf } from './swatches';

export type DoorStyle = 'shaker' | 'slab' | 'raised-panel' | 'glass';
export type HardwareStyle = 'bar-pull' | 'knob' | 'cup-pull';
export type HardwareFinish = 'black' | 'brass' | 'nickel' | 'chrome';

/** What a cabinet looks like. Drawer fronts take the door style too. */
export interface CabinetLook {
  doorStyle: DoorStyle;
  /** A swatch from CABINET_COLORS. */
  color: SwatchId;
  hardware: HardwareStyle;
  hardwareFinish: HardwareFinish;
}

export type CabinetLookChoice = keyof CabinetLook;

export const LOOK_CHOICES: readonly CabinetLookChoice[] = ['doorStyle', 'color', 'hardware', 'hardwareFinish'];

export interface DoorStyleEntry {
  id: DoorStyle;
  name: string;
  /** Glass fronts are for upper cabinets only. */
  uppersOnly: boolean;
}

export const DOOR_STYLES: readonly DoorStyleEntry[] = [
  { id: 'shaker', name: 'Shaker', uppersOnly: false },
  { id: 'slab', name: 'Slab', uppersOnly: false },
  { id: 'raised-panel', name: 'Raised panel', uppersOnly: false },
  { id: 'glass', name: 'Glass front', uppersOnly: true },
];

export const HARDWARE_STYLES: readonly { id: HardwareStyle; name: string }[] = [
  { id: 'bar-pull', name: 'Bar pull' },
  { id: 'knob', name: 'Knob' },
  { id: 'cup-pull', name: 'Cup pull' },
];

export interface HardwareFinishEntry {
  id: HardwareFinish;
  name: string;
  /** sRGB hex. */
  color: string;
  metalness: number;
  roughness: number;
}

export const HARDWARE_FINISHES: readonly HardwareFinishEntry[] = [
  { id: 'black', name: 'Matte black', color: '#2a2a2a', metalness: 0.3, roughness: 0.6 },
  { id: 'brass', name: 'Brass', color: '#c9a45c', metalness: 1, roughness: 0.3 },
  { id: 'nickel', name: 'Brushed nickel', color: '#b5b2ab', metalness: 1, roughness: 0.4 },
  { id: 'chrome', name: 'Chrome', color: '#e4e6e8', metalness: 1, roughness: 0.1 },
];

export const DEFAULT_CABINET_LOOK: CabinetLook = {
  doorStyle: 'shaker',
  color: 'cab.white',
  hardware: 'bar-pull',
  hardwareFinish: 'nickel',
};

/** Whether a catalog item is a cabinet, or built into one (a cooktop's base, a wall oven's surround), which takes a look. */
export const isCabinet = (catalogId: string) => catalogId.startsWith('cabinet.') || catalogEntry(catalogId)?.cabinetBody === true;
const isUpper = (catalogId: string) => catalogId === 'cabinet.upper';

/** Whether `value` is something `choice` can be set to, on the given cabinet (or kitchen-wide without one). */
export function validChoice(choice: CabinetLookChoice, value: string, catalogId?: string): boolean {
  switch (choice) {
    case 'doorStyle': {
      const style = DOOR_STYLES.find((s) => s.id === value);
      return !!style && (!style.uppersOnly || catalogId === undefined || isUpper(catalogId));
    }
    case 'color':
      return swatchSetOf(value)?.id === 'cab';
    case 'hardware':
      return HARDWARE_STYLES.some((h) => h.id === value);
    case 'hardwareFinish':
      return HARDWARE_FINISHES.some((h) => h.id === value);
  }
}

/** The look the level's kitchen gives its cabinets; uppers may take `upperDoorStyle` (glass) instead. */
export function kitchenLook(level: Level): CabinetLook & { upperDoorStyle: DoorStyle } {
  const k = level.kitchen ?? {};
  const pick = <K extends CabinetLookChoice>(choice: K): CabinetLook[K] =>
    k[choice] !== undefined && validChoice(choice, k[choice]) ? (k[choice] as CabinetLook[K]) : DEFAULT_CABINET_LOOK[choice];
  const doorStyle = pick('doorStyle');
  const lower = doorStyle === 'glass' ? DEFAULT_CABINET_LOOK.doorStyle : doorStyle;
  const upper = k.upperDoorStyle !== undefined && validChoice('doorStyle', k.upperDoorStyle) ? (k.upperDoorStyle as DoorStyle) : lower;
  return { doorStyle: lower, color: pick('color'), hardware: pick('hardware'), hardwareFinish: pick('hardwareFinish'), upperDoorStyle: upper };
}

/** A cabinet's look, with the choices it has its own setting for. */
export interface CabinetLookView extends CabinetLook {
  own: CabinetLookChoice[];
}

/** The look a cabinet on the level shows: its own settings, then the kitchen's. */
export function cabinetLook(level: Level, item: Pick<Item, 'catalogId' | 'options'>): CabinetLookView {
  const kitchen = kitchenLook(level);
  const own = LOOK_CHOICES.filter((c) => item.options[c] !== undefined && validChoice(c, item.options[c]!, item.catalogId));
  const ownValue = <K extends CabinetLookChoice>(c: K) => (own.includes(c) ? (item.options[c] as CabinetLook[K]) : undefined);
  return {
    doorStyle: ownValue('doorStyle') ?? (isUpper(item.catalogId) ? kitchen.upperDoorStyle : kitchen.doorStyle),
    color: ownValue('color') ?? kitchen.color,
    hardware: ownValue('hardware') ?? kitchen.hardware,
    hardwareFinish: ownValue('hardwareFinish') ?? kitchen.hardwareFinish,
    own,
  };
}

/**
 * The kitchen with the given choices made. Glass fronts go on the uppers
 * only; another door style goes on every cabinet, uppers included.
 * Returns the same kitchen when nothing changes or a choice is unknown.
 */
export function withKitchenLook(kitchen: KitchenLook | undefined, look: Partial<CabinetLook>): KitchenLook | undefined {
  const entries = Object.entries(look) as [CabinetLookChoice, string][];
  if (entries.length === 0 || !entries.every(([c, v]) => LOOK_CHOICES.includes(c) && validChoice(c, v))) return kitchen;
  const next: KitchenLook = { ...kitchen };
  for (const [choice, value] of entries) {
    if (choice === 'doorStyle' && value === 'glass') next.upperDoorStyle = value;
    else if (choice === 'doorStyle') {
      next.doorStyle = value;
      delete next.upperDoorStyle;
    } else next[choice] = value;
  }
  const same = (Object.keys({ ...kitchen, ...next }) as (keyof KitchenLook)[]).every((key) => kitchen?.[key] === next[key]);
  return same ? kitchen : next;
}

/** The item with its own settings for the given choices; the same item when nothing changes or a choice can't apply. */
export function withOwnLook(item: Item, look: Partial<CabinetLook>): Item {
  const entries = Object.entries(look) as [CabinetLookChoice, string][];
  if (!isCabinet(item.catalogId) || entries.length === 0) return item;
  if (!entries.every(([c, v]) => LOOK_CHOICES.includes(c) && validChoice(c, v, item.catalogId))) return item;
  if (entries.every(([c, v]) => item.options[c] === v)) return item;
  return { ...item, options: { ...item.options, ...Object.fromEntries(entries) } };
}

/** The item with its own settings removed, so it matches the kitchen again. */
export function matchingKitchen(item: Item): Item {
  if (!LOOK_CHOICES.some((c) => item.options[c] !== undefined)) return item;
  const options = { ...item.options };
  for (const c of LOOK_CHOICES) delete options[c];
  return { ...item, options };
}
