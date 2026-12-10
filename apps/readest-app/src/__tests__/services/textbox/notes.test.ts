// @vitest-environment node
import { describe, it, expect } from 'vitest';

import {
  createTextboxNote,
  deleteTextboxNote,
  isTextboxNote,
  textboxesOnPage,
  updateTextboxNote,
  upsertBooknote,
} from '@/services/textbox/notes';
import { TEXTBOX_FONT_SIZES } from '@/services/textbox/model';
import type { BookNote } from '@/types/book';

const PAGE_CFI = 'epubcfi(/6/8!)';

const make = (overrides: Partial<Parameters<typeof createTextboxNote>[0]> = {}) =>
  createTextboxNote({
    id: 'tb1',
    page: 3,
    x: 0.25,
    y: 0.5,
    fontSize: TEXTBOX_FONT_SIZES.medium,
    color: '#1f6feb',
    text: '筆記',
    cfi: PAGE_CFI,
    now: 1000,
    ...overrides,
  });

describe('createTextboxNote', () => {
  it('makes one textbox booknote on its page, with normalized geometry', () => {
    const note = make();
    expect(note.type).toBe('textbox');
    expect(note.id).toBe('tb1');
    expect(note.note).toBe('筆記');
    expect(note.cfi).toBe(PAGE_CFI);
    expect(note.color).toBe('#1f6feb');
    // `page` is the 1-based page number, as on every other booknote.
    expect(note.page).toBe(4);
    expect(note.box!.page).toBe(3);
    for (const v of [note.box!.x, note.box!.y, note.box!.w, note.box!.fontSize]) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
    expect(note.box!.x).toBe(0.25);
    expect(note.box!.y).toBe(0.5);
    expect(note.createdAt).toBe(1000);
    expect(note.updatedAt).toBe(1000);
    expect(note.deletedAt).toBeUndefined();
  });

  it('keeps a box made off the page edge on the page', () => {
    const note = make({ x: 1.4, y: -0.2 });
    expect(note.box!.x).toBeLessThanOrEqual(1);
    expect(note.box!.y).toBe(0);
    // A box near the right edge narrows to fit instead of running off the page.
    expect(note.box!.x + note.box!.w).toBeLessThanOrEqual(1);
    expect(note.box!.w).toBeGreaterThan(0);
  });

  it('rounds geometry the way ink points are stored', () => {
    const note = make({ x: 0.123456789, y: 0.987654321 });
    expect(note.box!.x).toBe(0.1235);
    expect(note.box!.y).toBe(0.9877);
  });
});

describe('updateTextboxNote', () => {
  it('changes the text and stamps the edit after the last change', () => {
    const note = make();
    const edited = updateTextboxNote(note, { text: '改過' }, 2000);
    expect(edited.note).toBe('改過');
    expect(edited.updatedAt).toBe(2000);
    expect(edited.createdAt).toBe(1000);
    expect(note.note).toBe('筆記');
  });

  it('stamps after a pulled note whose server clock runs ahead', () => {
    const note = { ...make(), updatedAt: 5000 };
    expect(updateTextboxNote(note, { text: 'x' }, 2000).updatedAt).toBe(5001);
  });

  it('moves, resizes text and recolors within the page', () => {
    const note = make();
    const moved = updateTextboxNote(
      note,
      { x: 0.6, y: 1.3, fontSize: TEXTBOX_FONT_SIZES.large, color: '#c2410c' },
      2000,
    );
    expect(moved.box!.x).toBe(0.6);
    expect(moved.box!.y).toBe(1);
    expect(moved.box!.fontSize).toBe(TEXTBOX_FONT_SIZES.large);
    expect(moved.color).toBe('#c2410c');
    expect(moved.box!.page).toBe(3);
    expect(moved.box!.x + moved.box!.w).toBeLessThanOrEqual(1);
  });

  it('moves a box onto another page, with that page number and anchor', () => {
    const moved = updateTextboxNote(make(), { page: 4, x: 0.1, y: 0.2, cfi: 'epubcfi(/6/10!)' });
    expect(moved.box!.page).toBe(4);
    expect(moved.page).toBe(5);
    expect(moved.cfi).toBe('epubcfi(/6/10!)');
    expect(moved.box!.x).toBe(0.1);
  });

  it('stores no height on a box that was never given one', () => {
    const note = make();
    expect('h' in note.box!).toBe(false);
    const moved = updateTextboxNote(note, { x: 0.3, w: 0.4, fontSize: 0.03 }, 2000);
    expect('h' in moved.box!).toBe(false);
  });

  it('keeps a set height, rounded, through later edits', () => {
    const tall = updateTextboxNote(make(), { y: 0.4, h: 0.123456789 }, 2000);
    expect(tall.box!.h).toBe(0.1235);
    expect(tall.box!.y).toBe(0.4);
    const restyled = updateTextboxNote(tall, { fontSize: TEXTBOX_FONT_SIZES.large }, 3000);
    expect(restyled.box!.h).toBe(0.1235);
    expect(restyled.box!.w).toBe(tall.box!.w);
  });
});

