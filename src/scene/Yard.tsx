import { Html } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { useMemo } from 'react';
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Plane, Vector3 } from 'three';
import { inExtentFrame, type BrushKind, type TerrainExtent } from '../core/terrain';
import type { Queries, TerrainMesh } from '../core/editor';
import type { DrapedMesh } from '../core/draping';
import type { FenceOpeningView, FenceView, RailPoint } from '../core/fences';
import type { SurfaceToolPreview as SurfaceToolPreviewData, SurfaceView } from '../core/yard';
import { swatchById } from '../core/swatches';
import { toolEvent, useEditorQuery } from '../store';
import { useSatelliteTexture } from './Ground';
import type { Vec2 } from '../core/model';
import { fromScene, sceneYaw, toScene } from './coords';
import { ItemModel } from './Items';
import { pickOnClick } from './picking';

const SELECTED_TINT = '#3d8bfd';
/** Surfaces lie just above the ground and the satellite image, each layer a hair above the one under it. */
const SURFACE_HEIGHT = 0.03;
const LAYER_STEP = 0.004;
/** How far above the ground the drawing previews float. */
const PREVIEW_LIFT = 0.3;

/** A mesh laid on the terrain (plan x, y, ground height) as a Three.js geometry, `lift` feet above the ground. */
function drapedGeometry(mesh: DrapedMesh, lift: number): BufferGeometry {
  const positions: number[] = [];
  for (let v = 0; v < mesh.positions.length; v += 3) positions.push(mesh.positions[v]!, mesh.positions[v + 2]! + lift, -mesh.positions[v + 1]!);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(mesh.indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** A polyline of plan points, laid on the ground (and along the slope between the points) `lift` feet above it. */
function groundedLine(q: Queries, points: Vec2[], lift: number): Vector3[] {
  const out: Vector3[] = [];
  points.forEach((point, i) => {
    const previous = points[i - 1];
    if (!previous) return void out.push(new Vector3(...toScene(point, q.groundHeight(point) + lift)));
    for (const sample of q.groundProfile(previous, point).slice(1)) out.push(new Vector3(...toScene(sample.at, sample.ground + lift)));
  });
  return out;
}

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
      <Fences />
      <FenceOpeningPreview />
      <FenceToolPreview />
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

/** Wood for a board fence, grey stone for a dry-stacked wall. Posts stand a little darker than the boards. */
const FENCE_LOOK = {
  board: { body: '#b38b5d', post: '#7d5c3b', thickness: 0.15, postSize: 0.4, postRise: 0.25, lift: 0.15, trim: 0.25 },
  stone: { body: '#8d8a84', post: '#6f6d68', thickness: 1.5, postSize: 1.9, postRise: 0.3, lift: -0.3, trim: 0 },
} as const;
/** How far a post sinks below the ground, so it stands on a slope without a gap under its uphill side. */
const POST_SINK = 0.3;

/**
 * A fence run as a band that follows the ground: its bottom `lift` above the
 * ground and its top `trim` below the fence's height (measured from the
 * ground), `thickness` wide, one slab per stretch of the ground profile.
 */
function railGeometry(rail: RailPoint[], from: Vec2, to: Vec2, thickness: number, lift: number, trim: number): BufferGeometry {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const half = { x: (-(to.y - from.y) / length) * (thickness / 2), y: ((to.x - from.x) / length) * (thickness / 2) };
  const corner = (point: RailPoint, side: 1 | -1, top: boolean): Vector3 =>
    new Vector3(...toScene({ x: point.at.x + half.x * side, y: point.at.y + half.y * side }, top ? point.top - trim : point.base + lift));
  const positions: number[] = [];
  const quad = (a: Vector3, b: Vector3, c: Vector3, d: Vector3) => positions.push(...a.toArray(), ...b.toArray(), ...c.toArray(), ...a.toArray(), ...c.toArray(), ...d.toArray());
  rail.forEach((point, i) => {
    const next = rail[i + 1];
    if (!next) return;
    quad(corner(point, 1, true), corner(next, 1, true), corner(next, -1, true), corner(point, -1, true));
    quad(corner(point, 1, false), corner(point, -1, false), corner(next, -1, false), corner(next, 1, false));
    quad(corner(point, 1, false), corner(next, 1, false), corner(next, 1, true), corner(point, 1, true));
    quad(corner(point, -1, false), corner(point, -1, true), corner(next, -1, true), corner(next, -1, false));
  });
  const first = rail[0]!;
  const last = rail[rail.length - 1]!;
  quad(corner(first, 1, false), corner(first, 1, true), corner(first, -1, true), corner(first, -1, false));
  quad(corner(last, 1, false), corner(last, -1, false), corner(last, -1, true), corner(last, 1, true));
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Every fence, standing on the terrain: a board panel or stone wall along
 * each run, following the ground, and a post at each post position, standing
 * straight up. Only clickable with the Select tool in Yard.
 */
function Fences() {
  const fences = useEditorQuery((q) => q.fences());
  const selected = useEditorQuery((q) => {
    const selection = q.selection();
    return selection?.kind === 'fence' || selection?.kind === 'fenceOpening' ? selection : null;
  });
  const selecting = useEditorQuery((q) => q.mode() === 'yard' && q.activeTool() === 'select');
  return (
    <group>
      {fences.map((fence) => (
        <FenceMesh
          key={fence.fenceId}
          fence={fence}
          selectedSegment={selected?.kind === 'fence' && selected.id === fence.fenceId ? selected.segment.index : null}
          selectedOpening={selected?.kind === 'fenceOpening' ? selected.id : null}
          selecting={selecting}
        />
      ))}
    </group>
  );
}

function FenceMesh({
  fence,
  selectedSegment,
  selectedOpening,
  selecting,
}: {
  fence: FenceView;
  selectedSegment: number | null;
  selectedOpening: string | null;
  selecting: boolean;
}) {
  const look = FENCE_LOOK[fence.style];
  const selectedLook = (on: boolean) => ({ emissive: on ? SELECTED_TINT : '#000000', emissiveIntensity: on ? 0.4 : 0 });
  // The panel or wall stops at each gate and gap, so it is laid on the ground in the runs between them.
  const bands = useMemo(
    () =>
      fence.segments.map((segment) =>
        segment.runs.map((run) => railGeometry(run.rail, run.from, run.to, look.thickness, look.lift, look.trim)),
      ),
    [fence, look],
  );
  // Where each post stands, matched to the fence point it is on (if any) so it can be grabbed.
  const pointIndex = (post: { x: number; y: number }) => fence.points.findIndex((p) => p.x === post.x && p.y === post.y);
  return (
    <group>
      {fence.segments.flatMap((segment, i) =>
        segment.runs.map((_, j) => (
          <mesh
            key={`${segment.index}-${j}`}
            geometry={bands[i]![j]}
            castShadow
            receiveShadow
            onClick={selecting ? pickOnClick(() => ({ kind: 'fence', fenceId: fence.fenceId, segment: segment.index })) : undefined}
          >
            <meshStandardMaterial color={look.body} roughness={fence.style === 'stone' ? 1 : 0.8} side={DoubleSide} {...selectedLook(selectedSegment === segment.index)} />
          </mesh>
        )),
      )}
      {fence.openings.map((opening) => (
        <FenceOpeningMesh key={opening.openingId} opening={opening} selected={selectedOpening === opening.openingId} selecting={selecting} />
      ))}
      {fence.standingPosts.map((post, i) => {
        const index = pointIndex(post.at);
        const height = post.top - post.base + look.postRise + POST_SINK;
        return (
          <mesh
            key={i}
            position={toScene(post.at, post.base - POST_SINK + height / 2)}
            castShadow
            onPointerDown={selecting && index >= 0 ? grabPoint(fence.fenceId, index) : undefined}
            onClick={selecting && index >= 0 ? pickOnClick(() => ({ kind: 'fencePoint', fenceId: fence.fenceId, index })) : undefined}
          >
            <boxGeometry args={[look.postSize, height, look.postSize]} />
            <meshStandardMaterial color={look.post} roughness={0.9} />
          </mesh>
        );
      })}
    </group>
  );
}

const GATE_LEAF = '#d9c3a0';
const GAP_GROUND = '#b9b09c';
const GATE_GHOST = '#3d8bfd';

/** The rail's height above the ground at `distance` along the segment, between its samples. */
function groundAt(rail: RailPoint[], distance: number): number {
  for (let i = 0; i + 1 < rail.length; i++) {
    const a = rail[i]!;
    const b = rail[i + 1]!;
    if (distance <= b.distance + 1e-9) return a.base + ((b.base - a.base) * (distance - a.distance)) / Math.max(1e-9, b.distance - a.distance);
  }
  return rail[rail.length - 1]?.base ?? 0;
}

/**
 * A gate: a band hung between the posts at the opening's edges, laid on the
 * ground like the fence beside it, with a bar down the middle of a double
 * gate. A gap has nothing in it, so a strip of trodden ground marks it, which
 * is also what is clicked to select it.
 */
function FenceOpeningMesh({
  opening,
  selected,
  selecting,
  ghost = false,
}: {
  opening: FenceOpeningView;
  selected: boolean;
  selecting: boolean;
  ghost?: boolean;
}) {
  const gate = opening.kind === 'gate';
  const geometry = useMemo(() => {
    const [from, to] = opening.edges;
    return gate
      ? railGeometry(opening.rail, from, to, 0.12, FENCE_LOOK.board.lift, FENCE_LOOK.board.trim)
      : railGeometry(opening.rail, from, to, 1.2, -0.05, opening.height - 0.05);
  }, [opening, gate]);
  const color = ghost ? GATE_GHOST : gate ? GATE_LEAF : GAP_GROUND;
  const emphasis = { emissive: selected ? SELECTED_TINT : '#000000', emissiveIntensity: selected ? 0.4 : 0 };
  const handlers =
    selecting && !ghost
      ? {
          onPointerDown: grabOpening(opening.fenceId, opening.openingId),
          onClick: pickOnClick(() => ({ kind: 'fenceOpening', fenceId: opening.fenceId, openingId: opening.openingId })),
        }
      : {};
  const half = opening.rail[0] ? opening.rail[0].distance + opening.width / 2 : 0;
  const base = groundAt(opening.rail, half);
  return (
    <group>
      <mesh geometry={geometry} castShadow receiveShadow {...handlers}>
        <meshStandardMaterial color={color} roughness={0.9} side={DoubleSide} transparent={ghost} opacity={ghost ? 0.55 : 1} {...emphasis} />
      </mesh>
      {gate && opening.double && (
        <mesh position={toScene(opening.center, base + (opening.height - 0.25) / 2 + 0.1)} rotation={[0, sceneYaw(opening.angle), 0]} {...handlers}>
          <boxGeometry args={[0.08, opening.height - 0.25, 0.16]} />
          <meshStandardMaterial color={ghost ? GATE_GHOST : '#7d5c3b'} roughness={0.9} />
        </mesh>
      )}
    </group>
  );
}

/** Where the gate or gap being carried from the Yard tab would land on a fence. */
function FenceOpeningPreview() {
  const preview = useEditorQuery((q) => q.fenceOpeningPreview());
  if (!preview) return null;
  return <FenceOpeningMesh opening={preview} selected={false} selecting={false} ghost />;
}

/** Starts dragging a gate or gap with a plain left press on it; other presses are left to the camera. */
function grabOpening(fenceId: string, openingId: string) {
  return (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0 || e.altKey || e.shiftKey || e.metaKey || e.ctrlKey) return;
    e.stopPropagation();
    toolEvent({ type: 'pointerDown', point: fromScene(e.point), target: { kind: 'fenceOpening', fenceId, openingId } });
  };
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
  const line = useEditorQuery(
    (q) => {
      const p = q.fenceToolPreview();
      return p ? new BufferGeometry().setFromPoints(groundedLine(q, [...p.points, p.cursor], 0.6)) : null;
    },
    [],
  );
  const heights = useEditorQuery((q) => q.fenceToolPreview()?.points.map((point) => q.groundHeight(point)) ?? []);
  const labelHeight = useEditorQuery((q) => {
    const p = q.fenceToolPreview();
    return p ? q.groundHeight({ x: (p.points[p.points.length - 1]!.x + p.cursor.x) / 2, y: (p.points[p.points.length - 1]!.y + p.cursor.y) / 2 }) : 0;
  });
  if (!preview || !line) return null;
  const last = preview.points[preview.points.length - 1]!;
  const middle = { x: (last.x + preview.cursor.x) / 2, y: (last.y + preview.cursor.y) / 2 };
  return (
    <group>
      <line>
        <primitive object={line} attach="geometry" />
        <lineBasicMaterial color="#3d8bfd" />
      </line>
      {preview.points.map((point, i) => (
        <mesh key={i} position={toScene(point, (heights[i] ?? 0) + 0.65)}>
          <sphereGeometry args={[i === 0 && preview.points.length >= 3 ? 0.6 : 0.35, 12, 8]} />
          <meshBasicMaterial color={i === 0 && preview.closes ? '#ffffff' : '#3d8bfd'} />
        </mesh>
      ))}
      <Html position={toScene(middle, labelHeight + 0.8)} center className="size-label">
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
  // The surface is laid on the terrain: its draped mesh, a hair above the ground, each layer a hair above the last.
  const height = SURFACE_HEIGHT + surface.layer * LAYER_STEP;
  const geometry = useMemo(() => drapedGeometry(surface.mesh, height), [surface.mesh, height]);
  const swatch = swatchById(surface.material);
  const labelGround = useEditorQuery((q) => q.groundHeight(surface.center), [surface.center]);
  return (
    <group>
      <mesh
        geometry={geometry}
        receiveShadow
        onPointerDown={selecting ? grab(surface.surfaceId) : undefined}
        onClick={selecting ? pickOnClick(() => ({ kind: 'surface', surfaceId: surface.surfaceId })) : undefined}
      >
        <meshStandardMaterial
          color={swatch?.color ?? '#999999'}
          roughness={swatch?.roughness ?? 1}
          emissive={selected ? SELECTED_TINT : '#000000'}
          emissiveIntensity={selected ? 0.35 : 0}
        />
      </mesh>
      <Html position={toScene(surface.center, labelGround + height + 0.3)} center className="room-label">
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

/** The outline turned counterclockwise if it was drawn clockwise, the way the ground is laid over it. */
function counterclockwise(outline: Vec2[]): Vec2[] {
  const area = outline.reduce((sum, p, i) => sum + (p.x * outline[(i + 1) % outline.length]!.y - outline[(i + 1) % outline.length]!.x * p.y), 0);
  return area < 0 ? [...outline].reverse() : outline;
}

/** A translucent fill laid on the ground over an outline, for the surface being drawn. */
function PreviewFill({ outline }: { outline: Vec2[] }) {
  const mesh = useEditorQuery((q) => (outline.length >= 3 ? q.drape(counterclockwise(outline)) : null), [outline]);
  const geometry = useMemo(() => (mesh ? drapedGeometry(mesh, PREVIEW_LIFT) : null), [mesh]);
  if (!geometry) return null;
  return (
    <mesh geometry={geometry}>
      <meshBasicMaterial color="#3d8bfd" transparent opacity={0.3} depthWrite={false} side={DoubleSide} />
    </mesh>
  );
}

/** Dots on the ground at the corners placed so far. */
function PreviewDots({ points, radius, firstWhite = false }: { points: Vec2[]; radius: (index: number) => number; firstWhite?: boolean }) {
  const heights = useEditorQuery((q) => points.map((point) => q.groundHeight(point)), [points]);
  return (
    <>
      {points.map((corner, i) => (
        <mesh key={i} position={toScene(corner, (heights[i] ?? 0) + 0.65)}>
          <sphereGeometry args={[radius(i), 12, 8]} />
          <meshBasicMaterial color={i === 0 && firstWhite ? '#ffffff' : '#3d8bfd'} />
        </mesh>
      ))}
    </>
  );
}

/** The rectangle, or the shape so far, with its size and area, shown while drawing a surface. */
function SurfaceToolPreview() {
  const preview = useEditorQuery((q) => q.surfaceToolPreview());
  if (!preview) return null;
  if (preview.kind === 'shape') return <ShapePreview preview={preview} />;
  if (preview.kind === 'path') return <PathPreview preview={preview} />;
  const { from, to } = preview;
  const center = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const outline = [from, { x: to.x, y: from.y }, to, { x: from.x, y: to.y }];
  return (
    <group>
      <PreviewFill outline={outline} />
      <PreviewLabel at={center} label={preview.label} />
    </group>
  );
}

/** A size label hovering over the ground at a plan point. */
function PreviewLabel({ at, label }: { at: Vec2; label: string }) {
  const ground = useEditorQuery((q) => q.groundHeight(at), [at]);
  return (
    <Html position={toScene(at, ground + 0.8)} center className="size-label">
      {label}
    </Html>
  );
}

/** A path being clicked out: the ground it would cover, its centerline points, and the last stretch and the area so far. */
function PathPreview({ preview }: { preview: Extract<SurfaceToolPreviewData, { kind: 'path' }> }) {
  const label = { x: (preview.corners[preview.corners.length - 1]!.x + preview.cursor.x) / 2, y: (preview.corners[preview.corners.length - 1]!.y + preview.cursor.y) / 2 };
  return (
    <group>
      <PreviewFill outline={preview.outline} />
      <PreviewDots points={preview.corners} radius={() => 0.35} />
      <PreviewLabel at={label} label={preview.label} />
    </group>
  );
}

/** A shape being clicked out: its filled outline so far, the line to the pointer, and a dot on each corner. */
function ShapePreview({ preview }: { preview: Extract<SurfaceToolPreviewData, { kind: 'shape' }> }) {
  const points = useMemo(() => [...preview.corners, preview.cursor], [preview]);
  const line = useEditorQuery((q) => new BufferGeometry().setFromPoints(groundedLine(q, points, 0.6)), [points]);
  return (
    <group>
      <PreviewFill outline={points} />
      <line>
        <primitive object={line} attach="geometry" />
        <lineBasicMaterial color="#3d8bfd" />
      </line>
      <PreviewDots points={preview.corners} firstWhite radius={(i) => (i === 0 && preview.corners.length >= 3 ? 0.6 : 0.35)} />
      <PreviewLabel at={fillCenter(points)} label={preview.label} />
    </group>
  );
}

const fillCenter = (points: { x: number; y: number }[]) => ({
  x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
  y: points.reduce((sum, p) => sum + p.y, 0) / points.length,
});
