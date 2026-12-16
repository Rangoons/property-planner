import type { ThreeEvent } from '@react-three/fiber';
import type { HitTarget } from '../core/editor';
import { toolEvent } from '../store';

/** Pointer travel, in pixels, beyond which a press is a camera drag rather than a click. */
const CLICK_SLOP_PX = 4;

/**
 * An onClick handler that sends the nearest object under the pointer to the
 * editor core as a hit target. Objects further back don't get the click.
 */
export function pickOnClick(target: (event: ThreeEvent<MouseEvent>) => HitTarget) {
  return (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.delta > CLICK_SLOP_PX) return;
    // Shift or Option paints just the clicked wall.
    const modifier = event.nativeEvent.shiftKey || event.nativeEvent.altKey;
    toolEvent({ type: 'click', target: target(event), ...(modifier ? { modifier } : {}) });
  };
}