describe('deleteTextboxNote', () => {
  it('tombstones the note so the deletion syncs', () => {
    const note = make();
    const gone = deleteTextboxNote(note, 3000);
    expect(gone.deletedAt).toBe(3000);
    expect(gone.id).toBe(note.id);
  });
});

describe('isTextboxNote and textboxesOnPage', () => {
  const highlight: BookNote = {
    id: 'h1',
    type: 'annotation',
    cfi: PAGE_CFI,
    note: '',
    createdAt: 1,
    updatedAt: 1,
  };

  it('rejects a textbox whose geometry is missing or malformed', () => {
    expect(isTextboxNote(make())).toBe(true);
    expect(isTextboxNote(highlight)).toBe(false);
    expect(isTextboxNote({ ...make(), box: undefined })).toBe(false);
    expect(
      isTextboxNote({ ...make(), box: { page: 1, x: 'a', y: 0, w: 0.2, fontSize: 0.02 } as never }),
    ).toBe(false);
  });

  it('takes a box with or without a height, but not a broken one', () => {
    const box = make().box!;
    expect(isTextboxNote({ ...make(), box: { ...box, h: 0.2 } })).toBe(true);
    for (const h of [0, -0.1, Number.NaN, Number.POSITIVE_INFINITY, '0.2', null]) {
      expect(isTextboxNote({ ...make(), box: { ...box, h } as never })).toBe(false);
    }
  });

  it('lists the live, non-blank textboxes of one page', () => {
    const notes = [
      highlight,
      make({ id: 'a', page: 3 }),
      make({ id: 'b', page: 4 }),
      deleteTextboxNote(make({ id: 'c', page: 3 }), 2000),
      make({ id: 'd', page: 3, text: '   ' }),
    ];
    expect(textboxesOnPage(notes, 3).map((n) => n.id)).toEqual(['a']);
  });
});

describe('upsertBooknote', () => {
  it('replaces a note by id and appends a new one, never mutating', () => {
    const a = make({ id: 'a' });
    const b = make({ id: 'b' });
    const notes = [a];
    const edited = updateTextboxNote(a, { text: 'new' }, 2000);
    expect(upsertBooknote(notes, edited)).toEqual([edited]);
    expect(upsertBooknote(notes, b)).toEqual([a, b]);
    expect(notes).toEqual([a]);
  });
});

describe('text box background (box.bg)', () => {
  it('stores no bg key on a box made without one, so old data is unchanged', () => {
    expect(make().box).not.toHaveProperty('bg');
    expect(make({ bg: false }).box).not.toHaveProperty('bg');
  });

  it('stores bg: true on a box made with a background', () => {
    expect(make({ bg: true }).box.bg).toBe(true);
  });

  it('turns the background on and off, dropping the key when off', () => {
    const on = updateTextboxNote(make(), { bg: true }, 2000);
    expect(on.box.bg).toBe(true);
    const off = updateTextboxNote(on, { bg: false }, 3000);
    expect(off.box).not.toHaveProperty('bg');
  });

  it('keeps the background through moves, resizes and text edits', () => {
    const note = make({ bg: true });
    const moved = updateTextboxNote(note, { x: 0.1, y: 0.2, w: 0.4, h: 0.1, text: 'x' }, 2000);
    expect(moved.box.bg).toBe(true);
    const restyled = updateTextboxNote(moved, { color: '#000000', fontSize: 0.03 }, 3000);
    expect(restyled.box.bg).toBe(true);
  });

  it('accepts a box with or without bg, but not a malformed one', () => {
    const box = make().box!;
    expect(isTextboxNote({ ...make(), box: { ...box, bg: true } })).toBe(true);
    expect(isTextboxNote(make())).toBe(true);
    for (const bg of ['yes', 1, null]) {
      expect(isTextboxNote({ ...make(), box: { ...box, bg } as never })).toBe(false);
    }
  });
});

