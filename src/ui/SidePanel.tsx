import { useEffect, useState } from 'react';
import type { SizeField } from '../core/editor';
import { COUNTERTOPS } from '../core/swatches';
import { formatLength } from '../core/units';
import { cancelSize, commitSize, dispatch, rotate, selectTool, typeSize, useEditorQuery } from '../store';

const deleteSelection = () => dispatch({ type: 'deleteSelection' });

/** Clockwise from above, as The Sims turns things. */
const ROTATE_STEP = -90;
const FINE_ROTATE_STEP = -45;

/**
 * Shows the selected wall, room or item, with a delete button. Rooms can be
 * renamed and items rotated here, and sizes typed: a wall's length, or a
 * rectangular room's width and length.
 */
export function SidePanel() {
  const selection = useEditorQuery((q) => q.selection());

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteSelection();
      } else if (e.key.toLowerCase() === 'r') {
        // Shift turns in 45° steps.
        e.preventDefault();
        rotate(e.shiftKey ? FINE_ROTATE_STEP : ROTATE_STEP);
      } else if (e.key === 'Escape') {
        // Puts down an item picked from the catalog without placing it.
        selectTool('select');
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
      ) : (
        <>
          <h2>Wall</h2>
          <SizeInput key={selection.id} field="wallLength" label="Length" value={selection.size} />
        </>
      )}
      <button type="button" onClick={deleteSelection}>
        Delete
      </button>
    </aside>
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
function SizeInput({ field, label, value }: { field: SizeField; label: string; value: string }) {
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
