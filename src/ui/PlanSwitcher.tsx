import { useEffect, useRef, useState } from 'react';
import type { Id } from '../core/model';
import { useDismiss } from './useDismiss';
import { dispatch, shortcutBlocked, useEditorQuery } from '../store';

/** The plan menu in the top bar: switch, duplicate, rename and delete plans. */
export function PlanSwitcher() {
  const plans = useEditorQuery((q) => q.plans());
  const active = useEditorQuery((q) => q.activePlan());
  const canDelete = useEditorQuery((q) => q.canDeletePlan());
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState<Id | null>(null);

  // P steps to the next plan, for a quick before-and-after.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.key.toLowerCase() !== 'p') return;
      if (shortcutBlocked(e)) return;
      e.preventDefault();
      dispatch({ type: 'switchToNextPlan' });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const close = () => {
    setOpen(false);
    setRenaming(null);
  };

  const duplicate = () => {
    dispatch({ type: 'duplicatePlan', planId: active.id });
    // The copy is now active; let the user name it straight away.
    setRenaming('active');
  };

  const remove = () => {
    if (!window.confirm(`Delete the plan "${active.name}"? You can undo this.`)) return;
    dispatch({ type: 'deletePlan', planId: active.id });
  };

  const menuRef = useRef<HTMLDivElement>(null);
  useDismiss(menuRef, open, close);

  const renamingId = renaming === 'active' ? active.id : renaming;

  return (
    <div className="menu plan-switcher" ref={menuRef}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        title="Plans (P switches to the next plan)"
        onClick={() => (open ? close() : setOpen(true))}
      >
        {active.name} ▾
      </button>
      {open && (
        <div className="menu-list" role="menu">
          {plans.map((plan) =>
            plan.id === renamingId ? (
              <RenameField
                key={plan.id}
                name={plan.name}
                onDone={(name) => {
                  if (name !== null) dispatch({ type: 'renamePlan', planId: plan.id, name });
                  setRenaming(null);
                }}
              />
            ) : (
              <button
                key={plan.id}
                type="button"
                role="menuitemradio"
                aria-checked={plan.id === active.id}
                className={plan.id === active.id ? 'active' : ''}
                onClick={() => {
                  dispatch({ type: 'switchPlan', planId: plan.id });
                  close();
                }}
              >
                <span className="check">{plan.id === active.id ? '✓' : ''}</span>
                {plan.name}
              </button>
            ),
          )}
          <hr />
          <button type="button" role="menuitem" onClick={duplicate}>
            Duplicate "{active.name}"
          </button>
          <button type="button" role="menuitem" onClick={() => setRenaming(active.id)}>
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

/** An inline name field. Enter or leaving the field saves; Escape cancels (`null`). */
export function RenameField({
  name,
  onDone,
  label = 'Plan name',
}: {
  name: string;
  onDone: (name: string | null) => void;
  label?: string;
}) {
  const [value, setValue] = useState(name);
  const input = useRef<HTMLInputElement>(null);
  const done = useRef(false);

  useEffect(() => {
    input.current?.select();
  }, []);

  const finish = (result: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(result);
  };

  return (
    <input
      ref={input}
      className="plan-name-input"
      aria-label={label}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => finish(value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') finish(value);
        else if (e.key === 'Escape') finish(null);
      }}
    />
  );
}