describe('text box background color and opacity (box.bgColor, box.bgOpacity)', () => {
  it('stores neither on a box made without them, so old data is unchanged', () => {
    const box = make({ bg: true }).box;
    expect(box).not.toHaveProperty('bgColor');
    expect(box).not.toHaveProperty('bgOpacity');
  });

  it('stores a color (lower case) and an opacity a box is made with', () => {
    const box = make({ bg: true, bgColor: '#FEF9C3', bgOpacity: 0.5 }).box;
    expect(box.bgColor).toBe('#fef9c3');
    expect(box.bgOpacity).toBe(0.5);
  });

  it('sets, keeps and clears them through updates', () => {
    const on = updateTextboxNote(make({ bg: true }), { bgColor: '#dcfce7', bgOpacity: 0.4 }, 2000);
    expect(on.box).toMatchObject({ bg: true, bgColor: '#dcfce7', bgOpacity: 0.4 });
    const moved = updateTextboxNote(on, { x: 0.1, y: 0.2, text: 'x', color: '#000000' }, 3000);
    expect(moved.box).toMatchObject({ bgColor: '#dcfce7', bgOpacity: 0.4 });
    // An empty color goes back to the page's color.
    const page = updateTextboxNote(moved, { bgColor: '' }, 4000);
    expect(page.box).not.toHaveProperty('bgColor');
    expect(page.box.bgOpacity).toBe(0.4);
  });

  it('keeps them while the backing is off, for when it is turned back on', () => {
    const on = make({ bg: true, bgColor: '#e0f2fe', bgOpacity: 0.6 });
    const off = updateTextboxNote(on, { bg: false }, 2000);
    expect(off.box).not.toHaveProperty('bg');
    expect(off.box).toMatchObject({ bgColor: '#e0f2fe', bgOpacity: 0.6 });
    const back = updateTextboxNote(off, { bg: true }, 3000);
    expect(back.box).toMatchObject({ bg: true, bgColor: '#e0f2fe', bgOpacity: 0.6 });
  });

  it('ignores malformed values, keeping what the box had', () => {
    const note = make({ bg: true, bgColor: '#fce7f3', bgOpacity: 0.7 });
    for (const bgColor of ['red', '#12345', 'rgb(0,0,0)', '#gggggg']) {
      expect(updateTextboxNote(note, { bgColor }, 2000).box.bgColor).toBe('#fce7f3');
    }
    for (const bgOpacity of [-0.1, 1.5, Number.NaN, Infinity]) {
      expect(updateTextboxNote(note, { bgOpacity }, 2000).box.bgOpacity).toBe(0.7);
    }
    expect(make({ bg: true, bgColor: 'blue', bgOpacity: 2 }).box).not.toHaveProperty('bgColor');
    expect(make({ bg: true, bgColor: 'blue', bgOpacity: 2 }).box).not.toHaveProperty('bgOpacity');
  });

  it('drops malformed stored values on the next update', () => {
    const note = make({ bg: true });
    const broken = { ...note, box: { ...note.box, bgColor: 'nope', bgOpacity: 'x' } } as never;
    const fixed = updateTextboxNote(broken, { x: 0.3 }, 2000);
    expect(fixed.box).not.toHaveProperty('bgColor');
    expect(fixed.box).not.toHaveProperty('bgOpacity');
  });

  it('still accepts a box whose stored color or opacity is malformed (they are ignored)', () => {
    const note = make({ bg: true });
    expect(isTextboxNote({ ...note, box: { ...note.box, bgColor: 'nope' } } as never)).toBe(true);
    expect(isTextboxNote({ ...note, box: { ...note.box, bgOpacity: 7 } } as never)).toBe(true);
  });
});
