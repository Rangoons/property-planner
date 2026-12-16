import { useEditorQuery } from '../store';
import { sceneYaw, toScene } from './coords';
import { pickOnClick } from './picking';

const WALL_COLOR = '#f2efe8';
const SELECTED_COLOR = '#8fb8f5';

export function Walls() {
  const solids = useEditorQuery((q) => q.wallSolids());
  const selection = useEditorQuery((q) => q.selection());
  return (
    <group>
      {solids.map((wall) => {
        const selected = selection?.kind === 'wall' && selection.id === wall.wallId;
        return (
          <mesh
            key={wall.wallId}
            position={toScene(wall.center, wall.height / 2)}
            rotation={[0, sceneYaw(wall.angle), 0]}
            castShadow
            receiveShadow
            // The box's local +z points to the right of start→end on the plan.
            onClick={pickOnClick((e) => ({
              kind: 'wall',
              wallId: wall.wallId,
              face: (e.face?.normal.z ?? 0) > 0 ? 'right' : 'left',
            }))}
          >
            <boxGeometry args={[wall.length, wall.height, wall.thickness]} />
            <meshStandardMaterial color={selected ? SELECTED_COLOR : WALL_COLOR} roughness={0.9} />
          </mesh>
        );
      })}
    </group>
  );
}
