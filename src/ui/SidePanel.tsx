import { useEffect, useState } from 'react';
import { dispatch, rotate, selectTool, useEditorQuery } from '../store';

const deleteSelection = () => dispatch({ type: 'deleteSelection' });

/** Clockwise from above, as The Sims turns things. */
const ROTATE_STEP = -90;
const FINE_ROTATE_STEP = -45;

/** Shows the selected wall, room or item, with a delete button. Rooms can be renamed and items rotated here. */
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
        <RoomName key={selection.id} roomId={selection.id} name={selection.name} />
      ) : (
        <h2>{selection.kind === 'item' ? selection.name : 'Wall'}</h2>
      )}
      <p className="side-panel-size">{selection.size}</p>
      {selection.kind === 'item' && (
        <div className="side-panel-row">
          <button type="button" title="Rotate (R)" onClick={() => rotate(ROTATE_STEP)}>
            Rotate 90°
          </button>
          <button type="button" title="Rotate 45° (Shift+R)" onClick={() => rotate(FINE_ROTATE_STEP)}>
            45°
          </button>
        </div>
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
