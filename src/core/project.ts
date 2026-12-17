import { nanoid } from 'nanoid';
import { flatTerrain } from './terrain';
import { SCHEMA_VERSION, type Id, type Level, type Plan, type Project, type SwatchId } from './model';

export type IdGenerator = () => Id;

export const DEFAULT_CEILING_HEIGHT = 9;
export const DEFAULT_FLOOR_THICKNESS = 1;
export const DEFAULT_WALL_THICKNESS = 0.5;
export const DEFAULT_FLOOR: SwatchId = 'floor.oak-light';

export function newProject(newId: IdGenerator = nanoid): Project {
  const ground: Level = {
    id: newId(),
    name: 'Main floor',
    ceilingHeight: DEFAULT_CEILING_HEIGHT,
    floorThickness: DEFAULT_FLOOR_THICKNESS,
    corners: [],
    walls: [],
    rooms: [],
    openings: [],
    items: [],
    decks: [],
  };
  const plan: Plan = {
    id: newId(),
    name: 'Today',
    levels: [ground],
    groundLevelId: ground.id,
    yard: { surfaces: [], items: [], terrain: flatTerrain() },
  };
  return {
    schemaVersion: SCHEMA_VERSION,
    id: newId(),
    name: 'My property',
    site: { imageId: null, imageSize: null, feetPerPixel: 1, rotationDeg: 0, offset: { x: 0, y: 0 } },
    plans: [plan],
    activePlanId: plan.id,
  };
}
