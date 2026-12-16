import { useEditorQuery } from '../store';
import { sceneYaw, toScene } from './coords';

export function Walls() {
  const solids = useEditorQuery((q) => q.wallSolids());
  return (
    <group>
      {solids.map((wall) => (
        <mesh
          key={wall.wallId}
          position={toScene(wall.center, wall.height / 2)}
          rotation={[0, sceneYaw(wall.angle), 0]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[wall.length, wall.height, wall.thickness]} />
          <meshStandardMaterial color="#f2efe8" roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}
