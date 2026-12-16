import type { Id } from '../core/model';
import type { Countertop } from '../core/runs';
import { swatchById } from '../core/swatches';
import { useEditorQuery } from '../store';
import { sceneYaw, toScene } from './coords';
import { pickOnClick } from './picking';

interface Props {
  levelId: Id;
  /** Only the current level's countertops can be clicked. */
  current: boolean;
  opacity: number;
}

/** The countertops over each stretch of base cabinets on a level, worked out by the editor core. */
export function Countertops({ levelId, current, opacity }: Props) {
  const tops = useEditorQuery((q) => q.countertops(levelId), [levelId]);
  const selecting = useEditorQuery((q) => current && q.activeTool() === 'select', [current]);
  return (
    <group>
      {tops.map((top) => (
        <CountertopModel key={top.itemIds.join(' ')} top={top} selecting={selecting} opacity={opacity} />
      ))}
    </group>
  );
}

function CountertopModel({ top, selecting, opacity }: { top: Countertop; selecting: boolean; opacity: number }) {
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
          castShadow={opacity === 1}
          receiveShadow
        >
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial
            color={swatch?.color ?? '#eeece7'}
            roughness={swatch?.roughness ?? 0.3}
            transparent={opacity < 1}
            opacity={opacity}
          />
        </mesh>
      ))}
    </group>
  );
}
