import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { catalogCategory, catalogEntry, openingCatalog, type CatalogCategory, type OpeningEntry } from '../core/catalog';
import { BRUSH_KINDS, BRUSH_NAMES, MAX_BRUSH_SIZE, MIN_BRUSH_SIZE, MODES, STAIRS_NEED_LEVEL_ABOVE, type Mode, type ToolName } from '../core/editor';
import { FENCE_OPENING_CATALOG, FENCE_STYLE_IDS, FENCE_STYLES } from '../core/fences';
import { STAIRS_ID } from '../core/stairs';
import { MAX_PATH_WIDTH, MIN_PATH_WIDTH } from '../core/yard';
import { BACKSPLASHES, DECKING, FLOORS, PAINT, SIDING, SURFACES, type SwatchSet } from '../core/swatches';
import { formatLength, parseLength } from '../core/units';
import { pickFenceStyle, pickItem, selectTool, setBrushSize, setMode, setPathWidth, setSurfaceKind, setTerrainBrush, useEditorQuery } from '../store';
import { FenceOpeningThumbnail } from './FenceOpeningThumbnail';
import { ItemThumbnail } from './ItemThumbnail';
import { OpeningThumbnail } from './OpeningThumbnail';
import { SwatchPicker } from './SwatchPicker';

const STAIRS = catalogEntry(STAIRS_ID)!;

const OPENING_GROUPS: { label: string; entries: OpeningEntry[] }[] = [
  { label: 'Doors', entries: openingCatalog('door') },
  { label: 'Windows', entries: openingCatalog('window') },
  { label: 'Openings', entries: openingCatalog('opening') },
];

type SwatchCategory = 'paint' | 'floor' | 'siding' | 'backsplash';
type DecorateCategory = SwatchCategory | Exclude<CatalogCategory, 'stairs' | 'yard'>;

/** The Decorate catalog's categories. */
const DECORATE_CATEGORIES: readonly { id: DecorateCategory; name: string }[] = [
  { id: 'paint', name: PAINT.name },
  { id: 'floor', name: FLOORS.name },
  { id: 'siding', name: SIDING.name },
  { id: 'kitchen', name: 'Kitchen' },
  { id: 'appliance', name: 'Appliances' },
  { id: 'backsplash', name: BACKSPLASHES.name },
  { id: 'furniture', name: 'Furniture' },
];

const SWATCH_SETS: Record<SwatchCategory, SwatchSet> = {
  paint: PAINT,
  floor: FLOORS,
  siding: SIDING,
  backsplash: BACKSPLASHES,
};

const isSwatchCategory = (category: DecorateCategory): category is SwatchCategory => category in SWATCH_SETS;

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
  {
    tool: 'deck',
    label: 'Deck',
    icon: (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <rect x="6" y="10" width="36" height="28" rx="1" fill="#c9985f" stroke="#55606a" strokeWidth="3" />
        <path d="M6 19.3h36M6 28.7h36" stroke="#55606a" strokeWidth="2" />
      </svg>
    ),
  },
  {
    tool: 'steps',
    label: 'Steps',
    icon: (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <path d="M6 40h12v-9h12v-9h12V8" fill="#c9985f" stroke="#55606a" strokeWidth="3" strokeLinejoin="round" />
      </svg>
    ),
  },
];

const MODE_NAMES: Record<Mode, string> = { build: 'Build', decorate: 'Decorate', yard: 'Yard' };

/** The Yard tab's tools. */
const YARD_TOOLS: { tool: ToolName; label: string; hint: string; icon: ReactNode }[] = [
  {
    tool: 'surface',
    label: 'Surface',
    hint: 'Drag a rectangle, or click out a shape or path, on the ground',
    icon: (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <rect x="6" y="12" width="36" height="24" rx="1" fill="#a39d92" stroke="#55606a" strokeWidth="3" />
      </svg>
    ),
  },
  {
    tool: 'terrain',
    label: 'Terrain',
    hint: 'Drag over the ground to raise or lower it',
    icon: (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <path d="M4 36 C14 36 16 14 26 14 C36 14 36 36 44 36 Z" fill="#8ea36b" stroke="#55606a" strokeWidth="3" strokeLinejoin="round" />
      </svg>
    ),
  },
];

