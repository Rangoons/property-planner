import type { CatalogEntry } from '../core/catalog';
import { defaultOptions } from '../core/catalog';
import { modelParts, partColor } from '../scene/furnitureModels';

const VIEW = 48;
const MARGIN = 4;

/**
 * A catalog item drawn from the same parts as its 3D model: seen from
 * above with its front at the bottom, or for kitchen cabinets and
 * appliances, from the front, where their doors show. Sinks are seen from above.
 */
export function ItemThumbnail({ entry }: { entry: CatalogEntry }) {
  const front = (entry.category === 'kitchen' || entry.category === 'appliance') && !entry.sink;
  const { width, depth, height } = entry.defaultSize;
  // The picture's across (u) and up (v) sizes, in feet.
  const [uSize, vSize] = front ? [width, height] : [width, depth];
  const scale = (VIEW - MARGIN * 2) / Math.max(uSize, vSize);
  const options = defaultOptions(entry);
  // From above, lower parts first so tops are drawn over them; from the front, back parts first.
  const parts = [...modelParts(entry.id, entry.defaultSize)].sort((a, b) =>
    front ? b.y[0] - a.y[0] : a.z[1] - b.z[1],
  );
  return (
    <svg viewBox={`0 0 ${VIEW} ${VIEW}`} aria-hidden="true">
      {parts.map((part, i) => {
        const v = front ? part.z.map((z) => z - 0.5) : part.y;
        const w = (part.x[1] - part.x[0]) * uSize * scale;
        const h = (v[1]! - v[0]!) * vSize * scale;
        const cx = VIEW / 2 + ((part.x[0] + part.x[1]) / 2) * uSize * scale;
        // The back (+y), or the top, at the top of the picture.
        const cy = VIEW / 2 - ((v[0]! + v[1]!) / 2) * vSize * scale;
        const fill = partColor(entry.id, options, part.material);
        const common = { fill, stroke: '#55606a', strokeWidth: 0.75 };
        return part.shape === 'cylinder' ? (
          <ellipse key={i} cx={cx} cy={cy} rx={w / 2} ry={h / 2} {...common} />
        ) : (
          <rect key={i} x={cx - w / 2} y={cy - h / 2} width={w} height={h} rx={0.5} {...common} />
        );
      })}
    </svg>
  );
}
