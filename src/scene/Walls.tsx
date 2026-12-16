import { useMemo } from 'react';
import { cameraFacing } from '../core/camera';
import { shownWalls } from '../core/walls';
import { useEditorQuery } from '../store';
import { useCameraStore } from './cameraStore';
import { sceneYaw, toScene } from './coords';
import { pickOnClick } from './picking';
import { useWallMode } from './wallModeStore';

const WALL_COLOR = '#f2efe8';
const SELECTED_COLOR = '#8fb8f5';

export function Walls() {
  const mode = useWallMode();
  // Whole degrees are plenty to tell which walls face the camera, and keep
  // this from redrawing on every tiny step of a turn.
  const yawDeg = useCameraStore((state) => Math.round(state.camera.current.yawDeg));
  const solids = useEditorQuery((q) => q.wallSolids());
  const selection = useEditorQuery((q) => q.selection());
  const cutaway = useEditorQuery(
    (q) => (mode === 'cutaway' ? q.cutawayWalls(cameraFacing(yawDeg)) : []),
    [mode, yawDeg],
  );
  const shown = useMemo(() => shownWalls(solids, mode, cutaway), [solids, mode, cutaway]);
  return (
    <group>
      {shown.map((wall) => {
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