/** What the Surface tool draws (a shape or a path), and the width of a path. */
function SurfaceOptions() {
  const kind = useEditorQuery((q) => q.surfaceKind());
  const width = useEditorQuery((q) => q.pathWidth());
  const [draft, setDraft] = useState(formatLength(width));
  useEffect(() => setDraft(formatLength(width)), [width]);
  const keep = () => {
    const feet = parseLength(draft);
    if (feet !== null) setPathWidth(feet);
    setDraft(formatLength(feet !== null && feet >= MIN_PATH_WIDTH && feet <= MAX_PATH_WIDTH ? feet : width));
  };
  return (
    <div className="surface-options" role="group" aria-label="Surface kind">
      {(['shape', 'path'] as const).map((option) => (
        <button
          key={option}
          type="button"
          className={`catalog-item${kind === option ? ' active' : ''}`}
          aria-pressed={kind === option}
          title={option === 'shape' ? 'Drag a rectangle, or click corner by corner' : 'Click points along a centerline; Enter or the last point again finishes'}
          onClick={() => setSurfaceKind(option)}
        >
          <span>{option === 'shape' ? 'Shape' : 'Path'}</span>
        </button>
      ))}
      {kind === 'path' && (
        <label className="side-panel-field">
          <span>Width</span>
          <input
            className="side-panel-size-input"
            aria-label="Path width"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
            onBlur={keep}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
          />
        </label>
      )}
    </div>
  );
}

