import { useEffect, useState } from 'react';
import type { SizeField } from '../core/editor';
import { cancelSize, commitSize, dispatch, typeSize, useEditorQuery } from '../store';

const deleteSelection = () => dispatch({ type: 'deleteSelection' });

/**
 * Shows the selected wall or room, with a delete button. Rooms can be
 * renamed here, and sizes typed: a wall's length, or a rectangular room's
 * width and length.
 */
export function SidePanel() {
  const selection = useEditorQuery((q) => q.selection());

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      deleteSelection();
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
