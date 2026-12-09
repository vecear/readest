import type { BookNote } from '@/types/book';
import { nextBooknoteStamp } from '@/utils/booknoteStamp';

interface TextboxChange {
  /** The box before the change; null when the change created it. */
  before: BookNote | null;
  /** The box as written by the change (a tombstone for a deletion). */
  after: BookNote;
}

/**
 * Undo and redo for textbox edits. A step is never rewound in place: it is
 * written as a new change, stamped after the box's latest copy, so sync takes
 * the undo like any other edit.
 */
export class TextboxHistory {
  private done: TextboxChange[] = [];
  private undone: TextboxChange[] = [];

  record(before: BookNote | null, after: BookNote) {
    this.done.push({ before, after });
    this.undone = [];
  }

  clear() {
    this.done = [];
    this.undone = [];
  }

  /** The note to write to undo the last change, or null with nothing to undo. */
  undo(notes: BookNote[], now = Date.now()): BookNote | null {
    const change = this.done.pop();
    if (!change) return null;
    this.undone.push(change);
    return restore(change.before, change.after, notes, now);
  }

  /** The note to write to redo the last undone change, or null. */
  redo(notes: BookNote[], now = Date.now()): BookNote | null {
    const change = this.undone.pop();
    if (!change) return null;
    this.done.push(change);
    return restore(change.after, change.after, notes, now);
  }
}

/** `target` written over the box's current copy; a missing or deleted target tombstones it. */
const restore = (
  target: BookNote | null,
  fallback: BookNote,
  notes: BookNote[],
  now: number,
): BookNote => {
  const current = notes.find((note) => note.id === fallback.id) ?? fallback;
  const stamp = nextBooknoteStamp(current, now);
  if (!target || target.deletedAt) return { ...current, deletedAt: stamp };
  const { deletedAt: _deletedAt, ...live } = target;
  return { ...live, updatedAt: stamp };
};
