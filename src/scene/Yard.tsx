import { Html } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { useMemo } from 'react';
import { Shape, Vector2 } from 'three';
import type { SurfaceView } from '../core/yard';
import { swatchById } from '../core/swatches';
import { toolEvent, useEditorQuery } from '../store';
import { fromScene, toScene } from './coords';
import { pickOnClick } from './picking';

const SELECTED_TINT = '#3d8bfd';
/** Surfaces lie just above the ground and the satellite image, each layer a hair above the one under it. */
const SURFACE_HEIGHT = 0.02;
const LAYER_STEP = 0.004;

/**
 * Everything in the plan's yard, drawn on the ground. It belongs to the plan,
 * not to a level, so it is not lifted with the levels; hidden below ground
 * level with the ground. Visible in every mode, but only clickable in Yard.
 */
export function Yard() {
  const shown = useEditorQuery((q) => q.yardShown());
  if (!shown) return null;
  return (
    <group>
      <Surfaces />
      <SurfaceToolPreview />
    </group>
  );
}

function Surfaces() {
  const surfaces = useEditorQuery((q) => q.surfaces());
  const selected = useEditorQuery((q) => {
    const selection = q.selection();
    return selection?.kind === 'surface' ? selection.id : null;
  });
  const selecting = useEditorQuery((q) => q.mode() === 'yard' && q.activeTool() === 'select');
  return (
    <group>
      {surfaces.map((surface) => (
        <SurfaceMesh key={surface.surfaceId} surface={surface} selected={selected === surface.surfaceId} selecting={selecting} />
      ))}
    </group>
  );
}

function SurfaceMesh({ surface, selected, selecting }: { surface: SurfaceView; selected: boolean; selecting: boolean }) {
  const shape = useMemo(() => new Shape(surface.outline.map((p) => new Vector2(p.x, p.y))), [surface.outline]);
  const swatch = swatchById(surface.material);
  const height = SURFACE_HEIGHT + surface.layer * LAYER_STEP;
  return (
    <group>
      <mesh
        // Plan (x, y) lies on the ground as Three.js (x, -z).
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, height, 0]}
        receiveShadow
        onPointerDown={selecting ? grab(surface.surfaceId) : undefined}
        onClick={selecting ? pickOnClick(() => ({ kind: 'surface', surfaceId: surface.surfaceId })) : undefined}
      >
        <shapeGeometry args={[shape]} />
        <meshStandardMaterial
          color={swatch?.color ?? '#999999'}
          roughness={swatch?.roughness ?? 1}
          emissive={selected ? SELECTED_TINT : '#000000'}
          emissiveIntensity={selected ? 0.35 : 0}
        />
      </mesh>
      <Html position={toScene(surface.center, height + 0.3)} center className="room-label">
        {surface.label}
      </Html>
    </group>
  );
}

/** Starts dragging a surface with a plain left press; other presses are left to the camera. */
function grab(surfaceId: string) {
  return (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0 || e.altKey || e.shiftKey || e.metaKey || e.ctrlKey) return;
    e.stopPropagation();
    toolEvent({ type: 'pointerDown', point: fromScene(e.point), target: { kind: 'surface', surfaceId } });
  };
}

/** The rectangle and its size and area shown while dragging out a surface. */
function SurfaceToolPreview() {
  const preview = useEditorQuery((q) => q.surfaceToolPreview());
  if (!preview) return null;
  const { from, to } = preview;
  const center = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const width = Math.max(Math.abs(to.x - from.x), 0.05);
  const length = Math.max(Math.abs(to.y - from.y), 0.05);
  return (
    <group>
      <mesh position={toScene(center, 0.6)} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[width, length]} />
        <meshBasicMaterial color="#3d8bfd" transparent opacity={0.3} depthWrite={false} />
      </mesh>
      <Html position={toScene(center, 0.8)} center className="size-label">
        {preview.label}
      </Html>
    </group>
  );
}
