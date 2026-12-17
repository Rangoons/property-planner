import { describe, expect, it } from 'vitest';
import { createEditor } from './editor';
import { exportStatus } from './exportReminder';
import { drawRoom, play, sequentialIds } from './testing/session';

const p = (x: number, y: number) => ({ x, y });
const day = 24 * 60 * 60 * 1000;
const exportedAt = new Date('2026-03-01T12:00:00Z');
const later = (days: number, extraMs = 0) => new Date(exportedAt.getTime() + days * day + extraMs);

function project({ withWork, exported }: { withWork: boolean; exported: boolean }) {
  const editor = createEditor({ newId: sequentialIds() });
  play(editor, [{ command: { type: 'cancelSetup' } }]);
  if (withWork) play(editor, drawRoom(p(0, 0), p(13, 10.5)));
  if (exported) editor.markExported(exportedAt.toISOString());
  return editor.query.project();
}

describe('the menu’s export line', () => {
  it('says Never before the first export', () => {
    expect(exportStatus(project({ withWork: true, exported: false }), later(0)).label).toBe('Last exported: Never');
  });

  it('counts whole days since the last export', () => {
    const exported = project({ withWork: true, exported: true });
    expect(exportStatus(exported, later(0, 5 * 60 * 1000)).label).toBe('Last exported today');
    expect(exportStatus(exported, later(1, 1)).label).toBe('Last exported 1 day ago');
    expect(exportStatus(exported, later(3, 1)).label).toBe('Last exported 3 days ago');
  });
});

describe('the export reminder', () => {
  it('appears seven days after the last export', () => {
    const exported = project({ withWork: true, exported: true });
    expect(exportStatus(exported, later(7, -1)).remind).toBe(false);
    expect(exportStatus(exported, later(7)).remind).toBe(true);
  });

  it('does not appear when there is no work to lose', () => {
    expect(exportStatus(project({ withWork: false, exported: true }), later(30)).remind).toBe(false);
    expect(exportStatus(project({ withWork: false, exported: false }), later(30)).remind).toBe(false);
  });

  it('stays away for a week after it is dismissed', () => {
    const exported = project({ withWork: true, exported: true });
    const dismissedAt = later(8).toISOString();
    expect(exportStatus(exported, later(14), dismissedAt).remind).toBe(false);
    expect(exportStatus(exported, later(15), dismissedAt).remind).toBe(true);
  });

  it('counts from when the reminder clock started when there has never been an export', () => {
    const neverExported = project({ withWork: true, exported: false });
    const startedAt = exportedAt.toISOString();
    expect(exportStatus(neverExported, later(6), startedAt).remind).toBe(false);
    expect(exportStatus(neverExported, later(7), startedAt).remind).toBe(true);
  });
});

describe('unreadable dates', () => {
  it('treats an unparseable last export as never exported', () => {
    const damaged = { ...project({ withWork: true, exported: false }), lastExportedAt: 'yesterday-ish' };
    expect(exportStatus(damaged, later(0)).label).toBe('Last exported: Never');
  });

  it('ignores an unparseable snooze, so the reminder still comes', () => {
    expect(exportStatus(project({ withWork: true, exported: false }), later(0), 'garbage').remind).toBe(true);
  });
});
