import { useEffect, useRef, useState } from 'react';
import { FILE_EXTENSION, ProjectFileError } from '../core/projectFile';
import { dispatch, shortcutBlocked, exportProject, importProject, readImportFile, redo, undo, useEditorQuery, useExportStatus } from '../store';
import { useDismiss } from './useDismiss';
import { LevelSwitcher } from './LevelSwitcher';
import { PlanSwitcher } from './PlanSwitcher';

async function runExport() {
  try {
    await exportProject();
  } catch (error) {
    console.error('Export failed', error);
    alert('The project could not be exported.');
  }
}

async function runImport(file: File) {
  try {
    const projectFile = await readImportFile(file);
    const ok = confirm(
      `Open “${file.name}”? It replaces the project you have now, and this can’t be undone. Export first if you want to keep it.`,
    );
    if (!ok) return;
    await importProject(projectFile);
  } catch (error) {
    if (!(error instanceof ProjectFileError)) console.error('Import failed', error);
    const message = error instanceof ProjectFileError ? error.message : 'The project could not be imported.';
    alert(`${message} Nothing was changed.`);
  }
}

export function TopBar() {
  const canUndo = useEditorQuery((q) => q.canUndo());
  const canRedo = useEditorQuery((q) => q.canRedo());
  const [menuOpen, setMenuOpen] = useState(false);
  const exportLabel = useExportStatus().label;
  const fileInput = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useDismiss(menuRef, menuOpen, () => setMenuOpen(false));

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return;
      if (shortcutBlocked(e)) return;
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <header className="top-bar">
      <PlanSwitcher />
      <LevelSwitcher />
      <button type="button" onClick={undo} disabled={!canUndo} title="Undo (⌘Z)">
        ↶ Undo
      </button>
      <button type="button" onClick={redo} disabled={!canRedo} title="Redo (⌘⇧Z)">
        ↷ Redo
      </button>
      <div className="menu" ref={menuRef}>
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
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                void runExport();
              }}
            >
              Export
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                fileInput.current?.click();
              }}
            >
              Import…
            </button>
            <p className="menu-note">{exportLabel}</p>
          </div>
        )}
        <input
          ref={fileInput}
          type="file"
          accept={FILE_EXTENSION}
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void runImport(file);
          }}
        />
      </div>
    </header>
  );
}
