import { create } from 'zustand';

// Whether the levels below the current one are drawn faded. View state, like
// the wall mode: not saved and not undone.
const useLevelFadeStore = create<{ fade: boolean }>(() => ({ fade: true }));

export function setFadeLowerLevels(fade: boolean): void {
  useLevelFadeStore.setState({ fade });
}

export function useFadeLowerLevels(): boolean {
  return useLevelFadeStore((state) => state.fade);
}