export function BottomPanel() {
  const [category, setCategory] = useState<DecorateCategory>('paint');
  const mode = useEditorQuery((q) => q.mode());
  const activeTool = useEditorQuery((q) => q.activeTool());
  const pickedFenceStyle = useEditorQuery((q) => q.pickedFenceStyle());
  const placing = useEditorQuery((q) => q.itemPreview()?.catalogId ?? q.pickedOpening() ?? q.pickedFenceOpening());
  const canPlaceStairs = useEditorQuery((q) => q.canPlaceStairs());
  // Shown after pressing Stairs on a level with nothing above it.
  const [stairsHelp, setStairsHelp] = useState(false);
  if (stairsHelp && canPlaceStairs) setStairsHelp(false);

  return (
    <footer className="bottom-panel">
      <nav className="mode-tabs" role="tablist">
        {MODES.map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            className={mode === m ? 'active' : ''}
            onClick={() => setMode(m)}
          >
            {MODE_NAMES[m]}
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
        {mode === 'build' && <h3 className="catalog-category">Stairs</h3>}
        {mode === 'build' && (
          <button
            type="button"
            className={`catalog-item${placing === STAIRS.id ? ' active' : ''}`}
            aria-pressed={placing === STAIRS.id}
            title={canPlaceStairs ? 'Drag stairs into the house' : STAIRS_NEED_LEVEL_ABOVE}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.preventDefault();
              if (canPlaceStairs) pickItem(STAIRS.id);
              else setStairsHelp(true);
            }}
          >
            <ItemThumbnail entry={STAIRS} />
            <span>Stairs</span>
          </button>
        )}
        {mode === 'build' && stairsHelp && (
          <p className="catalog-message" role="status">
            {STAIRS_NEED_LEVEL_ABOVE}{' '}
            <button type="button" onClick={() => setStairsHelp(false)}>
              OK
            </button>
          </p>
        )}
        {mode === 'build' &&
          OPENING_GROUPS.map(({ label, entries }) => (
            <Fragment key={label}>
              <h3 className="catalog-category">{label}</h3>
              {entries.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  className={`catalog-item${placing === entry.id ? ' active' : ''}`}
                  aria-pressed={placing === entry.id}
                  title={`Drag ${entry.kind === 'opening' ? 'an opening' : `a ${entry.name.toLowerCase()}`} onto a wall`}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    e.preventDefault();
                    pickItem(entry.id);
                  }}
                >
                  <OpeningThumbnail entry={entry} />
                  <span>{entry.name}</span>
                </button>
              ))}
            </Fragment>
          ))}
        {mode === 'yard' && (
          <>
            {FENCE_STYLE_IDS.map((style) => {
              const pressed = activeTool === 'fence' && pickedFenceStyle === style;
              return (
                <button
                  key={style}
                  type="button"
                  className={`catalog-item${pressed ? ' active' : ''}`}
                  aria-pressed={pressed}
                  title="Click points to draw a fence; click the first point to close it, or press Enter to end it"
                  onClick={() => (pressed ? selectTool('select') : pickFenceStyle(style))}
                >
                  <svg viewBox="0 0 48 48" aria-hidden="true">
                    {style === 'board' ? (
                      <>
                        <line x1="4" y1="20" x2="44" y2="20" stroke="#b38b5d" strokeWidth="4" />
                        <line x1="4" y1="30" x2="44" y2="30" stroke="#b38b5d" strokeWidth="4" />
                        {[8, 24, 40].map((x) => (
                          <line key={x} x1={x} y1="12" x2={x} y2="38" stroke="#7d5c3b" strokeWidth="5" />
                        ))}
                      </>
                    ) : (
                      <rect x="4" y="16" width="40" height="18" rx="3" fill="#8d8a84" stroke="#55606a" strokeWidth="2" />
                    )}
                  </svg>
                  <span>{FENCE_STYLES[style].name}</span>
                </button>
              );
            })}
            {FENCE_OPENING_CATALOG.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={`catalog-item${placing === entry.id ? ' active' : ''}`}
                aria-pressed={placing === entry.id}
                title={`Drag ${entry.kind === 'gap' ? 'a gap' : `a ${entry.name.toLowerCase()}`} onto a ${entry.fence === 'board' ? 'board fence' : 'stone wall'}`}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.preventDefault();
                  pickItem(entry.id);
                }}
              >
                <FenceOpeningThumbnail entry={entry} />
                <span>{entry.name}</span>
              </button>
            ))}
            {YARD_TOOLS.map(({ tool, label, hint, icon }) => (
              <button
                key={tool}
                type="button"
                className={`catalog-item${activeTool === tool ? ' active' : ''}`}
                aria-pressed={activeTool === tool}
                title={hint}
                onClick={() => selectTool(activeTool === tool ? 'select' : tool)}
              >
                {icon}
                <span>{label}</span>
              </button>
            ))}
            {activeTool === 'surface' && <SurfaceOptions />}
            {activeTool === 'terrain' && <TerrainBrushes />}
            {(
              <>
                <SwatchPicker set={SURFACES} />
                <h3 className="catalog-category">Trees and beds</h3>
                <div className="catalog-items">
                  {catalogCategory('yard').map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      className={`catalog-item${placing === entry.id ? ' active' : ''}`}
                      aria-pressed={placing === entry.id}
                      title={`Drag a ${entry.name.toLowerCase()} onto the ground`}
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
              </>
            )}
          </>
        )}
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
              <SwatchPicker set={SWATCH_SETS[category]} also={category === 'floor' ? DECKING : undefined} />
            ) : (
              <div className="catalog-items">
                {catalogCategory(category).map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    className={`catalog-item${placing === entry.id ? ' active' : ''}`}
                    aria-pressed={placing === entry.id}
                    title={
                      entry.sink
                        ? `Drag a ${entry.name.toLowerCase()} into a sink base`
                        : category === 'kitchen' || category === 'appliance'
                          ? `Drag a ${entry.name.toLowerCase()} against a wall or beside a cabinet`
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

/** The Terrain tool's brushes and the slider for how wide they are. */
function TerrainBrushes() {
  const brush = useEditorQuery((q) => q.terrainBrush());
  const size = useEditorQuery((q) => q.brushSize());
  return (
    <div className="terrain-brushes">
      <div className="catalog-items">
        {BRUSH_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            className={`catalog-item${brush === kind ? ' active' : ''}`}
            aria-pressed={brush === kind}
            onClick={() => setTerrainBrush(kind)}
          >
            <span>{BRUSH_NAMES[kind]}</span>
          </button>
        ))}
      </div>
      <label className="field">
        <span>Brush size</span>
        <input type="range" min={MIN_BRUSH_SIZE} max={MAX_BRUSH_SIZE} step={1} value={size} onChange={(e) => setBrushSize(Number(e.target.value))} />
        <span className="rotation-value">{size} ft</span>
      </label>
    </div>
  );
}
