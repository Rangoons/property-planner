import { useState, type ReactNode } from 'react';
import { FLOORS, PAINT, type SwatchSet } from '../core/catalog/swatches';
import type { ToolName } from '../core/editor';
import { selectTool, useEditorQuery } from '../store';
import { SwatchPicker } from './SwatchPicker';

type Mode = 'build' | 'decorate';

/** The Decorate catalog's categories. Siding, kitchen and furniture come later. */
const DECORATE_CATEGORIES: readonly SwatchSet[] = [PAINT, FLOORS];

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
  const [category, setCategory] = useState<SwatchSet>(PAINT);
  const activeTool = useEditorQuery((q) => q.activeTool());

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
              {DECORATE_CATEGORIES.map((set) => (
                <button
                  key={set.id}
                  type="button"
                  className={category === set ? 'active' : ''}
                  aria-pressed={category === set}
                  onClick={() => {
                    setCategory(set);
                    selectTool('select');
                  }}
                >
                  {set.name}
                </button>
              ))}
            </nav>
            <SwatchPicker set={category} />
          </>
        )}
      </div>
    </footer>
  );
}
