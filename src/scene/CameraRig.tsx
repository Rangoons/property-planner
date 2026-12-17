import { useFrame, useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { PerspectiveCamera, Vector3 } from 'three';
import { cameraPose, orbit, pan, readWheel, tick, zoomBy } from '../core/camera';
import { currentElevation, shortcutBlocked, isDraggingItem, isDraggingWall, isDrawingToolActive, usesShiftLock } from '../store';
import { cameraActions, updateCamera, useCameraStore } from './cameraStore';
import { toThree } from './coords';

/** Degrees the view turns or tilts per pixel of orbit drag. */
const ORBIT_DEG_PER_PX = 0.3;

/** Keys for the camera, as in The Sims. Cmd and Ctrl shortcuts are left alone. */
const KEY_ACTIONS: Record<string, () => void> = {
  ',': cameraActions.rotateLeft,
  q: cameraActions.rotateLeft,
  '.': cameraActions.rotateRight,
  e: cameraActions.rotateRight,
  '=': cameraActions.zoomIn,
  '+': cameraActions.zoomIn,
  '-': cameraActions.zoomOut,
  t: cameraActions.toggleTopView,
};

/**
 * Drives the scene camera from the camera store and turns trackpad, mouse
 * and keyboard input into camera changes. Must be inside the Canvas.
 */
export function CameraRig() {
  const camera = useThree((state) => state.camera);
  const element = useThree((state) => state.gl.domElement);

  useEffect(() => {
    let drag: { id: number; x: number; y: number; orbit: boolean } | null = null;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const gesture = readWheel({
        deltaX: event.deltaX,
        deltaY: event.deltaY,
        deltaMode: event.deltaMode,
        ctrlKey: event.ctrlKey,
        // Chrome still sends this; it's how a mouse wheel is told from a trackpad.
        wheelDeltaY: (event as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY ?? 0,
      });
      if (gesture.kind === 'zoom') updateCamera((c) => zoomBy(c, gesture.factor));
      else {
        const width = element.clientWidth || 1;
        updateCamera((c) => pan(c, gesture.rightPx / width, gesture.downPx / width));
      }
    };

    // A pinch anywhere on the page would otherwise zoom the whole page.
    const stopPageZoom = (event: WheelEvent) => {
      if (event.ctrlKey) event.preventDefault();
    };

    const onPointerDown = (event: PointerEvent) => {
      if (drag) return;
      const withModifier = event.altKey || event.shiftKey || event.metaKey || event.ctrlKey;
      // Shift alone belongs to the tool that locks to 45° steps with it.
      const shiftLock = usesShiftLock() && event.shiftKey && !event.altKey && !event.metaKey && !event.ctrlKey;
      // A plain left drag draws while a drawing tool (such as Room) is picked.
      if (event.button === 0 && (!withModifier || shiftLock) && (isDrawingToolActive() || isDraggingWall())) return;
      drag = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        orbit: event.button === 2 || (event.button === 0 && withModifier),
      };
      element.setPointerCapture(event.pointerId);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.id) return;
      // A press on an item drags the item, not the view; a press on the
      // selected wall drags the wall, whichever listener heard it first.
      if (isDraggingItem() || (!drag.orbit && isDraggingWall())) {
        drag = null;
        return;
      }
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      drag.x = event.clientX;
      drag.y = event.clientY;
      if (drag.orbit) {
        updateCamera((c) => orbit(c, -dx * ORBIT_DEG_PER_PX, dy * ORBIT_DEG_PER_PX));
      } else {
        const width = element.clientWidth || 1;
        updateCamera((c) => pan(c, dx / width, dy / width));
      }
    };

    const onPointerUp = (event: PointerEvent) => {
      if (drag?.id === event.pointerId) drag = null;
    };

    const onContextMenu = (event: Event) => event.preventDefault();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (shortcutBlocked(event)) return;
      const action = KEY_ACTIONS[event.key.toLowerCase()];
      if (!action) return;
      event.preventDefault();
      action();
    };

    element.addEventListener('wheel', onWheel, { passive: false });
    element.addEventListener('pointerdown', onPointerDown);
    element.addEventListener('pointermove', onPointerMove);
    element.addEventListener('pointerup', onPointerUp);
    element.addEventListener('pointercancel', onPointerUp);
    element.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('wheel', stopPageZoom, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    return () => {
      element.removeEventListener('wheel', onWheel);
      element.removeEventListener('pointerdown', onPointerDown);
      element.removeEventListener('pointermove', onPointerMove);
      element.removeEventListener('pointerup', onPointerUp);
      element.removeEventListener('pointercancel', onPointerUp);
      element.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('wheel', stopPageZoom);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [element]);

  useFrame((state, seconds) => {
    updateCamera((c) => tick(c, seconds));
    const view = useCameraStore.getState().camera.current;
    const fovDeg = camera instanceof PerspectiveCamera ? camera.fov : 45;
    const aspect = state.size.width / Math.max(1, state.size.height);
    const pose = cameraPose(view, { fovDeg, aspect });
    // The camera looks at the floor of the level being worked on.
    const lift = currentElevation();
    pose.eye.height += lift;
    pose.target.height += lift;
    toThree(pose.eye, camera.position);
    toThree(pose.up, camera.up);
    camera.lookAt(toThree(pose.target, lookAt));
  });

  return null;
}

const lookAt = new Vector3();
