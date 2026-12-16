import { useState, type ReactNode } from 'react';
import { catalogCategory, type CatalogCategory } from '../core/catalog';
import type { ToolName } from '../core/editor';
import { FLOORS, PAINT, type SwatchSet } from '../core/swatches';
import { pickItem, selectTool, useEditorQuery } from '../store';
import { ItemThumbnail } from './ItemThumbnail';
import { SwatchPicker } from './SwatchPicker';

type Mode = 'build' | 'decorate';

type DecorateCategory = 'paint' | 'floor' | CatalogCategory;

/** The Decorate catalog's categories. Siding comes later. */
const DECORATE_CATEGORIES: readonly { id: DecorateCategory; name: string }[] = [
  { id: 'paint', name: PAINT.name },
  { id: 'floor', name: FLOORS.name },
  { id: 'kitchen', name: 'Kitchen' },
  { id: 'furniture', name: 'Furniture' },
];

const SWATCH_SETS: Record<'paint' | 'floor', SwatchSet> = { paint: PAINT, floor: FLOORS };

const isSwatchCategory = (category: DecorateCategory): category is 'paint' | 'floor' => category in SWATCH_SETS;

const BUILD_TOOLS: { tool: ToolName; label: string; icon: ReactNode }[] = [
  {
    tool: 'room',
    label: 'Room',
    icon: (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <rect x="8" y="8" width="32" height="32" rx="1" fill="#f2efe8" stroke="#55606a" strokeWidth="5" />
      </svg>
    ),
  },
  {
    tool: 'wall',
    label: 'Wall',
    icon: (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <line x1="10" y1="38" x2="38" y2="10" stroke="#55606a" strokeWidth="6" strokeLinecap="square" />
      </svg>
    ),
  },
];

export function BottomPanel() {
  const [mode, setMode] = useState<Mode>('build');
  const [category, setCategory] = useState<DecorateCategory>('paint');
  const activeTool = useEditorQuery((q) => q.activeTool());
  const placing = useEditorQuery((q) => q.itemPreview()?.catalogId ?? null);

  const switchMode = (next: Mode) => {
    setMode(next);
    selectTool('select');
  };

  return (
    <footer className="bottom-panel">
      <nav className="mode-tabs" role="tablist">
        {(['build', 'decorate'] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            className={mode === m ? 'active' : ''}
            onClick={() => switchMode(m)}
          >
            {m === 'build' ? 'Build' : 'Decorate'}
          </button>
        ))}
      </nav>
      <div className="catalog">
        {mode === 'build' &&
          BUILD_TOOLS.map(({ tool, label, icon }) => (
            <button
              key={tool}
              type="button"
              className={`catalog-item${activeTool === tool ? ' active' : ''}`}
              aria-pressed={activeTool === tool}
              onClick={() => selectTool(activeTool === tool ? 'select' : tool)}
            >
              {icon}
              <span>{label}</span>
            </button>
          ))}
        {mode === 'decorate' && (
          <>
            <nav className="catalog-categories" aria-label="Decorate">
              {DECORATE_CATEGORIES.map(({ id, name }) => (
                <button
                  key={id}
                  type="button"
                  className={category === id ? 'active' : ''}
                  aria-pressed={category === id}
                  onClick={() => {
                    setCategory(id);
                    selectTool('select');
                  }}
                >
                  {name}
                </button>
              ))}
            </nav>
            {isSwatchCategory(category) ? (
              <SwatchPicker set={SWATCH_SETS[category]} />
            ) : (
              <div className="catalog-items">
                {catalogCategory(category).map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    className={`catalog-item${placing === entry.id ? ' active' : ''}`}
                    aria-pressed={placing === entry.id}
                    title={
                      category === 'kitchen'
                        ? `Drag a ${entry.name.toLowerCase()} against a wall or beside another cabinet`
                        : `Drag a ${entry.name.toLowerCase()} into a room`
                    }
                    // Pressing picks the item up: drag it into the view and let go, or click and then click the floor.
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      e.preventDefault();
                      pickItem(entry.id);
                    }}
                  >
                    <ItemThumbnail entry={entry} />
                    <span>{entry.name}</span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </footer>
  );
}
