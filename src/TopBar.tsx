import { useState } from 'react';
import { dispatch, useEditorQuery } from './store';

export function TopBar() {
  const planName = useEditorQuery((q) => q.activePlan().name);
  const levelName = useEditorQuery((q) => q.groundLevel().name);
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="top-bar">
      <span>
        {planName} · {levelName}
      </span>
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
