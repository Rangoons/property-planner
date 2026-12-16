import type { CatalogEntry } from '../core/catalog';
import { defaultOptions } from '../core/catalog';
import { modelParts, partColor } from '../scene/furnitureModels';

const VIEW = 48;
const MARGIN = 4;

/** A catalog item seen from above, front at the bottom, drawn from the same parts as its 3D model. */
export function ItemThumbnail({ entry }: { entry: CatalogEntry }) {
  const { width, depth } = entry.defaultSize;
  const scale = (VIEW - MARGIN * 2) / Math.max(width, depth);
  const options = defaultOptions(entry);
  // Lower parts first, so tops are drawn over them.
  const parts = [...modelParts(entry.id)].sort((a, b) => a.z[1] - b.z[1]);
  return (
    <svg viewBox={`0 0 ${VIEW} ${VIEW}`} aria-hidden="true">
      {parts.map((part, i) => {
        const w = (part.x[1] - part.x[0]) * width * scale;
        const h = (part.y[1] - part.y[0]) * depth * scale;
        const cx = VIEW / 2 + ((part.x[0] + part.x[1]) / 2) * width * scale;
        // The back (+y) at the top of the picture.
        const cy = VIEW / 2 - ((part.y[0] + part.y[1]) / 2) * depth * scale;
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
