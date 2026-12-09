// @vitest-environment node
import { describe, it, expect } from 'vitest';

import { buildRemotePayload, parseRemotePayload } from '@/services/sync/file/wire';
import { mergeBookConfig, mergeNotes } from '@/services/sync/file/merge';
import { createTextboxNote, updateTextboxNote } from '@/services/textbox/notes';
import type { Book, BookConfig, BookNote } from '@/types/book';

// Textboxes ride the booknotes array through file sync (Google Drive, WebDAV…)
// like every other note: one box per note, merged by id and stamp.

const box = (id: string, page: number, text: string, now: number) =>
  createTextboxNote({
    id,
    page,
    x: 0.2,
    y: 0.3,
    fontSize: 0.022,
    color: '#1a1a1a',
    text,
    cfi: `epubcfi(/6/${(page + 1) * 2}!)`,
    now,
  });

const book = { hash: 'hash1', metaHash: 'meta1' } as Book;
const config = (booknotes: BookNote[], updatedAt = 1): BookConfig =>
  ({ updatedAt, booknotes }) as BookConfig;

describe('textbox notes over file sync', () => {
  it('round-trip the wire format with their geometry', () => {
    const note = box('tb1', 2, '中文筆記', 1000);
    const payload = buildRemotePayload(book, config([note]), 'device-a');
    const parsed = parseRemotePayload(JSON.stringify(payload))!;
    expect(parsed.booknotes).toEqual([note]);
    expect(parsed.booknotes[0]!.type).toBe('textbox');
    expect(parsed.booknotes[0]!.box).toEqual(note.box);
  });

  it('keeps both boxes when two devices each add one', () => {
    const local = config([box('from-windows', 1, 'A', 1000)], 10);
    const remoteNotes = [box('from-android', 5, 'B', 1100)];
    const remote = parseRemotePayload(
      JSON.stringify(buildRemotePayload(book, config(remoteNotes, 20), 'android')),
    )!;
    const { notes } = mergeBookConfig(local, remote);
    expect(notes.map((n) => n.id).sort()).toEqual(['from-android', 'from-windows']);
  });

  it('takes the newer edit of the same box', () => {
    const original = box('tb1', 1, 'old', 1000);
    const edited = updateTextboxNote(original, { text: 'new', x: 0.7 }, 2000);
    expect(mergeNotes([original], [edited])[0]).toEqual(edited);
    expect(mergeNotes([edited], [original])[0]).toEqual(edited);
  });
});
