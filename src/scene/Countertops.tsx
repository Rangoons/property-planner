import type { Countertop } from '../core/runs';
import { swatchById } from '../core/swatches';
import { useEditorQuery } from '../store';
import { sceneYaw, toScene } from './coords';
import { pickOnClick } from './picking';

/** The countertops over each stretch of base cabinets, worked out by the editor core. */
export function Countertops() {
  const tops = useEditorQuery((q) => q.countertops());
  const selecting = useEditorQuery((q) => q.activeTool() === 'select');
  return (
    <group>
      {tops.map((top) => (
        <CountertopModel key={top.itemIds.join(' ')} top={top} selecting={selecting} />
      ))}
    </group>
  );
}

function CountertopModel({ top, selecting }: { top: Countertop; selecting: boolean }) {
  const swatch = swatchById(top.material);
  // Clicking a countertop picks a cabinet under it, so its run's choices show.
  const onClick = selecting ? pickOnClick(() => ({ kind: 'item', itemId: top.itemIds[0]! })) : undefined;
  return (
    <group onClick={onClick}>
      {top.pieces.map((piece, i) => (
        <mesh
          key={i}
          position={toScene(piece.center, top.bottom + top.thickness / 2)}
          rotation={[0, sceneYaw((piece.rotationDeg * Math.PI) / 180), 0]}
          scale={[piece.width, top.thickness, piece.depth]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color={swatch?.color ?? '#eeece7'} roughness={swatch?.roughness ?? 0.3} />
        </mesh>
      ))}
    </group>
  );
}
