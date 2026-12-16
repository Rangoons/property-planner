import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Plane, Vector3 } from 'three';
import { cameraFacing } from '../core/camera';
import { DEFAULT_PAINT, swatchById } from '../core/swatches';
import type { Id, WallFinish } from '../core/model';
import { shownWalls } from '../core/walls';
import { isDraggingWall, toolEvent, useEditorQuery } from '../store';
import { useCameraStore } from './cameraStore';
import { fromScene, sceneYaw, toScene } from './coords';
import { pickOnClick } from './picking';
import { useWallMode } from './wallModeStore';

/** The top and ends of a wall: plain white, as cut drywall reads in The Sims. */
const CAP_COLOR = '#f2efe8';
const SELECTED_COLOR = '#8fb8f5';
/** Walls a typed size or a drag is moving, before it's kept. */
const MOVING_COLOR = '#f5b971';

// A wall is dragged across a level plane at the height it was grabbed, so
// it stays under the pointer from any camera angle.
const dragPlane = new Plane(new Vector3(0, 1, 0), 0);
const hit = new Vector3();
let lastDragPoint: { x: number; z: number } | null = null;

function dragPoint(event: ThreeEvent<PointerEvent>) {
  const point = event.ray.intersectPlane(dragPlane, hit);
  if (point) lastDragPoint = { x: point.x, z: point.z };
  return lastDragPoint && fromScene(lastDragPoint);
}

/** Pointer handlers that let the selected wall be dragged sideways with the Select tool. */
function dragHandlers(wallId: string, selected: boolean) {
  return {
    onPointerDown: (event: ThreeEvent<PointerEvent>) => {
      if (!selected || event.button !== 0 || event.altKey || event.shiftKey || event.metaKey || event.ctrlKey) return;
      event.stopPropagation();
      dragPlane.constant = -event.point.y;
      (event.target as Element | null)?.setPointerCapture?.(event.pointerId);
      const point = dragPoint(event);
      if (point) toolEvent({ type: 'pointerDown', point, target: { kind: 'wall', wallId, face: 'left' } });
    },
    onPointerMove: (event: ThreeEvent<PointerEvent>) => {
      if (!isDraggingWall()) return;
      const point = dragPoint(event);
      if (point) toolEvent({ type: 'pointerMove', point });
    },
    onPointerUp: (event: ThreeEvent<PointerEvent>) => {
      if (!isDraggingWall()) return;
      (event.target as Element | null)?.releasePointerCapture?.(event.pointerId);
      const point = dragPoint(event);
      if (point) toolEvent({ type: 'pointerUp', point });
    },
  };
}

function paintOf(finish: WallFinish) {
  return swatchById(finish.paint ?? DEFAULT_PAINT) ?? swatchById(DEFAULT_PAINT)!;
}

interface Props {
  levelId: Id;
  /** Only the current level's walls can be clicked, selected and dragged. */
  current: boolean;
  opacity: number;
}

/** The walls of a level. */
export function Walls({ levelId, current, opacity }: Props) {
  const mode = useWallMode();
  // Whole degrees are plenty to tell which walls face the camera, and keep
  // this from redrawing on every tiny step of a turn.
  const yawDeg = useCameraStore((state) => Math.round(state.camera.current.yawDeg));
  const solids = useEditorQuery((q) => q.wallSolids(levelId), [levelId]);
  const selection = useEditorQuery((q) => (current ? q.selection() : null), [current]);
  const moving = useEditorQuery((q) => new Set(current ? q.movingWalls() : []), [current]);
  const cutaway = useEditorQuery(
    (q) => (mode === 'cutaway' ? q.cutawayWalls(cameraFacing(yawDeg), levelId) : []),
    [mode, yawDeg, levelId],
  );
  const shown = useMemo(() => shownWalls(solids, mode, cutaway), [solids, mode, cutaway]);

  // Ends a drag even if the wall under the pointer went away mid-drag.
  useEffect(() => {
    if (!current) return;
    const onPointerUp = () => {
      if (isDraggingWall() && lastDragPoint) toolEvent({ type: 'pointerUp', point: fromScene(lastDragPoint) });
    };
    window.addEventListener('pointerup', onPointerUp);
    return () => window.removeEventListener('pointerup', onPointerUp);
  }, [current]);
  return (
    <group>
      {shown.map((wall) => {
        const selected = selection?.kind === 'wall' && selection.id === wall.wallId;
        const left = paintOf(wall.left);
        const right = paintOf(wall.right);
        // Box faces in order: +x, -x (ends), +y, -y (top, bottom), +z, -z.
        const highlight = moving.has(wall.wallId) ? MOVING_COLOR : selected ? SELECTED_COLOR : null;
        const faces = [CAP_COLOR, CAP_COLOR, CAP_COLOR, CAP_COLOR, right.color, left.color];
        const handlers = dragHandlers(wall.wallId, selected);
        // The box's local +z points to the right of start→end on the plan
        // (see coords.ts), so the side of the hit is the side of the wall.
        // Using the hit point rather than the face normal lets a click on
        // a wall's top still pick the nearer side.
        const onClick = pickOnClick((e) => ({
          kind: 'wall',
          wallId: wall.wallId,
          face: e.object.worldToLocal(e.point.clone()).z > 0 ? 'right' : 'left',
        }));
        // One box per piece: the wall is split around its doors and windows.
        return wall.boxes.map((box, i) => (
          <mesh
            key={`${wall.wallId}-${i}`}
            position={toScene(box.center, box.bottom + box.height / 2)}
            rotation={[0, sceneYaw(wall.angle), 0]}
            castShadow
            receiveShadow
            {...(current && { ...handlers, onClick })}
          >
            <boxGeometry args={[box.length, box.height, wall.thickness]} />
            {faces.map((color, f) => (
              <meshStandardMaterial
                key={f}
                attach={`material-${f}`}
                color={highlight ?? color}
                roughness={f >= 4 ? (f === 4 ? right : left).roughness : 0.9}
                transparent={opacity < 1}
                opacity={opacity}
              />
            ))}
          </mesh>
        ));
      })}
    </group>
  );
}
