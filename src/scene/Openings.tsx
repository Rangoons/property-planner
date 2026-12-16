import type { ThreeEvent } from '@react-three/fiber';
import { useMemo } from 'react';
import { cameraFacing } from '../core/camera';
import type { Id } from '../core/model';
import type { OpeningView } from '../core/openings';
import { toolEvent, useEditorQuery } from '../store';
import { useCameraStore } from './cameraStore';
import { fromScene, sceneYaw, toScene } from './coords';
import { OPENING_COLORS, openingParts, type OpeningPart } from './openingModels';
import { pickOnClick } from './picking';
import { useWallMode } from './wallModeStore';

const SELECTED_TINT = '#3d8bfd';

interface Props {
  levelId: Id;
  /** Only the current level's openings can be clicked, selected and dragged. */
  current: boolean;
  opacity: number;
}

/** The doors, windows and openings on a level, to click, drag and show selected. */
export function Openings({ levelId, current, opacity }: Props) {
  const mode = useWallMode();
  const yawDeg = useCameraStore((state) => Math.round(state.camera.current.yawDeg));
  const openings = useEditorQuery((q) => q.openings(levelId), [levelId]);
  const selection = useEditorQuery((q) => (current ? q.selection() : null), [current]);
  const selecting = useEditorQuery((q) => current && q.activeTool() === 'select', [current]);
  const cutaway = useEditorQuery(
    (q) => (mode === 'cutaway' ? q.cutawayWalls(cameraFacing(yawDeg), levelId) : []),
    [mode, yawDeg, levelId],
  );
  const lowered = useMemo(() => new Set(cutaway), [cutaway]);
  return (
    <group>
      {openings
        // A wall dropped to a stub has no door or window to show.
        .filter((o) => mode === 'up' || (mode === 'cutaway' && !lowered.has(o.wallId)))
        .map((opening) => (
          <group
            key={opening.openingId}
            onPointerDown={selecting ? grab(opening.openingId) : undefined}
            onClick={selecting ? pickOnClick(() => ({ kind: 'opening', openingId: opening.openingId })) : undefined}
          >
            <OpeningModel
              opening={opening}
              opacity={opacity}
              selected={selection?.kind === 'opening' && selection.id === opening.openingId}
            />
          </group>
        ))}
    </group>
  );
}

/** Starts dragging an opening with a plain left press; other presses are left to the camera. */
function grab(openingId: string) {
  return (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0 || e.altKey || e.shiftKey || e.metaKey || e.ctrlKey) return;
    e.stopPropagation();
    // Straight below the point pressed: the opening sits in the wall, so this is on the wall's line.
    const point = fromScene(e.point);
    toolEvent({ type: 'pointerDown', point, target: { kind: 'opening', openingId } });
  };
}

/** The door, window or opening being placed, in the wall it would snap to. */
export function OpeningPreview() {
  const preview = useEditorQuery((q) => q.openingPreview());
  if (!preview) return null;
  return <OpeningModel opening={preview} ghost />;
}

function OpeningModel({
  opening,
  selected = false,
  ghost = false,
  opacity = 1,
}: {
  opening: OpeningView;
  selected?: boolean;
  ghost?: boolean;
  opacity?: number;
}) {
  const parts = openingParts(opening);
  return (
    <group position={toScene(opening.center)} rotation={[0, sceneYaw(opening.angle), 0]}>
      {ghost && (
        // The hole it will cut, so the preview shows through the wall.
        <mesh position={[0, opening.sillHeight + opening.height / 2, 0]}>
          <boxGeometry args={[opening.width, opening.height, opening.thickness + 0.1]} />
          <meshBasicMaterial color={SELECTED_TINT} transparent opacity={0.35} depthWrite={false} />
        </mesh>
      )}
      {parts.map((part, i) => (
        <PartMesh key={i} part={part} selected={selected} ghost={ghost} opacity={opacity} />
      ))}
    </group>
  );
}

function PartMesh({
  part,
  selected,
  ghost,
  opacity,
}: {
  part: OpeningPart;
  selected: boolean;
  ghost: boolean;
  opacity: number;
}) {
  const glass = part.material === 'glass';
  const mesh = (position: [number, number, number]) => (
    <mesh position={position} castShadow={!ghost && !glass} receiveShadow>
      <boxGeometry args={part.size} />
      <meshStandardMaterial
        color={OPENING_COLORS[part.material]}
        emissive={selected ? SELECTED_TINT : '#000000'}
        emissiveIntensity={selected ? 0.35 : 0}
        roughness={glass ? 0.1 : 0.7}
        metalness={glass ? 0.1 : 0}
        transparent={ghost || glass || opacity < 1}
        opacity={(ghost ? 0.6 : glass ? 0.45 : 1) * opacity}
      />
    </mesh>
  );
  const [x, y, z] = part.center;
  if (!part.hinge) return mesh(part.center);
  const { hinge } = part;
  return (
    <group position={[hinge.x, 0, hinge.z]} rotation={[0, hinge.swingRad, 0]}>
      {mesh([x - hinge.x, y, z - hinge.z])}
    </group>
  );
}
