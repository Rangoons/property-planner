import { useEffect, useState } from 'react';
import { dispatch, useEditorQuery } from '../store';

const deleteSelection = () => dispatch({ type: 'deleteSelection' });

/** Shows the selected wall or room, with a delete button. Rooms can be renamed here. */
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
        <RoomName key={selection.id} roomId={selection.id} name={selection.name} />
      ) : (
        <h2>Wall</h2>
      )}
      <p className="side-panel-size">{selection.size}</p>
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
