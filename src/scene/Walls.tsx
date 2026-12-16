import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { BoxGeometry, Plane, Vector3 } from 'three';
import { cameraFacing } from '../core/camera';
import { DEFAULT_PAINT, DEFAULT_SIDING, swatchById, type Swatch } from '../core/swatches';
import type { SwatchId, WallFinish } from '../core/model';
import { shownWalls, type WallSolid } from '../core/walls';
import { isDraggingWall, toolEvent, useEditorQuery } from '../store';
import { useCameraStore } from './cameraStore';
import { fromScene, sceneYaw, toScene } from './coords';
import { pickOnClick } from './picking';
import { useSwatchTexture } from './swatchTextures';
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

/** What a wall face shows: its siding if it's an outside face, otherwise its paint. */
function finishOf(finish: WallFinish, siding: SwatchId | undefined): Swatch {
  if (siding) return swatchById(siding) ?? swatchById(DEFAULT_SIDING)!;
  return swatchById(finish.paint ?? DEFAULT_PAINT) ?? swatchById(DEFAULT_PAINT)!;
}

export function Walls() {
  const mode = useWallMode();
  // Whole degrees are plenty to tell which walls face the camera, and keep
  // this from redrawing on every tiny step of a turn.
  const yawDeg = useCameraStore((state) => Math.round(state.camera.current.yawDeg));
  const solids = useEditorQuery((q) => q.wallSolids());
  const outside = useEditorQuery((q) => q.outsideWallFaces());
  const selection = useEditorQuery((q) => q.selection());
  const moving = useEditorQuery((q) => new Set(q.movingWalls()));
  const cutaway = useEditorQuery(
    (q) => (mode === 'cutaway' ? q.cutawayWalls(cameraFacing(yawDeg)) : []),
    [mode, yawDeg],
  );
  const shown = useMemo(() => shownWalls(solids, mode, cutaway), [solids, mode, cutaway]);
  const sidings = useMemo(() => new Map(outside.map((f) => [`${f.wallId}:${f.side}`, f.siding])), [outside]);

  // Ends a drag even if the wall under the pointer went away mid-drag.
  useEffect(() => {
    const onPointerUp = () => {
      if (isDraggingWall() && lastDragPoint) toolEvent({ type: 'pointerUp', point: fromScene(lastDragPoint) });
    };
    window.addEventListener('pointerup', onPointerUp);
    return () => window.removeEventListener('pointerup', onPointerUp);
  }, []);
  return (
    <group>
      {shown.map((wall) => {
        const selected = selection?.kind === 'wall' && selection.id === wall.wallId;
        return (
          <WallMesh
            key={wall.wallId}
            wall={wall}
            left={finishOf(wall.left, sidings.get(`${wall.wallId}:left`))}
            right={finishOf(wall.right, sidings.get(`${wall.wallId}:right`))}
            selected={selected}
            highlight={moving.has(wall.wallId) ? MOVING_COLOR : selected ? SELECTED_COLOR : null}
          />
        );
      })}
    </group>
  );
}

/**
 * A box for the wall whose two long faces are UV-mapped in feet (u along
 * the wall, v up it), so a texture keeps its size on a wall of any length
 * or height and siding boards run up the wall.
 */
function useWallGeometry(length: number, height: number, thickness: number): BoxGeometry {
  const geometry = useMemo(() => {
    const box = new BoxGeometry(length, height, thickness);
    const uv = box.getAttribute('uv');
    // Box faces in order: +x, -x, +y, -y, +z, -z, four vertices each.
    for (let i = 16; i < 24; i++) uv.setXY(i, uv.getX(i) * length, uv.getY(i) * height);
    uv.needsUpdate = true;
    return box;
  }, [length, height, thickness]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return geometry;
}

function WallMesh({
  wall,
  left,
  right,
  selected,
  highlight,
}: {
  wall: WallSolid;
  left: Swatch;
  right: Swatch;
  selected: boolean;
  highlight: string | null;
}) {
  const geometry = useWallGeometry(wall.length, wall.height, wall.thickness);
  const leftTexture = useSwatchTexture(left);
  const rightTexture = useSwatchTexture(right);
  // Box faces in order: +x, -x (ends), +y, -y (top, bottom), +z, -z.
  // The box's local +z points to the right of start→end on the plan (see coords.ts).
  const faces = [null, null, null, null, { swatch: right, texture: rightTexture }, { swatch: left, texture: leftTexture }];
  return (
    <mesh
      position={toScene(wall.center, wall.height / 2)}
      rotation={[0, sceneYaw(wall.angle), 0]}
      geometry={geometry}
      castShadow
      receiveShadow
      {...dragHandlers(wall.wallId, selected)}
      // The side of the hit is the side of the wall. Using the hit point
      // rather than the face normal lets a click on a wall's top still pick
      // the nearer side.
      onClick={pickOnClick((e) => ({
        kind: 'wall',
        wallId: wall.wallId,
        face: e.object.worldToLocal(e.point.clone()).z > 0 ? 'right' : 'left',
      }))}
    >
      {faces.map((face, i) => (
        <meshStandardMaterial
          // A new material when the texture arrives, so the shader picks up the map.
          key={`${i}-${face?.texture ? face.texture.uuid : 'plain'}`}
          attach={`material-${i}`}
          map={highlight ? null : (face?.texture ?? null)}
          color={highlight ?? face?.swatch.color ?? CAP_COLOR}
          roughness={face?.swatch.roughness ?? 0.9}
        />
      ))}
    </mesh>
  );
}
