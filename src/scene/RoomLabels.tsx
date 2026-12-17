import { Html } from '@react-three/drei';
import { useEditorQuery } from '../store';
import { toScene } from './coords';

export function RoomLabels() {
  const labels = useEditorQuery((q) => q.roomLabels());
  return (
    <group>
      {labels.map((label) => (
        <Html key={label.roomId} position={toScene(label.position, 0.1)} center className="room-label">
          {label.text}
        </Html>
      ))}
    </group>
  );
}
