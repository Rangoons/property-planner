import type { ThreeEvent } from '@react-three/fiber';
import { Plane, Vector3 } from 'three';
import { catalogEntry } from '../core/catalog';
import type { ItemView } from '../core/items';
import type { Id } from '../core/model';
import { toolEvent, useEditorQuery } from '../store';
import { fromScene, sceneYaw, toScene } from './coords';
import { modelParts, partColor, partSurface, stairParts } from './furnitureModels';
import { pickOnClick } from './picking';

const SELECTED_TINT = '#3d8bfd';
/** The floor of the current level, where a grabbed item is dragged. */
const FLOOR = new Plane(new Vector3(0, 1, 0), 0);
const hit = new Vector3();

interface Props {
  levelId: Id;
  /** The level's floor height off the ground. */
  elevation: number;
  /** Only the current level's items can be clicked, selected and dragged. */
  current: boolean;
  opacity: number;
}

/** The placed items on a level, to click, drag and show selected. */
export function Items({ levelId, elevation, current, opacity }: Props) {
  const items = useEditorQuery((q) => q.items(levelId), [levelId]);
  const selection = useEditorQuery((q) => (current ? q.selection() : null), [current]);
  const selecting = useEditorQuery((q) => current && q.activeTool() === 'select', [current]);
  return (
    <group>
      {items.map((item) => (
        <group
          key={item.itemId}
          onPointerDown={selecting ? grab(item.itemId, elevation) : undefined}
          onClick={selecting ? pickOnClick(() => ({ kind: 'item', itemId: item.itemId })) : undefined}
        >
          <ItemModel
            item={item}
            opacity={opacity}
            selected={selection?.kind === 'item' && selection.id === item.itemId}
          />
        </group>
      ))}
    </group>
  );
}

/** Starts dragging an item with a plain left press; other presses are left to the camera. */
function grab(itemId: string, elevation: number) {
  return (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0 || e.altKey || e.shiftKey || e.metaKey || e.ctrlKey) return;
    e.stopPropagation();
    // Where the press lands on the floor, not on the item's top, so the item doesn't jump.
    FLOOR.constant = -elevation;
    const point = e.ray.intersectPlane(FLOOR, hit) ? fromScene(hit) : fromScene(e.point);
    toolEvent({ type: 'pointerDown', point, target: { kind: 'item', itemId } });
  };
}

/**
 * The catalog item being placed, following the pointer. A tree or raised bed
 * (`yard`) stands on the ground; anything else on the current level's floor.
 */
export function ItemPreview({ yard = false }: { yard?: boolean }) {
  const preview = useEditorQuery((q) => q.itemPreview(), []);
  if (!preview || (catalogEntry(preview.catalogId)?.category === 'yard') !== yard) return null;
  return <ItemModel item={preview} ghost />;
}

export function ItemModel({
  item,
  selected = false,
  ghost = false,
  opacity = 1,
}: {
  item: ItemView;
  selected?: boolean;
  ghost?: boolean;
  opacity?: number;
}) {
  const yaw = sceneYaw((item.rotationDeg * Math.PI) / 180);
  return (
    <group position={toScene(item.position, item.elevation)} rotation={[0, yaw, 0]}>
      {(item.stairs ? stairParts(item.stairs.risers) : modelParts(item.catalogId, item, item.cabinetLook, item.sink)).map((part, i) => {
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
        const surface = partSurface(part.material, item.cabinetLook, item.options);
        const partOpacity = (ghost ? 0.6 : opacity) * surface.opacity;
        return (
          <mesh
            key={i}
            position={toScene(center, bottom + height / 2)}
            scale={[width, height, depth]}
            castShadow={!ghost}
            receiveShadow
          >
            {part.shape === 'box' ? (
              <boxGeometry args={[1, 1, 1]} />
            ) : part.shape === 'sphere' ? (
              <sphereGeometry args={[0.5, 24, 16]} />
            ) : part.shape === 'cone' ? (
              <coneGeometry args={[0.5, 1, 24]} />
            ) : (
              <cylinderGeometry args={[0.5, 0.5, 1, 24]} />
            )}
            <meshStandardMaterial
              color={partColor(item.catalogId, item.options, part.material, item.cabinetLook)}
              emissive={selected ? SELECTED_TINT : '#000000'}
              emissiveIntensity={selected ? 0.35 : 0}
              roughness={surface.roughness}
              metalness={surface.metalness}
              transparent={partOpacity < 1}
              opacity={partOpacity}
            />
          </mesh>
        );
      })}
    </group>
  );
}
