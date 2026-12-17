import { useEffect, useState } from 'react';
import { catalogCategory, catalogEntry, OPENING_CATALOG } from '../core/catalog';
import { FENCE_STYLE_IDS, FENCE_STYLES } from '../core/fences';
import { isSinkBase } from '../core/sinks';
import type { SelectionView, SizeField, StairsView } from '../core/editor';
import type { StairDirection } from '../core/stairs';
import {
  DOOR_STYLES,
  HARDWARE_FINISHES,
  HARDWARE_STYLES,
  type CabinetLook,
  type CabinetLookChoice,
} from '../core/cabinetLooks';
import { CABINET_COLORS, COUNTERTOPS, SURFACES, swatchById } from '../core/swatches';
import { formatLength } from '../core/units';
import { cancelSize, pressEnter, pressEscape, shortcutBlocked, commitSize, dispatch, rotate, typeSize, useEditorQuery } from '../store';

const deleteSelection = () => dispatch({ type: 'deleteSelection' });

/** Clockwise from above, as The Sims turns things. */
const ROTATE_STEP = -90;
const FINE_ROTATE_STEP = -45;

/**
 * Shows the selected wall, room, item or opening, with a delete button.
 * Rooms can be renamed, items rotated and doors flipped here, and sizes
 * typed: a wall's length, a rectangular room's width and length, or an
 * opening's width, height and sill height.
 */
