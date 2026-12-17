import { create } from 'zustand';
import {
  createCamera,
  isTopView,
  rotateStep,
  toggleTopView,
  zoomBy,
  type Camera,
} from '../core/camera';

// The camera is view state, not part of the project, so it lives outside the
// editor core's undo history. The pure camera logic is in core/camera.ts.
export const useCameraStore = create<{ camera: Camera }>(() => ({ camera: createCamera() }));

export function updateCamera(change: (camera: Camera) => Camera): void {
  const { camera } = useCameraStore.getState();
  const next = change(camera);
  if (next !== camera) useCameraStore.setState({ camera: next });
}

/** Zoom change for one press of a zoom button or key. */
const BUTTON_ZOOM = 1.5;

export const cameraActions = {
  // Turning right moves the scene as dragging right does, which lowers the yaw.
  rotateLeft: () => updateCamera((c) => rotateStep(c, 1)),
  rotateRight: () => updateCamera((c) => rotateStep(c, -1)),
  zoomIn: () => updateCamera((c) => zoomBy(c, 1 / BUTTON_ZOOM)),
  zoomOut: () => updateCamera((c) => zoomBy(c, BUTTON_ZOOM)),
  toggleTopView: () => updateCamera(toggleTopView),
};

export function useIsTopView(): boolean {
  return useCameraStore((state) => isTopView(state.camera));
}
