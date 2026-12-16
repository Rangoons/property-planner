// Rooms are the closed faces of a level's wall graph. They are found again
// after every wall edit and matched to the stored rooms by overlap, so a
// room keeps its id, name and finishes.

import { centroid, EPSILON, inset, overlapArea, signedArea, simplify, type TaggedPoint } from './geometry';
import type { Id, Level, Room, SwatchId, Vec2, Wall, WallFace, WallSide } from './model';
import { DEFAULT_FLOOR, type IdGenerator } from './project';
import { DEFAULT_SIDING } from './swatches';
import { formatArea } from './units';
import { clipToConvex } from './stairs';

interface Face {
  /** The walls around the face, counterclockwise. */
  wallIds: Id[];
  /** The side of each wall that faces into the face; sides[i] belongs to wallIds[i]. */
  sides: WallSide[];
  /** Wall centerline corners, counterclockwise; edge i runs along wallIds[i]. */
  outline: TaggedPoint<number>[];
}

/** The bounded faces of the wall graph, in a stable order. */
function findFaces(level: Level): Face[] {
  const position = new Map(level.corners.map((c) => [c.id, c.position]));
  const pos = (id: Id) => {
    const p = position.get(id);
    if (!p) throw new Error(`Corner ${id} not found`);
    return p;
  };

  interface HalfEdge {
    wall: Wall;
    from: Id;
    to: Id;
    angle: number;
  }
  const halfEdges: HalfEdge[] = level.walls.flatMap((wall) =>
    [
      [wall.start, wall.end],
      [wall.end, wall.start],
    ].map(([from, to]) => {
      const a = pos(from!);
      const b = pos(to!);
      return { wall, from: from!, to: to!, angle: Math.atan2(b.y - a.y, b.x - a.x) };
    }),
  );
  const outgoing = new Map<Id, HalfEdge[]>();
  for (const edge of halfEdges) {
    const list = outgoing.get(edge.from) ?? [];
    list.push(edge);
    outgoing.set(edge.from, list);
  }
  for (const list of outgoing.values()) list.sort((a, b) => a.angle - b.angle);

  // Turning as far right as possible at each corner walks each face
  // counterclockwise, with the face on the left.
  const next = (edge: HalfEdge): HalfEdge => {
    const list = outgoing.get(edge.to)!;
    const back = list.findIndex((e) => e.wall === edge.wall && e.to === edge.from);
    return list[(back - 1 + list.length) % list.length]!;
  };

  const visited = new Set<HalfEdge>();
  const faces: Face[] = [];
  for (const start of halfEdges) {
    if (visited.has(start)) continue;
    const loop: HalfEdge[] = [];
    for (let edge = start; !visited.has(edge); edge = next(edge)) {
      visited.add(edge);
      loop.push(edge);
    }
    const outline = loop.map((e) => ({ point: pos(e.from), edge: e.wall.thickness }));
    if (signedArea(outline.map((o) => o.point)) > EPSILON) {
      faces.push({
        wallIds: loop.map((e) => e.wall.id),
        // The face is on the left of each half-edge, so on the wall's left
        // when the half-edge runs the wall's own way.
        sides: loop.map((e) => (e.from === e.wall.start ? 'left' : 'right')),
        outline,
      });
    }
  }
  return faces;
}

const faceKey = (wallIds: readonly Id[]) => [...wallIds].sort().join(' ');

/** The floor inside the walls: the face with each wall's half thickness taken off. */
function floorOf(face: Face): Vec2[] {
  const outline = simplify(face.outline).map((o) => ({ ...o, edge: o.edge / 2 }));
  return outline.length ? inset(outline) : [];
}

/** Stored rooms with the faces they currently sit on. */
function roomFaces(level: Level): { room: Room; face: Face }[] {
  const faces = new Map(findFaces(level).map((f) => [faceKey(f.wallIds), f]));
  return level.rooms.flatMap((room) => {
    const face = faces.get(faceKey(room.wallIds));
    return face ? [{ room, face }] : [];
  });
}

const ROOM_NAME = /^Room (\d+)$/;

/**
 * Finds the rooms of `level` after an edit. Each new face takes the stored
 * room from `before` it overlaps most; when rooms merge or split, the
 * larger piece keeps the room. Faces left over become new rooms named
 * after `takenNames`.
 */
export function syncRooms(before: Level, level: Level, newId: IdGenerator, takenNames: readonly string[]): Level {
  const faces = findFaces(level);
  const oldRooms = roomFaces(before).map(({ room, face }) => ({ room, outline: face.outline.map((o) => o.point) }));

  const pairs = faces.flatMap((face, f) =>
    oldRooms.map((old, r) => ({ f, r, overlap: overlapArea(face.outline.map((o) => o.point), old.outline) })),
  );
  pairs.sort((a, b) => b.overlap - a.overlap || a.r - b.r || a.f - b.f);

  const roomOfFace = new Map<number, Room>();
  const usedRooms = new Set<number>();
  for (const { f, r, overlap } of pairs) {
    if (overlap <= EPSILON || roomOfFace.has(f) || usedRooms.has(r)) continue;
    roomOfFace.set(f, oldRooms[r]!.room);
    usedRooms.add(r);
  }

  let lastNumber = Math.max(
    0,
    ...[...takenNames, ...level.rooms.map((r) => r.name)].map((name) => Number(ROOM_NAME.exec(name)?.[1] ?? 0)),
  );
  const kept: { order: number; room: Room }[] = [];
  const added: Room[] = [];
  faces.forEach((face, f) => {
    const old = roomOfFace.get(f);
    if (old) {
      kept.push({ order: level.rooms.indexOf(old), room: { ...old, wallIds: face.wallIds } });
    } else {
      // A piece split off a room keeps that room's floor.
      const outline = face.outline.map((o) => o.point);
      const from = oldRooms
        .map((old) => ({ room: old.room, overlap: overlapArea(outline, old.outline) }))
        .filter((o) => o.overlap > EPSILON)
        .sort((a, b) => b.overlap - a.overlap)[0];
      added.push({ id: newId(), name: `Room ${++lastNumber}`, wallIds: face.wallIds, floor: from?.room.floor ?? DEFAULT_FLOOR });
    }
  });
  kept.sort((a, b) => a.order - b.order);
  return { ...level, rooms: [...kept.map((k) => k.room), ...added] };
}

