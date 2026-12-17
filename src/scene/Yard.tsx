import { Html } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { useMemo } from 'react';
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Plane, Shape, Vector2, Vector3 } from 'three';
import { inExtentFrame, type BrushKind, type TerrainExtent } from '../core/terrain';
import type { TerrainMesh } from '../core/editor';
import type { SurfaceToolPreview as SurfaceToolPreviewData, SurfaceView } from '../core/yard';
import { swatchById } from '../core/swatches';
import { toolEvent, useEditorQuery } from '../store';
import { useSatelliteTexture } from './Ground';
import { fromScene, toScene } from './coords';
import { ItemModel } from './Items';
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
      <Terrain />
      <Surfaces />
      <YardItems />
      <SurfaceToolPreview />
      <BrushCursor />
    </group>
  );
}

const GRASS = '#7f9a5c';

/**
 * The sculpted ground, laid over the flat ground (which is cut away under
 * it): the satellite image on the hills, or grass when the image is off. It
 * leaves out the house's footprint, so lowered ground shows the basement wall.
 */
function Terrain() {
  const mesh = useEditorQuery((q) => q.terrainMesh());
  const image = useEditorQuery((q) => q.groundImage());
  const satelliteShown = useEditorQuery((q) => q.satelliteShown());
  const texture = useSatelliteTexture();
  const geometry = useMemo(() => (mesh ? terrainGeometry(mesh, image) : null), [mesh, image]);
  if (!geometry) return null;
  const textured = texture !== null && satelliteShown && image !== null;
  return (
    <mesh geometry={geometry} receiveShadow userData={{ terrain: true }} onClick={pickOnClick(() => ({ kind: 'ground' }))}>
      {textured ? <meshStandardMaterial map={texture} roughness={1} /> : <meshStandardMaterial color={GRASS} roughness={1} />}
    </mesh>
  );
}

function terrainGeometry(mesh: TerrainMesh, image: TerrainExtent | null): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  for (let v = 0; v < mesh.positions.length; v += 3) {
    const x = mesh.positions[v]!;
    const y = mesh.positions[v + 1]!;
    // Plan (x, y) at height h is Three.js (x, h, -y).
    positions.push(x, mesh.positions[v + 2]!, -y);
    if (image) {
      const local = inExtentFrame(image, { x, y });
      uvs.push(local.x / image.widthFeet + 0.5, local.y / image.heightFeet + 0.5);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  if (image) geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(mesh.indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** The color of each brush's cursor ring. */
const BRUSH_COLORS: Record<BrushKind, string> = { raise: '#3d8bfd', lower: '#e07a2f', smooth: '#8b5cf6', flatten: '#2fa36b' };

/** A ring on the ground showing where the brush would land and how far it reaches. */
function BrushCursor() {
  const cursor = useEditorQuery((q) => q.brushCursor());
  const height = useEditorQuery((q) => {
    const c = q.brushCursor();
    return c ? q.groundHeight(c.center) : 0;
  });
  if (!cursor) return null;
  return (
    <mesh position={toScene(cursor.center, height + 0.15)} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
      <ringGeometry args={[Math.max(cursor.radius - 0.3, 0), cursor.radius, 48]} />
      <meshBasicMaterial color={BRUSH_COLORS[cursor.brush]} transparent opacity={0.8} depthWrite={false} />
    </mesh>
  );
}

const GROUND = new Plane(new Vector3(0, 1, 0), 0);
const hit = new Vector3();

/** The trees and raised beds, standing on the ground. Clickable and draggable only in the Yard tab. */
function YardItems() {
  const items = useEditorQuery((q) => q.yardItems());
  const selected = useEditorQuery((q) => {
    const selection = q.selection();
    return selection?.kind === 'yardItem' ? selection.id : null;
  });
  const selecting = useEditorQuery((q) => q.mode() === 'yard' && q.activeTool() === 'select');
  return (
    <group>
      {items.map((item) => (
        <group
          key={item.itemId}
          onPointerDown={selecting ? grabItem(item.itemId) : undefined}
          onClick={selecting ? pickOnClick(() => ({ kind: 'yardItem', itemId: item.itemId })) : undefined}
        >
          <ItemModel item={item} selected={selected === item.itemId} />
        </group>
      ))}
    </group>
  );
}

/** Starts dragging a tree or bed with a plain left press, read where the press meets the ground so it doesn't jump. */
function grabItem(itemId: string) {
  return (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0 || e.altKey || e.shiftKey || e.metaKey || e.ctrlKey) return;
    e.stopPropagation();
    const point = e.ray.intersectPlane(GROUND, hit) ? fromScene(hit) : fromScene(e.point);
    toolEvent({ type: 'pointerDown', point, target: { kind: 'yardItem', itemId } });
  };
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
  if (preview.kind === 'path') return <PathPreview preview={preview} />;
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

/** A path being clicked out: the ground it would cover, its centerline points, and the last stretch and the area so far. */
function PathPreview({ preview }: { preview: Extract<SurfaceToolPreviewData, { kind: 'path' }> }) {
  const fill = useMemo(
    () => (preview.outline.length >= 3 ? new Shape(preview.outline.map((p) => new Vector2(p.x, p.y))) : null),
    [preview],
  );
  const label = { x: (preview.corners[preview.corners.length - 1]!.x + preview.cursor.x) / 2, y: (preview.corners[preview.corners.length - 1]!.y + preview.cursor.y) / 2 };
  return (
    <group>
      {fill && (
        <mesh position={[0, 0.6, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <shapeGeometry args={[fill]} />
          <meshBasicMaterial color="#3d8bfd" transparent opacity={0.3} depthWrite={false} side={DoubleSide} />
        </mesh>
      )}
      {preview.corners.map((corner, i) => (
        <mesh key={i} position={toScene(corner, 0.65)}>
          <sphereGeometry args={[0.35, 12, 8]} />
          <meshBasicMaterial color="#3d8bfd" />
        </mesh>
      ))}
      <Html position={toScene(label, 0.8)} center className="size-label">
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
