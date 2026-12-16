import { Html } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { isDrawingTool, toolEvent, useEditorQuery } from '../store';
import { fromScene, sceneYaw, toScene } from './coords';

const GROUND_SIZE = 4000;

/** An invisible ground plane that turns pointer input into tool events. */
export function GroundInput() {
  const active = useEditorQuery((q) => isDrawingTool(q.activeTool()));
  if (!active) return null;

  const send = (type: 'pointerDown' | 'pointerMove' | 'pointerUp') => (e: ThreeEvent<PointerEvent>) => {
    if (type === 'pointerDown') {
      if (e.button !== 0) return;
      (e.target as Element | null)?.setPointerCapture?.(e.pointerId);
    }
    e.stopPropagation();
    toolEvent({ type, point: fromScene(e.point) });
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