export interface RoomLabel {
  roomId: Id;
  name: string;
  /** Floor area inside the walls, in sq ft. */
  area: number;
  /** Where to show the label on the plan. */
  position: Vec2;
  /** e.g. "Room 1\n120 sq ft" */
  text: string;
}

export function roomLabels(level: Level): RoomLabel[] {
  return roomFaces(level).map(({ room, face }) => {
    const floor = floorOf(face);
    const area = Math.abs(signedArea(floor));
    return {
      roomId: room.id,
      name: room.name,
      area,
      position: centroid(floor),
      text: `${room.name}\n${formatArea(area)}`,
    };
  });
}

export interface RoomFloor {
  roomId: Id;
  floor: SwatchId;
  /** The floor inside the walls, counterclockwise. */
  outline: Vec2[];
  /** Holes cut in the floor, such as for stairs from below, each inside the outline. */
  holes: Vec2[][];
}

/**
 * The floor of each room on a level, to draw, click and highlight, with
 * `cutouts` (convex, counterclockwise) cut out of it.
 */
export function roomFloors(level: Level, cutouts: readonly (readonly Vec2[])[] = []): RoomFloor[] {
  return roomFaces(level).map(({ room, face }) => {
    const outline = floorOf(face);
    const holes = cutouts.map((cut) => clipToConvex(outline, cut)).filter((hole) => hole.length > 0);
    return { roomId: room.id, floor: room.floor, outline, holes };
  });
}

/** Whether a floor outline is a rectangle lined up with the plan's axes. */
function isAxisRectangle(outline: readonly Vec2[]): boolean {
  if (outline.length !== 4) return false;
  return outline.every((point, i) => {
    const next = outline[(i + 1) % 4]!;
    return Math.abs(point.x - next.x) < EPSILON || Math.abs(point.y - next.y) < EPSILON;
  });
}

/**
 * A rectangular room's inside width (along x) and length (along y), from
 * wall face to wall face. Null for a room that isn't a rectangle lined up
 * with the plan's axes, or that isn't on the level.
 */
export function roomSize(level: Level, roomId: Id): { width: number; length: number } | null {
  const floor = roomFloors(level).find((f) => f.roomId === roomId);
  if (!floor || !isAxisRectangle(floor.outline)) return null;
  const xs = floor.outline.map((p) => p.x);
  const ys = floor.outline.map((p) => p.y);
  return { width: Math.max(...xs) - Math.min(...xs), length: Math.max(...ys) - Math.min(...ys) };
}

/**
 * The walls to cut away when the camera looks along `facing` (a direction on
 * the plan): each wall that sits on the camera's side of a room it borders.
 */
export function cutawayWalls(level: Level, facing: Vec2): Id[] {
  const cut = new Set<Id>();
  for (const { face } of roomFaces(level)) {
    face.outline.forEach(({ point }, i) => {
      const next = face.outline[(i + 1) % face.outline.length]!.point;
      // The room is on the left of each edge, so the right is outside it.
      const outside = { x: next.y - point.y, y: point.x - next.x };
      // The camera is behind where it faces, so walls facing back at it are cut.
      const towardCamera = -(outside.x * facing.x + outside.y * facing.y) / Math.hypot(outside.x, outside.y);
      if (towardCamera > EPSILON) cut.add(face.wallIds[i]!);
    });
  }
  return level.walls.filter((wall) => cut.has(wall.id)).map((wall) => wall.id);
}

/**
 * The room-facing sides of every wall around the room that `face` looks
 * into, or null when it looks into no room (an outside face).
 */
export function roomWallFaces(level: Level, face: WallFace): WallFace[] | null {
  for (const { face: found } of roomFaces(level)) {
    const sides = found.wallIds.map((wallId, i) => ({ wallId, side: found.sides[i]! }));
    if (sides.some((s) => s.wallId === face.wallId && s.side === face.side)) return sides;
  }
  return null;
}

/** An outside wall face and the siding it shows. */
export interface OutsideFace extends WallFace {
  /** The face's own siding, or the default for one never sided. */
  siding: SwatchId;
}

/**
 * The outside wall faces of a level: those that don't border any room, in
 * wall order, left before right.
 */
export function outsideWallFaces(level: Level): OutsideFace[] {
  const roomSides = new Set(
    roomFaces(level).flatMap(({ face }) => face.wallIds.map((wallId, i) => `${wallId}:${face.sides[i]}`)),
  );
  return level.walls.flatMap((wall) =>
    (['left', 'right'] as const)
      .filter((side) => !roomSides.has(`${wall.id}:${side}`))
      .map((side) => ({ wallId: wall.id, side, siding: wall[side].siding ?? DEFAULT_SIDING })),
  );
}
