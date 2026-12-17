import { Html } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { useMemo } from 'react';
import { BufferGeometry, DoubleSide, Shape, Vector2, Vector3 } from 'three';
import type { FenceView } from '../core/fences';
import type { SurfaceToolPreview as SurfaceToolPreviewData, SurfaceView } from '../core/yard';
import { swatchById } from '../core/swatches';
import { toolEvent, useEditorQuery } from '../store';
import { fromScene, sceneYaw, toScene } from './coords';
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
      <Fences />
      <FenceToolPreview />
    </group>
  );
}

/** Wood for a board fence, grey stone for a dry-stacked wall. Posts stand a little darker than the boards. */
const FENCE_LOOK = {
  board: { body: '#b38b5d', post: '#7d5c3b', thickness: 0.15, postSize: 0.4, postRise: 0.25 },
  stone: { body: '#8d8a84', post: '#6f6d68', thickness: 1.5, postSize: 1.9, postRise: 0.3 },
} as const;

/**
 * Every fence, standing on the ground (the terrain will lift it later, so the
 * fence stores only 2D points): a board panel or stone wall along each run and
 * a post at each post position. Only clickable with the Select tool in Yard.
 */
function Fences() {
  const fences = useEditorQuery((q) => q.fences());
  const selected = useEditorQuery((q) => {
    const selection = q.selection();
    return selection?.kind === 'fence' ? selection : null;
  });
  const selecting = useEditorQuery((q) => q.mode() === 'yard' && q.activeTool() === 'select');
  return (
    <group>
      {fences.map((fence) => (
        <FenceMesh
          key={fence.fenceId}
          fence={fence}
          selectedSegment={selected?.id === fence.fenceId ? selected.segment.index : null}
          selecting={selecting}
        />
      ))}
    </group>
  );
}

function FenceMesh({ fence, selectedSegment, selecting }: { fence: FenceView; selectedSegment: number | null; selecting: boolean }) {
  const look = FENCE_LOOK[fence.style];
  const selectedLook = (on: boolean) => ({ emissive: on ? SELECTED_TINT : '#000000', emissiveIntensity: on ? 0.4 : 0 });
  // Where each post stands, matched to the fence point it is on (if any) so it can be grabbed.
  const pointIndex = (post: { x: number; y: number }) => fence.points.findIndex((p) => p.x === post.x && p.y === post.y);
  return (
    <group>
      {fence.segments.map((segment) => {
        const angle = Math.atan2(segment.to.y - segment.from.y, segment.to.x - segment.from.x);
        const middle = { x: (segment.from.x + segment.to.x) / 2, y: (segment.from.y + segment.to.y) / 2 };
        const rise = fence.style === 'board' ? 0.15 : 0;
        const height = fence.style === 'board' ? fence.height - 0.4 : fence.height;
        return (
          <mesh
            key={segment.index}
            position={toScene(middle, rise + height / 2)}
            rotation={[0, sceneYaw(angle), 0]}
            castShadow
            receiveShadow
            onClick={selecting ? pickOnClick(() => ({ kind: 'fence', fenceId: fence.fenceId, segment: segment.index })) : undefined}
          >
            <boxGeometry args={[segment.length, height, look.thickness]} />
            <meshStandardMaterial color={look.body} roughness={fence.style === 'stone' ? 1 : 0.8} {...selectedLook(selectedSegment === segment.index)} />
          </mesh>
        );
      })}
      {fence.posts.map((post, i) => {
        const index = pointIndex(post);
        return (
          <mesh
            key={i}
            position={toScene(post, (fence.height + look.postRise) / 2)}
            castShadow
            onPointerDown={selecting && index >= 0 ? grabPoint(fence.fenceId, index) : undefined}
            onClick={selecting && index >= 0 ? pickOnClick(() => ({ kind: 'fencePoint', fenceId: fence.fenceId, index })) : undefined}
          >
            <boxGeometry args={[look.postSize, fence.height + look.postRise, look.postSize]} />
            <meshStandardMaterial color={look.post} roughness={0.9} />
          </mesh>
        );
      })}
    </group>
  );
}

