import { Html } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import type { Vec2 } from '../core/model';
import { isDraggingItem, isDrawingTool, isMovingOpening, toolEvent, useEditorQuery } from '../store';
import { fromScene, sceneYaw, toScene } from './coords';

const GROUND_SIZE = 4000;

/**
 * An invisible ground plane that turns pointer input into tool events,
 * while a tool is drawing or placing, or an item is being dragged. The house
 * tools read it at the current level's floor; the yard tools (`yard`, which
 * include placing and dragging trees and beds) at the ground, since the yard belongs to the plan rather than to a level.
 */
export function GroundInput({ yard = false }: { yard?: boolean }) {
  const active = useEditorQuery(
    (q) =>
      yard
        ? q.activeTool() === 'surface' ||
          q.activeTool() === 'fence' ||
          q.activeTool() === 'terrain' ||
          q.isDraggingSurface() ||
          q.isDraggingFence() ||
          q.isPlacingYardItem() ||
          q.isPlacingFenceOpening() ||
          q.isDraggingYardItem()
        : (isDrawingTool(q.activeTool()) &&
            q.activeTool() !== 'surface' &&
            q.activeTool() !== 'fence' &&
            q.activeTool() !== 'terrain' &&
            !q.isPlacingYardItem() &&
            !q.isPlacingFenceOpening()) ||
          (q.isDraggingItem() && !q.isDraggingSurface() && !q.isDraggingFence() && !q.isDraggingYardItem()),
    [yard],
  );
  const lastPoint = useRef<Vec2 | null>(null);

  // An item drag released off the plan (over a panel, say) still ends where the item last was.
  useEffect(() => {
    if (!active) return;
    lastPoint.current = null;
    const onPointerUp = () => {
      if (isDraggingItem() && lastPoint.current) toolEvent({ type: 'pointerUp', point: lastPoint.current });
    };
    window.addEventListener('pointerup', onPointerUp);
    return () => window.removeEventListener('pointerup', onPointerUp);
  }, [active]);

  if (!active) return null;

  const send = (type: 'pointerDown' | 'pointerMove' | 'pointerUp') => (e: ThreeEvent<PointerEvent>) => {
    if (type === 'pointerDown') {
      if (e.button !== 0) return;
      (e.target as Element | null)?.setPointerCapture?.(e.pointerId);
    }
    e.stopPropagation();
    // A door or window goes where the pointer meets a wall, not on the ground behind it;
    // the terrain brush where it meets the hill the user sees, not the flat ground behind.
    const nearest = isMovingOpening() ? e.intersections[0]?.point : e.intersections.find((hit) => hit.object.userData.terrain)?.point;
    const point = fromScene(nearest ?? e.point);
    lastPoint.current = point;
    // Shift locks a surface's or fence's edges to 45° steps.
    toolEvent({ type, point, ...(e.shiftKey ? { shift: true } : {}) });
  };

  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, 0.001, 0]}
      onPointerDown={send('pointerDown')}
      onPointerMove={send('pointerMove')}
      onPointerUp={send('pointerUp')}
    >
      <planeGeometry args={[GROUND_SIZE, GROUND_SIZE]} />
      <meshBasicMaterial visible={false} />
    </mesh>
  );
}

/** The rectangle and size label shown while dragging out a room. */
export function RoomToolPreview() {
  const preview = useEditorQuery((q) => q.roomToolPreview());
  if (!preview) return null;
  const { from, to } = preview;
  const center = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const width = Math.max(Math.abs(to.x - from.x), 0.05);
  const length = Math.max(Math.abs(to.y - from.y), 0.05);
  return (
    <group>
      <mesh position={toScene(center, 0.02)} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[width, length]} />
        <meshBasicMaterial color="#3d8bfd" transparent opacity={0.25} depthWrite={false} />
      </mesh>
      <Html position={toScene(center, 0.5)} center className="size-label">
        {preview.label}
      </Html>
    </group>
  );
}

/** The rectangle and size label shown while dragging out a deck. */
export function DeckToolPreview() {
  const preview = useEditorQuery((q) => q.deckToolPreview());
  if (!preview) return null;
  const { from, to } = preview;
  const center = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const width = Math.max(Math.abs(to.x - from.x), 0.05);
  const length = Math.max(Math.abs(to.y - from.y), 0.05);
  return (
    <group>
      <mesh position={toScene(center, 0.02)} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[width, length]} />
        <meshBasicMaterial color="#b9824f" transparent opacity={0.45} depthWrite={false} />
      </mesh>
      <Html position={toScene(center, 0.5)} center className="size-label">
        {preview.label}
      </Html>
    </group>
  );
}

/** The wall and length label shown while dragging out a wall. */
export function WallToolPreview() {
  const preview = useEditorQuery((q) => q.wallToolPreview());
  if (!preview) return null;
  const { from, to } = preview;
  const center = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  return (
    <group>
      <mesh position={toScene(center, 0.02)} rotation={[-Math.PI / 2, 0, sceneYaw(angle)]}>
        <planeGeometry args={[Math.max(preview.length, 0.05), 0.5]} />
        <meshBasicMaterial color="#3d8bfd" transparent opacity={0.5} depthWrite={false} />
      </mesh>
      <Html position={toScene(center, 0.5)} center className="size-label">
        {preview.label}
      </Html>
    </group>
  );
}
