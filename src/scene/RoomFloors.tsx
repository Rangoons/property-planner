import { useMemo } from 'react';
import { Shape, Vector2 } from 'three';
import type { Vec2 } from '../core/model';
import { useEditorQuery } from '../store';
import { pickOnClick } from './picking';

const FLOOR_COLOR = '#d9c4a0';
const SELECTED_COLOR = '#8fb8f5';

/** Each room's floor, to click and to show the selected room. */
export function RoomFloors() {
  const floors = useEditorQuery((q) => q.roomFloors());
  const selection = useEditorQuery((q) => q.selection());
  return (
    <group>
      {floors.map((floor) => (
        <RoomFloor
          key={floor.roomId}
          roomId={floor.roomId}
          outline={floor.outline}
          selected={selection?.kind === 'room' && selection.id === floor.roomId}
        />
      ))}
    </group>
  );
}

function RoomFloor({ roomId, outline, selected }: { roomId: string; outline: Vec2[]; selected: boolean }) {
  // Laid flat, the shape's (x, y) lands on the plan's (x, y): see coords.ts.
  const shape = useMemo(() => new Shape(outline.map((p) => new Vector2(p.x, p.y))), [outline]);
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.01, 0]} receiveShadow onClick={pickOnClick(() => ({ kind: 'room', roomId }))}>
      <shapeGeometry args={[shape]} />
      <meshStandardMaterial color={selected ? SELECTED_COLOR : FLOOR_COLOR} roughness={0.8} />
    </mesh>
  );
}
