import { useMemo } from 'react';
import { Shape, Vector2 } from 'three';
import type { Id, Vec2 } from '../core/model';
import { useEditorQuery } from '../store';
import { pickOnClick } from './picking';

const FLOOR_COLOR = '#d9c4a0';
const SELECTED_COLOR = '#8fb8f5';
/** Lifts a floor's top a hair above its level, so it doesn't flicker against the grid. */
const FLOOR_LIFT = 0.01;

interface Props {
  levelId: Id;
  /** The slab's depth, under the level's floor. */
  floorThickness: number;
  /** Only the current level's floors can be clicked and selected. */
  current: boolean;
  opacity: number;
}

/** Each room's floor on a level, as a slab, to click and to show the selected room. */
export function RoomFloors({ levelId, floorThickness, current, opacity }: Props) {
  const floors = useEditorQuery((q) => q.roomFloors(levelId), [levelId]);
  const selection = useEditorQuery((q) => (current ? q.selection() : null), [current]);
  return (
    <group>
      {floors.map((floor) => (
        <RoomFloor
          key={floor.roomId}
          roomId={floor.roomId}
          outline={floor.outline}
          thickness={floorThickness}
          current={current}
          opacity={opacity}
          selected={selection?.kind === 'room' && selection.id === floor.roomId}
        />
      ))}
    </group>
  );
}

function RoomFloor({
  roomId,
  outline,
  thickness,
  current,
  opacity,
  selected,
}: {
  roomId: string;
  outline: Vec2[];
  thickness: number;
  current: boolean;
  opacity: number;
  selected: boolean;
}) {
  // Laid flat, the shape's (x, y) lands on the plan's (x, y): see coords.ts.
  // The extrusion's +z becomes up, so the slab rises from its bottom to the floor.
  const shape = useMemo(() => new Shape(outline.map((p) => new Vector2(p.x, p.y))), [outline]);
  const extrude = useMemo(() => ({ depth: thickness, bevelEnabled: false }), [thickness]);
  return (
    <mesh
      rotation-x={-Math.PI / 2}
      position={[0, FLOOR_LIFT - thickness, 0]}
      receiveShadow
      onClick={current ? pickOnClick(() => ({ kind: 'room', roomId })) : undefined}
    >
      <extrudeGeometry args={[shape, extrude]} />
      <meshStandardMaterial
        color={selected ? SELECTED_COLOR : FLOOR_COLOR}
        roughness={0.8}
        transparent={opacity < 1}
        opacity={opacity}
      />
    </mesh>
  );
}
