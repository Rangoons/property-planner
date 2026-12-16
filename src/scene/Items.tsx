import type { ThreeEvent } from '@react-three/fiber';
import { Plane, Vector3 } from 'three';
import type { ItemView } from '../core/items';
import { toolEvent, useEditorQuery } from '../store';
import { fromScene, sceneYaw, toScene } from './coords';
import { modelParts, partColor } from './furnitureModels';
import { pickOnClick } from './picking';

const SELECTED_TINT = '#3d8bfd';
const GROUND = new Plane(new Vector3(0, 1, 0), 0);
const hit = new Vector3();

/** The placed items on the ground level, to click, drag and show selected. */
export function Items() {
  const items = useEditorQuery((q) => q.items());
  const selection = useEditorQuery((q) => q.selection());
  const selecting = useEditorQuery((q) => q.activeTool() === 'select');
  return (
    <group>
      {items.map((item) => (
        <group
          key={item.itemId}
          onPointerDown={selecting ? grab(item.itemId) : undefined}
          onClick={selecting ? pickOnClick(() => ({ kind: 'item', itemId: item.itemId })) : undefined}
        >
          <ItemModel item={item} selected={selection?.kind === 'item' && selection.id === item.itemId} />
        </group>
      ))}
    </group>
  );
}

/** Starts dragging an item with a plain left press; other presses are left to the camera. */
function grab(itemId: string) {
  return (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0 || e.altKey || e.shiftKey || e.metaKey || e.ctrlKey) return;
    e.stopPropagation();
    // Where the press lands on the floor, not on the item's top, so the item doesn't jump.
    const point = e.ray.intersectPlane(GROUND, hit) ? fromScene(hit) : fromScene(e.point);
    toolEvent({ type: 'pointerDown', point, target: { kind: 'item', itemId } });
  };
}

/** The catalog item being placed, following the pointer. */
export function ItemPreview() {
  const preview = useEditorQuery((q) => q.itemPreview());
  if (!preview) return null;
  return <ItemModel item={preview} ghost />;
}

function ItemModel({ item, selected = false, ghost = false }: { item: ItemView; selected?: boolean; ghost?: boolean }) {
  const yaw = sceneYaw((item.rotationDeg * Math.PI) / 180);
  return (
    <group position={toScene(item.position, item.elevation)} rotation={[0, yaw, 0]}>
      {modelParts(item.catalogId, item).map((part, i) => {
        const width = (part.x[1] - part.x[0]) * item.width;
        const depth = (part.y[1] - part.y[0]) * item.depth;
        // Rugs and other thin parts still need a little thickness to draw.
        const height = Math.max((part.z[1] - part.z[0]) * item.height, 0.01);
        const center = {
          x: ((part.x[0] + part.x[1]) / 2) * item.width,
          y: ((part.y[0] + part.y[1]) / 2) * item.depth,
        };
        // Lift flat parts a hair off the floor so they don't flicker against it.
        const bottom = part.z[0] * item.height + 0.015;
        return (
          <mesh
            key={i}
            position={toScene(center, bottom + height / 2)}
            scale={[width, height, depth]}
            castShadow={!ghost}
            receiveShadow
          >
            {part.shape === 'box' ? <boxGeometry args={[1, 1, 1]} /> : <cylinderGeometry args={[0.5, 0.5, 1, 24]} />}
            <meshStandardMaterial
              color={partColor(item.catalogId, item.options, part.material)}
              emissive={selected ? SELECTED_TINT : '#000000'}
              emissiveIntensity={selected ? 0.35 : 0}
              roughness={0.8}
              transparent={ghost}
              opacity={ghost ? 0.6 : 1}
            />
          </mesh>
        );
      })}
    </group>
  );
}
