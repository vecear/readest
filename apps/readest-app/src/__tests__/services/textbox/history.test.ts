// @vitest-environment node
import { describe, it, expect } from 'vitest';

import { TextboxHistory } from '@/services/textbox/history';
import { createTextboxNote, deleteTextboxNote, updateTextboxNote } from '@/services/textbox/notes';
import { incomingNoteWins } from '@/utils/booknoteStamp';

const make = () =>
  createTextboxNote({
    id: 'tb1',
    page: 0,
    x: 0.1,
    y: 0.1,
    fontSize: 0.02,
    color: '#000',
    text: 'first',
    cfi: 'epubcfi(/6/2!)',
    now: 1000,
  });

describe('TextboxHistory', () => {
  it('undoes a new box by tombstoning it, and redoes it back', () => {
    const history = new TextboxHistory();
    const created = make();
    history.record(null, created);
    const undone = history.undo([created], 2000)!;
    expect(undone.deletedAt).toBe(2000);
    expect(incomingNoteWins(created, undone)).toBe(true);
    const redone = history.redo([undone], 3000)!;
    expect(redone.deletedAt).toBeFalsy();
    expect(redone.note).toBe('first');
    expect(incomingNoteWins(undone, redone)).toBe(true);
  });

  it('undoes an edit back to the old text with a newer stamp', () => {
    const history = new TextboxHistory();
    const created = make();
    const edited = updateTextboxNote(created, { text: 'second' }, 2000);
    history.record(created, edited);
    const undone = history.undo([edited], 3000)!;
    expect(undone.note).toBe('first');
    expect(undone.updatedAt).toBe(3000);
  });

  it('undoes a deletion by restoring the box', () => {
    const history = new TextboxHistory();
    const created = make();
    const gone = deleteTextboxNote(created, 2000);
    history.record(created, gone);
    const restored = history.undo([gone], 3000)!;
    expect(restored.deletedAt).toBeFalsy();
    expect(restored.updatedAt).toBeGreaterThan(2000);
    expect(incomingNoteWins(gone, restored)).toBe(true);
  });

  it('has nothing to undo or redo when empty, and a new change clears redo', () => {
    const history = new TextboxHistory();
    expect(history.undo([], 1)).toBeNull();
    expect(history.redo([], 1)).toBeNull();
    const created = make();
    history.record(null, created);
    history.undo([created], 2000);
    history.record(null, { ...created, id: 'tb2' });
    expect(history.redo([], 3000)).toBeNull();
  });
});