export function SidePanel() {
  const selection = useEditorQuery((q) => q.selection());

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (shortcutBlocked(e)) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteSelection();
      } else if (e.key.toLowerCase() === 'r') {
        // Shift turns in 45° steps.
        e.preventDefault();
        rotate(e.shiftKey ? FINE_ROTATE_STEP : ROTATE_STEP);
      } else if (e.key === 'Escape') {
        // Drops a shape being drawn, or puts down an item picked from the catalog without placing it.
        pressEscape();
      } else if (e.key === 'Enter') {
        // Closes a shape being drawn.
        if (pressEnter()) e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (!selection) return null;
  return (
    <aside className="side-panel" aria-label="Selection">
      {selection.kind === 'room' ? (
        <>
          <RoomName key={selection.id} roomId={selection.id} name={selection.name} />
          <p className="side-panel-size">{selection.area}</p>
          {selection.size && (
            <>
              <SizeInput key={`${selection.id}-w`} field="roomWidth" label="Width" value={selection.size.width} />
              <SizeInput key={`${selection.id}-l`} field="roomLength" label="Length" value={selection.size.length} />
              <p className="side-panel-hint">Width moves the east wall and length the south wall. The wall that moves turns orange as you type.</p>
            </>
          )}
        </>
      ) : selection.kind === 'item' && selection.stairs ? (
        <StairsPanel itemId={selection.id} stairs={selection.stairs} />
      ) : selection.kind === 'item' ? (
        <>
          <h2>{selection.name}</h2>
          <p className="side-panel-size">{selection.size}</p>
          {selection.width !== null && (
            <SizeInput key={`${selection.id}-w`} field="itemWidth" label="Width" value={selection.width} />
          )}
          {selection.heights && (
            <label className="side-panel-field">
              <span>Height</span>
              <select
                className="side-panel-size-input"
                value={selection.height}
                onChange={(e) => dispatch({ type: 'setItemSize', itemId: selection.id, height: Number(e.target.value) })}
              >
                {selection.heights.map((h) => (
                  <option key={h} value={h}>
                    {formatLength(h)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <ItemOptions itemId={selection.id} />
          <SinkChoices itemId={selection.id} />
          <CabinetChoices key={selection.id} itemId={selection.id} />
          <RunChoices itemId={selection.id} />
          <div className="side-panel-row">
            <button type="button" title="Rotate (R)" onClick={() => rotate(ROTATE_STEP)}>
              Rotate 90°
            </button>
            <button type="button" title="Rotate 45° (Shift+R)" onClick={() => rotate(FINE_ROTATE_STEP)}>
              45°
            </button>
          </div>
        </>
      ) : selection.kind === 'opening' ? (
        <OpeningFields key={selection.id} opening={selection} />
      ) : selection.kind === 'deck' ? (
        <>
          <h2>{selection.label}</h2>
          <p className="side-panel-size">{selection.size}</p>
          <SizeInput key={`${selection.rectId}-w`} field="deckWidth" label="Width" value={selection.width} />
          <SizeInput key={`${selection.rectId}-l`} field="deckLength" label="Length" value={selection.length} />
          <p className="side-panel-hint">Width grows the rectangle east and length grows it south. Drag a deck to slide the whole deck.</p>
          <p className="side-panel-hint">
            Decking: {swatchById(selection.decking)?.name ?? 'Cedar'}. Railing: {selection.railingMatchesDeck ? 'matches the deck' : swatchById(selection.railing)?.name}.
            Pick decking under Floors in Decorate and click the deck, or its railing for the railing's own color.
          </p>
          {!selection.railingMatchesDeck && (
            <button type="button" onClick={() => dispatch({ type: 'setDeckRailing', deckId: selection.id, railing: null })}>
              Match railing to deck
            </button>
          )}
          {selection.rects > 1 && (
            <button type="button" onClick={() => dispatch({ type: 'deleteDeck', deckId: selection.id })}>
              Delete whole deck
            </button>
          )}
        </>
      ) : selection.kind === 'deckEdge' ? (
        <>
          <h2>Deck edge</h2>
          <p className="side-panel-size">{selection.length}</p>
          {selection.againstWall ? (
            <p className="side-panel-hint">This edge is against a house wall, so it has no railing.</p>
          ) : (
            <button
              type="button"
              onClick={() => dispatch({ type: 'setDeckEdgeRailing', deckId: selection.id, edgeId: selection.edgeId, on: !selection.railing })}
            >
              {selection.railing ? 'Switch railing off' : 'Switch railing on'}
            </button>
          )}
        </>
      ) : selection.kind === 'deckSteps' ? (
        <>
          <h2>Deck steps</h2>
          <p className="side-panel-size">
            {selection.steps} {selection.steps === 1 ? 'step' : 'steps'}, {selection.rise} down over {selection.run}
          </p>
          <SizeInput key={`${selection.id}-w`} field="deckStepsWidth" label="Width" value={selection.width} />
          <p className="side-panel-hint">The number of steps follows the ground where they land. Drag them to slide them along the deck edge.</p>
        </>
      ) : selection.kind === 'surface' ? (
        <SurfaceFields key={selection.id} surface={selection} />
      ) : selection.kind === 'fence' ? (
        <FenceFields key={selection.id} fence={selection} />
      ) : selection.kind === 'fenceOpening' ? (
        <FenceOpeningFields key={selection.id} opening={selection} />
      ) : selection.kind === 'yardItem' ? (
        <YardItemFields key={selection.id} item={selection} />
      ) : (
        <>
          <h2>Wall</h2>
          <SizeInput key={selection.id} field="wallLength" label="Length" value={selection.size} />
        </>
      )}
      {selection.kind !== 'deckEdge' && (
        <button type="button" onClick={deleteSelection}>
          Delete
        </button>
      )}
    </aside>
  );
}

/**
 * The selected cabinet's door style, color and hardware. A change goes to
 * the whole kitchen unless "Just this cabinet" is ticked; "Match kitchen"
 * drops the cabinet's own settings.
 */
function CabinetChoices({ itemId }: { itemId: string }) {
  const look = useEditorQuery((q) => q.cabinetLook(itemId), [itemId]);
  const isUpper = useEditorQuery((q) => q.items().find((i) => i.itemId === itemId)?.catalogId === 'cabinet.upper', [itemId]);
  const [justThisCabinet, setJustThisCabinet] = useState(false);
  if (!look) return null;
  const choose = (choice: Partial<CabinetLook>) => dispatch({ type: 'setCabinetLook', itemId, look: choice, justThisCabinet });
  const own = (choice: CabinetLookChoice) => (look.own.includes(choice) ? ' (this cabinet)' : '');
  const chips = <K extends CabinetLookChoice>(
    choice: K,
    label: string,
    options: readonly { id: CabinetLook[K]; name: string; color?: string }[],
  ) => (
    <section className="side-panel-swatches" aria-label={label}>
      <span>
        {label}
        {own(choice)}
      </span>
      <div className="side-panel-swatch-grid">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            className={`swatch${look[choice] === option.id ? ' active' : ''}`}
            aria-pressed={look[choice] === option.id}
            title={option.name}
            onClick={() => choose({ [choice]: option.id } as Partial<CabinetLook>)}
          >
            {option.color && <span className="swatch-chip" style={{ backgroundColor: option.color }} />}
            <span className="swatch-name">{option.name}</span>
          </button>
        ))}
      </div>
    </section>
  );
  return (
    <>
      <label className="side-panel-check">
        <input type="checkbox" checked={justThisCabinet} onChange={(e) => setJustThisCabinet(e.target.checked)} />
        <span>Just this cabinet</span>
      </label>
      {chips('doorStyle', 'Door style', DOOR_STYLES.filter((s) => isUpper || !s.uppersOnly))}
      {chips('color', 'Cabinet color', CABINET_COLORS.groups.flatMap((g) => g.swatches))}
      {chips('hardware', 'Hardware', HARDWARE_STYLES)}
      {chips('hardwareFinish', 'Hardware finish', HARDWARE_FINISHES)}
      {look.own.length > 0 && (
        <button type="button" onClick={() => dispatch({ type: 'matchKitchen', itemId })}>
          Match kitchen
        </button>
      )}
    </>
  );
}

/** The selected item's catalog options, such as an appliance's finish. */
function ItemOptions({ itemId }: { itemId: string }) {
  const item = useEditorQuery((q) => q.items().find((i) => i.itemId === itemId), [itemId]);
  const options = item ? (catalogEntry(item.catalogId)?.options ?? []) : [];
  if (!item) return null;
  return (
    <>
      {options.map((option) => (
        <section key={option.id} className="side-panel-swatches" aria-label={option.name}>
          <span>{option.name}</span>
          <div className="side-panel-swatch-grid">
            {option.choices.map((choice) => {
              const chosen = (item.options[option.id] ?? option.default) === choice.id;
              return (
                <button
                  key={choice.id}
                  type="button"
                  className={`swatch${chosen ? ' active' : ''}`}
                  aria-pressed={chosen}
                  title={choice.name}
                  onClick={() => dispatch({ type: 'setItemOption', itemId, option: option.id, choice: choice.id })}
                >
                  <span className="swatch-chip" style={{ backgroundColor: choice.color }} />
                  <span className="swatch-name">{choice.name}</span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}

const SINKS = catalogCategory('kitchen').filter((e) => e.sink);

/** The sink in the selected sink base: none, single or double basin. Its faucet takes the hardware finish. */
function SinkChoices({ itemId }: { itemId: string }) {
  const item = useEditorQuery((q) => q.items().find((i) => i.itemId === itemId), [itemId]);
  if (!item || !isSinkBase(item.catalogId)) return null;
  const current = item.sink?.catalogId ?? null;
  return (
    <label className="side-panel-field">
      <span>Sink</span>
      <select
        className="side-panel-size-input"
        value={current ?? ''}
        onChange={(e) => dispatch({ type: 'setSink', itemId, sink: e.target.value || null })}
      >
        <option value="">No sink</option>
        {SINKS.map((sink) => (
          <option key={sink.id} value={sink.id}>
            {sink.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** An island's seating overhang choices, in inches; 0 is none. */
const SEATING_CHOICES = [0, 12, 15, 18];

/** The countertop material, and an island's seating overhang, of the selected cabinet's run. */
function RunChoices({ itemId }: { itemId: string }) {
  const run = useEditorQuery((q) => q.cabinetRuns().find((r) => r.itemIds.includes(itemId)), [itemId]);
  const hasCountertop = useEditorQuery((q) => q.countertops().some((t) => t.runId === run?.id), [run?.id]);
  if (!run || !hasCountertop) return null;
  return (
    <>
      <section className="side-panel-swatches" aria-label="Countertop">
        <span>Countertop</span>
        <div className="side-panel-swatch-grid">
          {COUNTERTOPS.groups.flatMap((g) => g.swatches).map((swatch) => (
            <button
              key={swatch.id}
              type="button"
              className={`swatch${run.countertop === swatch.id ? ' active' : ''}`}
              aria-pressed={run.countertop === swatch.id}
              title={swatch.name}
              onClick={() => dispatch({ type: 'setRunCountertop', itemId, countertop: swatch.id })}
            >
              <span className="swatch-chip" style={{ backgroundColor: swatch.color }} />
              <span className="swatch-name">{swatch.name}</span>
            </button>
          ))}
        </div>
      </section>
      {run.island && (
        <label className="side-panel-field">
          <span>Seating</span>
          <select
            className="side-panel-size-input"
            value={Math.round(run.seatingOverhang * 12)}
            onChange={(e) => dispatch({ type: 'setRunSeating', itemId, inches: Number(e.target.value) })}
          >
            {SEATING_CHOICES.map((inches) => (
              <option key={inches} value={inches}>
                {inches === 0 ? 'No overhang' : `${inches}" overhang`}
              </option>
            ))}
          </select>
        </label>
      )}
    </>
  );
}

const DIRECTIONS: { id: StairDirection; label: string }[] = [
  { id: 'north', label: 'N' },
  { id: 'east', label: 'E' },
  { id: 'south', label: 'S' },
  { id: 'west', label: 'W' },
];

/** Selected stairs: their width, which way they climb, and their size. */
function StairsPanel({ itemId, stairs }: { itemId: string; stairs: StairsView }) {
  return (
    <>
      <h2>Stairs</h2>
      <p className="side-panel-size">
        {stairs.steps} steps, {stairs.rise} up over {stairs.run}
      </p>
      <SizeInput key={`${itemId}-w`} field="stairWidth" label="Width" value={stairs.width} />
      <div className="side-panel-field">
        <span>Up toward</span>
        <div className="side-panel-row" role="radiogroup" aria-label="Direction">
          {DIRECTIONS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={stairs.direction === id}
              className={stairs.direction === id ? 'active' : ''}
              title={id[0]!.toUpperCase() + id.slice(1)}
              onClick={() => dispatch({ type: 'setStairDirection', itemId, direction: id })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="side-panel-row">
        <button type="button" title="Rotate (R)" onClick={() => rotate(ROTATE_STEP)}>
          Rotate 90°
        </button>
      </div>
    </>
  );
}

const KIND_GROUPS = [
  { kind: 'door', label: 'Doors' },
  { kind: 'window', label: 'Windows' },
  { kind: 'opening', label: 'Openings' },
] as const;

/** A door, window or opening: its type, sizes and, for a swinging door, which way it swings. */
function OpeningFields({ opening }: { opening: Extract<SelectionView, { kind: 'opening' }> }) {
  return (
    <>
      <h2>{opening.name}</h2>
      <label className="side-panel-field">
        <span>Type</span>
        <select
          value={opening.style}
          onChange={(e) => dispatch({ type: 'restyleOpening', openingId: opening.id, style: e.target.value })}
        >
          {KIND_GROUPS.map(({ kind, label }) => (
            <optgroup key={kind} label={label}>
              {OPENING_CATALOG.filter((entry) => entry.kind === kind).map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <SizeInput key={`${opening.style}-w`} field="openingWidth" label="Width" value={opening.width} />
      <SizeInput key={`${opening.style}-h`} field="openingHeight" label="Height" value={opening.height} />
      {opening.sillHeight !== null && (
        <SizeInput key={`${opening.style}-s`} field="openingSill" label="Sill height" value={opening.sillHeight} />
      )}
      {opening.canFlip && (
        <button type="button" onClick={() => dispatch({ type: 'flipOpening', openingId: opening.id })}>
          Flip swing
        </button>
      )}
      <p className="side-panel-hint">Drag it along the wall to move it.</p>
    </>
  );
}

/** A yard fence: its style, height, and the length of the selected run (click another run to read it). */
function FenceFields({ fence }: { fence: Extract<SelectionView, { kind: 'fence' }> }) {
  return (
    <>
      <h2>{fence.styleName}</h2>
      <p className="side-panel-size">
        {fence.length} {fence.closed ? 'around' : 'long'}
      </p>
      <div className="side-panel-row">
        {FENCE_STYLE_IDS.map((style) => (
          <button
            key={style}
            type="button"
            aria-pressed={fence.style === style}
            className={fence.style === style ? 'active' : ''}
            onClick={() => dispatch({ type: 'setFenceStyle', fenceId: fence.id, style })}
          >
            {FENCE_STYLES[style].name}
          </button>
        ))}
      </div>
      <SizeInput key={`${fence.id}-h`} field="fenceHeight" label="Height" value={fence.height} />
      <SizeInput
        key={`${fence.id}-${fence.segment.index}`}
        field="fenceLength"
        label={`Run ${fence.segment.index + 1} of ${fence.segment.count}`}
        value={fence.segment.length}
      />
      <p className="side-panel-hint">Click a post or a run to pick it. Drag a post to move that point.</p>
    </>
  );
}

/** A gate or gap: its width to type, and where it sits. */
function FenceOpeningFields({ opening }: { opening: Extract<SelectionView, { kind: 'fenceOpening' }> }) {
  return (
    <>
      <h2>{opening.name}</h2>
      <SizeInput key={`${opening.id}-w`} field="fenceOpeningWidth" label="Width" value={opening.width} />
      <p className="side-panel-hint">Drag it along the fence to move it.</p>
    </>
  );
}

/** A tree's canopy width and height, or a raised bed's width and length, to type; and turning it. */
function YardItemFields({ item }: { item: Extract<SelectionView, { kind: 'yardItem' }> }) {
  return (
    <>
      <h2>{item.name}</h2>
      <p className="side-panel-size">{item.size}</p>
      {item.shape === 'tree' ? (
        <>
          <SizeInput key={`${item.id}-w`} field="canopyWidth" label="Canopy width" value={item.width} />
          <SizeInput key={`${item.id}-h`} field="canopyHeight" label="Height" value={item.height} />
        </>
      ) : (
        <>
          <SizeInput key={`${item.id}-w`} field="bedWidth" label="Width" value={item.width} />
          <SizeInput key={`${item.id}-l`} field="bedLength" label="Length" value={item.length ?? ''} />
        </>
      )}
      <div className="side-panel-row">
        <button type="button" title="Rotate (R)" onClick={() => rotate(ROTATE_STEP)}>
          Rotate 90°
        </button>
        <button type="button" title="Rotate 45° (Shift+R)" onClick={() => rotate(FINE_ROTATE_STEP)}>
          45°
        </button>
      </div>
      <p className="side-panel-hint">Drag it to move it.</p>
    </>
  );
}

/** A yard surface: its optional name, material, area, and where it lies in the stack. */
function SurfaceFields({ surface }: { surface: Extract<SelectionView, { kind: 'surface' }> }) {
  const [draft, setDraft] = useState(surface.name);
  useEffect(() => setDraft(surface.name), [surface.name]);
  const save = () => {
    if (draft.trim() !== surface.name) dispatch({ type: 'renameSurface', surfaceId: surface.id, name: draft });
  };
  return (
    <>
      <h2>{surface.materialName}</h2>
      <input
        className="side-panel-name"
        aria-label="Surface name"
        placeholder="Name (optional)"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            setDraft(surface.name);
            requestAnimationFrame(() => (e.target as HTMLInputElement).blur());
          }
        }}
      />
      <p className="side-panel-size">{surface.area}</p>
      {surface.pathWidth !== null && <SizeInput key={`${surface.id}-width`} field="pathWidth" label="Width" value={surface.pathWidth} />}
      <section className="side-panel-swatches" aria-label="Material">
        <span>Material</span>
        <div className="side-panel-swatch-grid">
          {SURFACES.groups.flatMap((g) => g.swatches).map((swatch) => (
            <button
              key={swatch.id}
              type="button"
              className={`swatch${surface.material === swatch.id ? ' active' : ''}`}
              aria-pressed={surface.material === swatch.id}
              title={swatch.name}
              onClick={() => dispatch({ type: 'setSurfaceMaterial', surfaceId: surface.id, material: swatch.id })}
            >
              <span className="swatch-chip" style={{ backgroundColor: swatch.color }} />
              <span className="swatch-name">{swatch.name}</span>
            </button>
          ))}
        </div>
      </section>
      <button type="button" onClick={() => dispatch({ type: 'sendSurfaceToBack', surfaceId: surface.id })}>
        Send to back
      </button>
      <p className="side-panel-hint">Drag it to move it. {surface.pathWidth !== null ? 'Corners round off by themselves. ' : ''}The newest surface shows on top where they overlap.</p>
    </>
  );
}

/** The room's name, saved when the field loses focus or Enter is pressed. */
function RoomName({ roomId, name }: { roomId: string; name: string }) {
  const [draft, setDraft] = useState(name);
  useEffect(() => setDraft(name), [name]);

  const save = () => {
    if (draft.trim() && draft.trim() !== name) dispatch({ type: 'renameRoom', roomId, name: draft });
    else setDraft(name);
  };

  return (
    <input
      className="side-panel-name"
      aria-label="Room name"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          setDraft(name);
          // Blur after the reset so the old name isn't saved over it.
          requestAnimationFrame(() => (e.target as HTMLInputElement).blur());
        }
      }}
    />
  );
}

/**
 * A size field. Typing previews the change; Enter keeps it and Escape or
 * leaving the field puts things back.
 */
export function SizeInput({ field, label, value }: { field: SizeField; label: string; value: string }) {
  const edit = useEditorQuery((q) => q.sizeEdit());
  const editing = edit?.field === field;
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    if (!editing) setDraft(value);
  }, [value, editing]);

  return (
    <label className="side-panel-field">
      <span>{label}</span>
      <input
        className="side-panel-size-input"
        value={draft}
        aria-invalid={editing && edit.error !== null}
        onChange={(e) => {
          setDraft(e.target.value);
          typeSize(field, e.target.value);
        }}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={() => {
          if (editing) cancelSize();
          setDraft(value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            if (editing && edit.error === null) commitSize();
          } else if (e.key === 'Escape') {
            cancelSize();
            setDraft(value);
            e.currentTarget.blur();
          }
        }}
      />
      {editing && edit.error && <span className="side-panel-error">{edit.error}</span>}
    </label>
  );
}
