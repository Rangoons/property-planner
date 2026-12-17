import { Html } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { useMemo } from 'react';
import { BufferGeometry, Float32BufferAttribute, Shape, Vector2 } from 'three';
import { inExtentFrame, type TerrainExtent } from '../core/terrain';
import type { TerrainMesh } from '../core/editor';
import type { SurfaceView } from '../core/yard';
import { swatchById } from '../core/swatches';
import { toolEvent, useEditorQuery } from '../store';
import { useSatelliteTexture } from './Ground';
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
      <Terrain />
      <Surfaces />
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
      <meshBasicMaterial color={cursor.brush === 'raise' ? '#3d8bfd' : '#e07a2f'} transparent opacity={0.8} depthWrite={false} />
    </mesh>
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
