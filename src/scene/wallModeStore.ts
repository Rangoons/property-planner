import { create } from 'zustand';
import { DEFAULT_WALL_MODE, type WallMode } from '../core/walls';

// Like the camera, the wall mode is view state: not saved and not undone.
export const useWallModeStore = create<{ mode: WallMode }>(() => ({ mode: DEFAULT_WALL_MODE }));

export function setWallMode(mode: WallMode): void {
  useWallModeStore.setState({ mode });
}

export function useWallMode(): WallMode {
  return useWallModeStore((state) => state.mode);
}
