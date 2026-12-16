import { useEffect, useState } from 'react';
import { dispatch, redo, undo, useEditorQuery } from '../store';

export function TopBar() {
  const planName = useEditorQuery((q) => q.activePlan().name);
  const levelName = useEditorQuery((q) => q.groundLevel().name);
  const canUndo = useEditorQuery((q) => q.canUndo());
  const canRedo = useEditorQuery((q) => q.canRedo());
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, [contenteditable="true"]')) return;
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <header className="top-bar">
      <span className="top-bar-title">
        {planName} · {levelName}
      </span>
      <button type="button" onClick={undo} disabled={!canUndo} title="Undo (⌘Z)">
        ↶ Undo
      </button>
      <button type="button" onClick={redo} disabled={!canRedo} title="Redo (⌘⇧Z)">
        ↷ Redo
      </button>
      <div className="menu">
        <button type="button" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
          Menu
        </button>
        {menuOpen && (
          <div className="menu-list" role="menu">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                dispatch({ type: 'openSetup' });
              }}
            >
              Property setup
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