/** Starts dragging a fence point with a plain left press on its post; other presses are left to the camera. */
function grabPoint(fenceId: string, index: number) {
  return (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0 || e.altKey || e.shiftKey || e.metaKey || e.ctrlKey) return;
    e.stopPropagation();
    toolEvent({ type: 'pointerDown', point: fromScene(e.point), target: { kind: 'fencePoint', fenceId, index } });
  };
}

/** The fence being clicked out: its line so far to the pointer, a dot on each point, and the length of the last run. */
function FenceToolPreview() {
  const preview = useEditorQuery((q) => q.fenceToolPreview());
  const points = useMemo(() => (preview ? [...preview.points, preview.cursor] : []), [preview]);
  const line = useMemo(() => new BufferGeometry().setFromPoints(points.map((p) => new Vector3(...toScene(p, 0.6)))), [points]);
  if (!preview) return null;
  const last = preview.points[preview.points.length - 1]!;
  const middle = { x: (last.x + preview.cursor.x) / 2, y: (last.y + preview.cursor.y) / 2 };
  return (
    <group>
      <line>
        <primitive object={line} attach="geometry" />
        <lineBasicMaterial color="#3d8bfd" />
      </line>
      {preview.points.map((point, i) => (
        <mesh key={i} position={toScene(point, 0.65)}>
          <sphereGeometry args={[i === 0 && preview.points.length >= 3 ? 0.6 : 0.35, 12, 8]} />
          <meshBasicMaterial color={i === 0 && preview.closes ? '#ffffff' : '#3d8bfd'} />
        </mesh>
      ))}
      <Html position={toScene(middle, 0.8)} center className="size-label">
        {preview.label}
      </Html>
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

/** The rectangle, or the shape so far, with its size and area, shown while drawing a surface. */
function SurfaceToolPreview() {
  const preview = useEditorQuery((q) => q.surfaceToolPreview());
  if (!preview) return null;
  if (preview.kind === 'shape') return <ShapePreview preview={preview} />;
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

/** A shape being clicked out: its filled outline so far, the line to the pointer, and a dot on each corner. */
function ShapePreview({ preview }: { preview: Extract<SurfaceToolPreviewData, { kind: 'shape' }> }) {
  const points = [...preview.corners, preview.cursor];
  const fill = useMemo(() => (points.length >= 3 ? new Shape(points.map((p) => new Vector2(p.x, p.y))) : null), [preview]);
  const line = useMemo(
    () => new BufferGeometry().setFromPoints(points.map((p) => new Vector3(...toScene(p, 0.6)))),
    [preview],
  );
  const label = fillCenter(points);
  return (
    <group>
      {fill && (
        <mesh position={[0, 0.6, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <shapeGeometry args={[fill]} />
          <meshBasicMaterial color="#3d8bfd" transparent opacity={0.3} depthWrite={false} side={DoubleSide} />
        </mesh>
      )}
      <line>
        <primitive object={line} attach="geometry" />
        <lineBasicMaterial color="#3d8bfd" />
      </line>
      {preview.corners.map((corner, i) => (
        <mesh key={i} position={toScene(corner, 0.65)}>
          <sphereGeometry args={[i === 0 && preview.corners.length >= 3 ? 0.6 : 0.35, 12, 8]} />
          <meshBasicMaterial color={i === 0 ? '#ffffff' : '#3d8bfd'} />
        </mesh>
      ))}
      <Html position={toScene(label, 0.8)} center className="size-label">
        {preview.label}
      </Html>
    </group>
  );
}

const fillCenter = (points: { x: number; y: number }[]) => ({
  x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
  y: points.reduce((sum, p) => sum + p.y, 0) / points.length,
});
