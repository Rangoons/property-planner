import { describe, expect, it } from 'vitest';
import { createEditor } from './editor';
import { playSession } from './testing/session';

describe('a new project', () => {
  it('has one plan named "Today" with one level at ground height', () => {
    const query = playSession([]);

    const plans = query.plans();
    expect(plans).toHaveLength(1);
    expect(plans[0]?.name).toBe('Today');

    const levels = query.levels();
    expect(levels).toHaveLength(1);
    expect(query.groundLevel().id).toBe(levels[0]?.id);
  });
});

describe('renaming a plan', () => {
  it('changes the plan name', () => {
    const planId = playSession([]).activePlan().id;

    const query = playSession([{ command: { type: 'renamePlan', planId, name: 'New kitchen A' } }]);

    expect(query.activePlan().name).toBe('New kitchen A');
  });

  it('ignores a blank name', () => {
    const planId = playSession([]).activePlan().id;

    const query = playSession([{ command: { type: 'renamePlan', planId, name: '   ' } }]);

    expect(query.activePlan().name).toBe('Today');
  });
});

describe('listening for changes', () => {
  it('tells listeners after a change, and not after a command that changes nothing', () => {
    const editor = createEditor();
    const planId = editor.query.activePlan().id;
    let calls = 0;
    editor.subscribe(() => calls++);

    editor.dispatch({ type: 'renamePlan', planId, name: '' });
    expect(calls).toBe(0);

    editor.dispatch({ type: 'renamePlan', planId, name: 'New kitchen A' });
    expect(calls).toBe(1);
  });
});

describe('replacing the project', () => {
  it('puts the tool and any placing or dragging back to nothing', () => {
    const editor = createEditor();
    editor.pickItem('window.single');
    expect(editor.query.activeTool()).toBe('place');
    expect(editor.query.isMovingOpening()).toBe(true);

    editor.replaceProject(createEditor().query.project());

    expect(editor.query.activeTool()).toBe('select');
    expect(editor.query.pickedOpening()).toBeNull();
    expect(editor.query.isMovingOpening()).toBe(false);
    expect(editor.query.isDraggingItem()).toBe(false);
  });
});
