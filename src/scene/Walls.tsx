import { useMemo } from 'react';
import { cameraFacing } from '../core/camera';
import { shownWalls } from '../core/walls';
import { useEditorQuery } from '../store';
import { useCameraStore } from './cameraStore';
import { sceneYaw, toScene } from './coords';
import { useWallMode } from './wallModeStore';

export function Walls() {
  const mode = useWallMode();
  // Whole degrees are plenty to tell which walls face the camera, and keep
  // this from redrawing on every tiny step of a turn.
  const yawDeg = useCameraStore((state) => Math.round(state.camera.current.yawDeg));
  const solids = useEditorQuery((q) => q.wallSolids());
  const cutaway = useEditorQuery(
    (q) => (mode === 'cutaway' ? q.cutawayWalls(cameraFacing(yawDeg)) : []),
    [mode, yawDeg],
  );
  const shown = useMemo(() => shownWalls(solids, mode, cutaway), [solids, mode, cutaway]);
  return (
    <group>
      {shown.map((wall) => (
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
