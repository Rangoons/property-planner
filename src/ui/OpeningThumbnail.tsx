import type { OpeningEntry } from '../core/catalog';

const VIEW = 48;
const MARGIN = 4;
const WALL = '#d9d4ca';
const FRAME = '#55606a';
const GLASS = '#a9cbe0';
const PANEL = '#f2efe8';

/** A door, window or opening seen from the front, in a bit of wall, to scale. */
export function OpeningThumbnail({ entry }: { entry: OpeningEntry }) {
  const { width, height, sillHeight } = entry.defaultSize;
  const wallHeight = 8;
  const scale = (VIEW - MARGIN * 2) / Math.max(width + 1, wallHeight);
  const w = width * scale;
  const h = height * scale;
  const x = VIEW / 2 - w / 2;
  const floor = VIEW / 2 + (wallHeight * scale) / 2;
  const y = floor - (sillHeight + height) * scale;
  const fill = entry.glass ? GLASS : entry.look === 'none' ? '#ffffff' : PANEL;
  const panes = entry.look === 'double-panel' || entry.look === 'sliding-glass' ? 2 : entry.panes;
  return (
    <svg viewBox={`0 0 ${VIEW} ${VIEW}`} aria-hidden="true">
      <rect x={MARGIN} y={floor - wallHeight * scale} width={VIEW - MARGIN * 2} height={wallHeight * scale} fill={WALL} />
      <rect x={x} y={y} width={w} height={h} fill={fill} stroke={FRAME} strokeWidth={1.5} />
      {Array.from({ length: panes - 1 }, (_, i) => (
        <line key={i} x1={x + (w * (i + 1)) / panes} y1={y} x2={x + (w * (i + 1)) / panes} y2={y + h} stroke={FRAME} strokeWidth={1} />
      ))}
      {entry.look === 'panel' && <circle cx={x + w - 3} cy={y + h * 0.55} r={1.2} fill={FRAME} />}
      {entry.look === 'barn' && <line x1={x - 3} y1={y - 2} x2={x + w + 3} y2={y - 2} stroke={FRAME} strokeWidth={1.5} />}
    </svg>
  );
}
