import { describe, expect, it } from 'vitest';
import { createEditor } from './editor';
import { click, drawRoom, play, playSession, sequentialIds } from './testing/session';

const p = (x: number, y: number) => ({ x, y });
const room = drawRoom(p(0, 0), p(12.5, 10.5));

/** A fresh editor, driven the way the bottom panel drives it. */
const freshEditor = () => createEditor({ newId: sequentialIds() });

describe('the mode', () => {
  it('starts in Build', () => {
    expect(playSession([]).mode()).toBe('build');
  });

  it('switches to Decorate and back', () => {
    expect(playSession([{ mode: 'decorate' }]).mode()).toBe('decorate');
    expect(playSession([{ mode: 'decorate' }, { mode: 'build' }]).mode()).toBe('build');
  });

  it('tells listeners when the mode changes', () => {
    const editor = freshEditor();
    let calls = 0;
    editor.subscribe(() => calls++);

    editor.setMode('decorate');
    expect(calls).toBe(1);
  });

  it('drops back to the Select tool when the mode switches', () => {
    expect(playSession([{ selectTool: 'room' }, { mode: 'decorate' }]).activeTool()).toBe('select');
    expect(playSession([{ mode: 'decorate' }, { pickSwatch: 'paint.bright-white' }, { mode: 'build' }]).activeTool()).toBe('select');
  });

  it('puts down an item being placed when the mode switches', () => {
    const query = playSession([{ pickItem: 'window.single' }, { mode: 'decorate' }]);

    expect(query.activeTool()).toBe('select');
    expect(query.pickedOpening()).toBeNull();
  });

  it('keeps a house selection when switching between Build and Decorate, as the panel always has', () => {
    const drawn = [...room, { selectTool: 'select' } as const];
    const roomId = playSession(drawn).roomLabels()[0]!.roomId;

    const query = playSession([...drawn, click({ kind: 'room', roomId }), { mode: 'decorate' }]);

    expect(query.selection()).not.toBeNull();
  });

  it('is not an undo step', () => {
    const query = playSession([...room, { mode: 'decorate' }, { mode: 'build' }]);

    expect(query.canUndo()).toBe(true);
    const undone = playSession([...room, { mode: 'decorate' }, 'undo']);
    expect(undone.roomLabels()).toEqual([]);
    expect(undone.mode()).toBe('decorate');
    expect(undone.canRedo()).toBe(true);
  });

  it('does not make the project unsaved', () => {
    const editor = freshEditor();
    const before = editor.query.project();

    editor.setMode('decorate');

    expect(editor.query.project()).toBe(before);
    expect(editor.query.canUndo()).toBe(false);
  });

  it('stays when a project is imported, though the tool resets', () => {
    const editor = freshEditor();
    play(editor, [{ mode: 'decorate' }, { pickSwatch: 'paint.bright-white' }]);

    editor.replaceProject(editor.query.project());

    expect(editor.query.mode()).toBe('decorate');
    expect(editor.query.activeTool()).toBe('select');
  });
});

describe('choosing a tool that belongs to another mode', () => {
  it('ignores the Room and Wall tools in Decorate', () => {
    const editor = freshEditor();
    editor.setMode('decorate');

    editor.selectTool('room');
    expect(editor.query.activeTool()).toBe('select');
    editor.selectTool('wall');
    expect(editor.query.activeTool()).toBe('select');
  });

  it('ignores the finishing tools in Build', () => {
    const editor = freshEditor();

    for (const tool of ['paint', 'floor', 'siding', 'backsplash'] as const) {
      editor.selectTool(tool);
      expect(editor.query.activeTool()).toBe('select');
    }
  });

  it('ignores picking a swatch in Build', () => {
    const editor = freshEditor();

    editor.pickSwatch('paint.bright-white');

    expect(editor.query.activeTool()).toBe('select');
    expect(editor.query.pickedSwatch()).toBeNull();
  });

  it('ignores picking furniture in Build, and doors, windows and stairs in Decorate', () => {
    const editor = freshEditor();
    editor.pickItem('furniture.sofa');
    expect(editor.query.activeTool()).toBe('select');
    expect(editor.query.itemPreview()).toBeNull();

    editor.setMode('decorate');
    editor.pickItem('window.single');
    expect(editor.query.activeTool()).toBe('select');
    expect(editor.query.pickedOpening()).toBeNull();
    editor.pickItem('stairs.straight');
    expect(editor.query.activeTool()).toBe('select');
  });

  it('keeps the tool the user already has when another is ignored', () => {
    const editor = freshEditor();
    editor.selectTool('room');

    editor.selectTool('paint');
    editor.pickItem('furniture.sofa');

    expect(editor.query.activeTool()).toBe('room');
  });

  it('allows the Select tool in either mode', () => {
    const editor = freshEditor();
    editor.setMode('decorate');
    editor.selectTool('select');

    expect(editor.query.activeTool()).toBe('select');
  });

  it('allows each mode its own tools', () => {
    const editor = freshEditor();
    editor.selectTool('wall');
    expect(editor.query.activeTool()).toBe('wall');
    editor.pickItem('window.single');
    expect(editor.query.activeTool()).toBe('place');

    editor.setMode('decorate');
    editor.pickSwatch('paint.bright-white');
    expect(editor.query.activeTool()).toBe('paint');
    editor.pickItem('furniture.sofa');
    expect(editor.query.activeTool()).toBe('place');
  });
});
