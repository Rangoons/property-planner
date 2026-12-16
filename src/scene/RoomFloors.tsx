import { useMemo } from 'react';
import { Shape, Vector2 } from 'three';
import { swatchById } from '../core/catalog/swatches';
import type { SwatchId, Vec2 } from '../core/model';
import { useEditorQuery } from '../store';
import { pickOnClick } from './picking';
import { useSwatchTexture } from './swatchTextures';

const SELECTED_COLOR = '#8fb8f5';

/** Each room's floor in its material, to click and to show the selected room. */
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
          floor={floor.floor}
          selected={selection?.kind === 'room' && selection.id === floor.roomId}
        />
      ))}
    </group>
  );
}

function RoomFloor({
  roomId,
  outline,
  floor,
  selected,
}: {
  roomId: string;
  outline: Vec2[];
  floor: SwatchId;
  selected: boolean;
}) {
  // Laid flat, the shape's (x, y) lands on the plan's (x, y): see coords.ts.
  // Its UVs are the same plan coordinates, in feet.
  const shape = useMemo(() => new Shape(outline.map((p) => new Vector2(p.x, p.y))), [outline]);
  const swatch = swatchById(floor);
  const texture = useSwatchTexture(swatch);
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.01, 0]} receiveShadow onClick={pickOnClick(() => ({ kind: 'room', roomId }))}>
      <shapeGeometry args={[shape]} />
      <meshStandardMaterial
        // A new material when the texture arrives, so the shader picks up the map.
        key={texture ? 'textured' : 'plain'}
        map={texture}
        color={selected ? SELECTED_COLOR : (swatch?.color ?? '#ffffff')}
        roughness={swatch?.roughness ?? 0.8}
      />
    </mesh>
  );
}
