import type { CSSProperties } from 'react';
import { swatchSetOf, type Swatch, type SwatchSet } from '../core/swatches';
import { textureUrl } from '../scene/swatchTextures';
import { pickSwatch, setJustThisWall, useEditorQuery } from '../store';

/** How a swatch chip looks: its color, or its texture tinted by its color. */
function chipStyle(swatch: Swatch): CSSProperties {
  if (!swatch.texture) return { backgroundColor: swatch.color };
  return {
    backgroundColor: swatch.color,
    backgroundImage: `url(${textureUrl(swatch.texture)})`,
    backgroundSize: 'cover',
    backgroundBlendMode: 'multiply',
  };
}

/** A grid of named swatches, grouped, with no color wheel (SPEC.md §4.5). */
export function SwatchPicker({ set, also }: { set: SwatchSet; also?: SwatchSet }) {
  const picked = useEditorQuery((q) => q.pickedSwatch());
  const justThisWall = useEditorQuery((q) => q.justThisWall());
  // Decking is picked under Floors, so the tool and the set can differ.
  const pickedSet = picked ? swatchSetOf(picked) : null;
  const active = pickedSet && (pickedSet === set || pickedSet === also) ? picked : null;
  // A second set, such as decking under Floors, follows the first with its groups named for it.
  const groups = [...set.groups, ...(also ? also.groups.map((g) => ({ ...g, name: `${also.name} (decks only): ${g.name}` })) : [])];

  return (
    <div className="swatch-picker">
      {(set.id === 'paint' || set.id === 'siding' || set.id === 'backsplash') && (
        <label className="swatch-option" title="Or hold Shift while you click a wall">
          <input type="checkbox" checked={justThisWall} onChange={(e) => setJustThisWall(e.target.checked)} />
          Just this wall
        </label>
      )}
      {groups.map((group) => (
        <section key={group.name} className="swatch-group" aria-label={group.name}>
          <h3>{group.name}</h3>
          <div className="swatch-grid">
            {group.swatches.map((swatch) => (
              <button
                key={swatch.id}
                type="button"
                className={`swatch${active === swatch.id ? ' active' : ''}`}
                aria-pressed={active === swatch.id}
                onClick={() => pickSwatch(swatch.id)}
              >
                <span className="swatch-chip" style={chipStyle(swatch)} />
                <span className="swatch-name">{swatch.name}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
