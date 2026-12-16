import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Plane, Vector3 } from 'three';
import { cameraFacing } from '../core/camera';
import type { Id } from '../core/model';
import { shownWalls } from '../core/walls';
import { isDraggingWall, toolEvent, useEditorQuery } from '../store';
import { useCameraStore } from './cameraStore';
import { fromScene, sceneYaw, toScene } from './coords';
import { pickOnClick } from './picking';
import { useWallMode } from './wallModeStore';

const WALL_COLOR = '#f2efe8';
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
        const color = moving.has(wall.wallId) ? MOVING_COLOR : selected ? SELECTED_COLOR : WALL_COLOR;
        return (
          <mesh
            key={wall.wallId}
            position={toScene(wall.center, wall.height / 2)}
            rotation={[0, sceneYaw(wall.angle), 0]}
            castShadow
            receiveShadow
            {...(current && {
              ...dragHandlers(wall.wallId, selected),
              // The box's local +z points to the right of start→end on the plan.
              onClick: pickOnClick((e) => ({
                kind: 'wall',
                wallId: wall.wallId,
                face: (e.face?.normal.z ?? 0) > 0 ? 'right' : 'left',
              })),
            })}
          >
            <boxGeometry args={[wall.length, wall.height, wall.thickness]} />
            <meshStandardMaterial color={color} roughness={0.9} transparent={opacity < 1} opacity={opacity} />
          </mesh>
        );
      })}
    </group>
  );
}
