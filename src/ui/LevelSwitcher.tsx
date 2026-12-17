import { useEffect, useRef, useState } from 'react';
import { useDismiss } from './useDismiss';
import { dispatch, shortcutBlocked, useEditorQuery } from '../store';
import { setFadeLowerLevels, useFadeLowerLevels } from '../scene/levelFadeStore';
import { RenameField } from './PlanSwitcher';
import { SizeInput } from './SidePanel';

/**
 * The level switcher in the top bar: down and up arrows around the current
 * level's name, which opens a menu to switch, add, rename and delete levels
 * and to set the ceiling height. Page Up and Page Down step between levels.
 */
export function LevelSwitcher() {
  const levels = useEditorQuery((q) => q.levelStack());
  const current = useEditorQuery((q) => q.currentLevel());
  const canGoUp = useEditorQuery((q) => q.canGoUp());
  const canGoDown = useEditorQuery((q) => q.canGoDown());
  const canDelete = useEditorQuery((q) => q.canDeleteLevel());
  const fade = useFadeLowerLevels();
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.key !== 'PageUp' && e.key !== 'PageDown')) return;
      if (shortcutBlocked(e)) return;
      e.preventDefault();
      dispatch({ type: e.key === 'PageUp' ? 'levelUp' : 'levelDown' });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const close = () => {
    setOpen(false);
    setRenaming(false);
  };

  const add = (where: 'above' | 'below') => {
    dispatch({ type: 'addLevel', where });
    // The new level is now current; let the user name it straight away.
    setRenaming(true);
  };

  const remove = () => {
    const ok = window.confirm(`Delete the level "${current.name}" and everything on it? You can undo this.`);
    if (!ok) return;
    dispatch({ type: 'deleteLevel', levelId: current.id });
  };

  const menuRef = useRef<HTMLDivElement>(null);
  useDismiss(menuRef, open, close);

  const ceiling = levels.find((l) => l.id === current.id)?.ceilingText ?? '';

  return (
    <div className="menu plan-switcher level-switcher" ref={menuRef}>
      <button
        type="button"
        aria-label="Level down"
        title="Level down (Page Down)"
        disabled={!canGoDown}
        onClick={() => dispatch({ type: 'levelDown' })}
      >
        ▼
      </button>
      <button type="button" aria-haspopup="menu" aria-expanded={open} title="Levels" onClick={() => (open ? close() : setOpen(true))}>
        {current.name} ▾
      </button>
      <button
        type="button"
        aria-label="Level up"
        title="Level up (Page Up)"
        disabled={!canGoUp}
        onClick={() => dispatch({ type: 'levelUp' })}
      >
        ▲
      </button>
      {open && (
        <div className="menu-list" role="menu">
          {[...levels].reverse().map((level) =>
            level.id === current.id && renaming ? (
              <RenameField
                key={level.id}
                label="Level name"
                name={level.name}
                onDone={(name) => {
                  if (name !== null) dispatch({ type: 'renameLevel', levelId: level.id, name });
                  setRenaming(false);
                }}
              />
            ) : (
              <button
                key={level.id}
                type="button"
                role="menuitemradio"
                aria-checked={level.id === current.id}
                className={level.id === current.id ? 'active' : ''}
                onClick={() => {
                  dispatch({ type: 'switchLevel', levelId: level.id });
                  close();
                }}
              >
                <span className="check">{level.id === current.id ? '✓' : ''}</span>
                {level.name}
              </button>
            ),
          )}
          <hr />
          <SizeInput key={current.id} field="ceilingHeight" label="Ceiling height" value={ceiling} />
          <label className="menu-check">
            <input type="checkbox" checked={fade} onChange={(e) => setFadeLowerLevels(e.target.checked)} />
            Fade levels below
          </label>
          <hr />
          <button type="button" role="menuitem" onClick={() => add('above')}>
            Add level above
          </button>
          <button type="button" role="menuitem" onClick={() => add('below')}>
            Add level below
          </button>
          <button type="button" role="menuitem" onClick={() => setRenaming(true)}>
            Rename…
          </button>
          <button type="button" role="menuitem" onClick={remove} disabled={!canDelete}>
            Delete…
          </button>
        </div>
      )}
    </div>
  );
}
