import { describe, expect, it } from 'vitest';
import { drawRoom, playSession, type SessionStep } from './testing/session';

const p = (x: number, y: number) => ({ x, y });
const firstRoom = drawRoom(p(0, 0), p(12.5, 10.5));
const secondRoom = drawRoom(p(12.5, 0), p(23, 8.5));

describe('undoing and redoing', () => {
  it('undoes drawing a room, and redoes it', () => {
    const undone = playSession([...firstRoom, 'undo']);
    expect(undone.wallSolids()).toEqual([]);
    expect(undone.roomLabels()).toEqual([]);

    const redone = playSession([...firstRoom, 'undo', 'redo']);
    expect(redone.wallSolids()).toHaveLength(4);
    expect(redone.roomLabels().map((r) => r.text)).toEqual(['Room 1\n120 sq ft']);
  });

  it('undoes a touching room back to the single room, unsplitting its wall', () => {
    const query = playSession([...firstRoom, ...secondRoom, 'undo']);

    expect(query.wallSolids()).toHaveLength(4);
    expect(query.roomLabels().map((r) => r.name)).toEqual(['Room 1']);
  });

  it('redoes a touching room', () => {
    const query = playSession([...firstRoom, ...secondRoom, 'undo', 'undo', 'redo', 'redo']);

    expect(query.wallSolids()).toHaveLength(8);
    expect(query.roomLabels().map((r) => [r.name, r.area])).toEqual([
      ['Room 1', 120],
      ['Room 2', 80],
    ]);
  });

  it('forgets what could be redone after a new change', () => {
    const query = playSession([...firstRoom, 'undo', ...secondRoom, 'redo']);

    expect(query.roomLabels().map((r) => r.area)).toEqual([80]);
    expect(query.canRedo()).toBe(false);
  });

  it('says whether there is anything to undo or redo', () => {
    const fresh = playSession([]);
    expect([fresh.canUndo(), fresh.canRedo()]).toEqual([false, false]);

    const drawn = playSession(firstRoom);
    expect([drawn.canUndo(), drawn.canRedo()]).toEqual([true, false]);

    const undone = playSession([...firstRoom, 'undo']);
    expect([undone.canUndo(), undone.canRedo()]).toEqual([false, true]);
  });

  it('does nothing when there is nothing to undo or redo', () => {
    const query = playSession(['undo', 'redo', ...firstRoom, 'redo']);

    expect(query.wallSolids()).toHaveLength(4);
  });

  it('does not record a drag that makes no room', () => {
    const query = playSession([...firstRoom, ...drawRoom(p(30, 30), p(30, 30)), 'undo']);

    expect(query.wallSolids()).toEqual([]);
  });

  it('keeps at least 100 steps', () => {
    const planId = playSession([]).activePlan().id;
    const renames: SessionStep[] = Array.from({ length: 101 }, (_, i) => ({
      command: { type: 'renamePlan', planId, name: `Plan ${i + 1}` },
    }));
    const undos: SessionStep[] = Array.from({ length: 100 }, () => 'undo');

    expect(playSession([...renames, ...undos]).activePlan().name).toBe('Plan 1');
  });
});

describe('a wall command that changes nothing', () => {
  it('leaves no undo step', () => {
    const query = playSession([...firstRoom, ...firstRoom, 'undo']);

    expect(query.wallSolids()).toEqual([]);
  });

  it('keeps what could be redone', () => {
    const query = playSession([...firstRoom, ...secondRoom, 'undo', ...firstRoom]);

    expect(query.canRedo()).toBe(true);
  });
});
