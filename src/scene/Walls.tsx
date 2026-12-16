import { useMemo } from 'react';
import { cameraFacing } from '../core/camera';
import { DEFAULT_PAINT, swatchById } from '../core/catalog/swatches';
import type { WallFinish } from '../core/model';
import { shownWalls } from '../core/walls';
import { useEditorQuery } from '../store';
import { useCameraStore } from './cameraStore';
import { sceneYaw, toScene } from './coords';
import { pickOnClick } from './picking';
import { useWallMode } from './wallModeStore';

/** The top and ends of a wall: plain white, as cut drywall reads in The Sims. */
const CAP_COLOR = '#f2efe8';
const SELECTED_COLOR = '#8fb8f5';

function paintOf(finish: WallFinish) {
  return swatchById(finish.paint ?? DEFAULT_PAINT) ?? swatchById(DEFAULT_PAINT)!;
}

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
        const left = paintOf(wall.left);
        const right = paintOf(wall.right);
        // Box faces in order: +x, -x (ends), +y, -y (top, bottom), +z, -z.
        const faces = [CAP_COLOR, CAP_COLOR, CAP_COLOR, CAP_COLOR, right.color, left.color];
        return (
          <mesh
            key={wall.wallId}
            position={toScene(wall.center, wall.height / 2)}
            rotation={[0, sceneYaw(wall.angle), 0]}
            castShadow
            receiveShadow
            // The box's local +z points to the right of start→end on the plan
            // (see coords.ts), so the side of the hit is the side of the wall.
            // Using the hit point rather than the face normal lets a click on
            // a wall's top still pick the nearer side.
            onClick={pickOnClick((e) => ({
              kind: 'wall',
              wallId: wall.wallId,
              face: e.object.worldToLocal(e.point.clone()).z > 0 ? 'right' : 'left',
            }))}
          >
            <boxGeometry args={[wall.length, wall.height, wall.thickness]} />
            {faces.map((color, i) => (
              <meshStandardMaterial
                key={i}
                attach={`material-${i}`}
                color={selected ? SELECTED_COLOR : color}
                roughness={i >= 4 ? (i === 4 ? right : left).roughness : 0.9}
              />
            ))}
          </mesh>
        );
      })}
    </group>
  );
}
