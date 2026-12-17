import type { FenceOpeningEntry } from '../core/fences';

const VIEW = 48;
const MARGIN = 4;
const WOOD = '#b38b5d';
const POST = '#7d5c3b';
const STONE = '#8d8a84';
const STONE_EDGE = '#55606a';
const LEAF = '#d9c3a0';

/**
 * A gate or gap seen from the front, in a bit of its fence: a board fence
 * with one or two gate leaves between posts, or a stone wall with a gap.
 */
export function FenceOpeningThumbnail({ entry }: { entry: FenceOpeningEntry }) {
  // Scale the opening to the picture, with a stretch of fence either side.
  const scale = (VIEW - MARGIN * 2) / (entry.width + 3);
  const w = entry.width * scale;
  const x = VIEW / 2 - w / 2;
  const floor = 38;
  const height = (entry.fence === 'board' ? 4 : 3) * scale;
  const top = floor - height;
  if (entry.fence === 'stone') {
    const stoneWidth = (VIEW - MARGIN * 2 - w) / 2;
    return (
      <svg viewBox={`0 0 ${VIEW} ${VIEW}`} aria-hidden="true">
        <rect x={MARGIN} y={top} width={stoneWidth} height={height} rx="2" fill={STONE} stroke={STONE_EDGE} strokeWidth="1.5" />
        <rect x={x + w} y={top} width={stoneWidth} height={height} rx="2" fill={STONE} stroke={STONE_EDGE} strokeWidth="1.5" />
        <line x1={x} y1={floor} x2={x + w} y2={floor} stroke={STONE_EDGE} strokeWidth="1" strokeDasharray="2 2" />
      </svg>
    );
  }
  const leaves = entry.double ? 2 : 1;
  return (
    <svg viewBox={`0 0 ${VIEW} ${VIEW}`} aria-hidden="true">
      <line x1={MARGIN} y1={top + height * 0.3} x2={x} y2={top + height * 0.3} stroke={WOOD} strokeWidth="3" />
      <line x1={MARGIN} y1={top + height * 0.75} x2={x} y2={top + height * 0.75} stroke={WOOD} strokeWidth="3" />
      <line x1={x + w} y1={top + height * 0.3} x2={VIEW - MARGIN} y2={top + height * 0.3} stroke={WOOD} strokeWidth="3" />
      <line x1={x + w} y1={top + height * 0.75} x2={VIEW - MARGIN} y2={top + height * 0.75} stroke={WOOD} strokeWidth="3" />
      {Array.from({ length: leaves }, (_, i) => (
        <rect key={i} x={x + (w * i) / leaves + 1} y={top + 2} width={w / leaves - 2} height={height - 2} fill={LEAF} stroke={WOOD} strokeWidth="1.5" />
      ))}
      {[x, x + w].map((px) => (
        <line key={px} x1={px} y1={top - 3} x2={px} y2={floor} stroke={POST} strokeWidth="4" />
      ))}
    </svg>
  );
}
