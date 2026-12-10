// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { createTextboxNote, updateTextboxNote } from '@/services/textbox/notes';
import { DEFAULT_TEXTBOX_WIDTH } from '@/services/textbox/model';
import { MIN_TEXTBOX_CHARS, minTextboxWidth } from '@/services/textbox/width';

// 10 pt on an A4 page (595 pt wide), as the toolbar sets it.
const FONT = 10 / 595;

const make = (x: number, w?: number) =>
  createTextboxNote({
    id: 'tb',
    page: 0,
    x,
    y: 0.4,
    ...(w !== undefined && { w }),
    fontSize: FONT,
    color: '#e11d48',
    text: '測試文字框寬度',
    cfi: 'epubcfi(/6/2!)',
    now: 1,
  });

describe('minTextboxWidth', () => {
  it('is about two characters of the box font', () => {
    expect(MIN_TEXTBOX_CHARS).toBe(2);
    expect(minTextboxWidth(FONT)).toBeCloseTo(Math.max(0.05, 2 * FONT), 4);
  });

  it('never exceeds the page', () => {
    expect(minTextboxWidth(0.5)).toBe(1);
  });
});

describe('textbox width near the page edge (spread gutter bug)', () => {
  it('keeps the default width for a box tapped by the right edge, moved left to fit', () => {
    const note = make(0.98);
    expect(note.box!.w).toBeCloseTo(DEFAULT_TEXTBOX_WIDTH, 4);
    expect(note.box!.x + note.box!.w).toBeLessThanOrEqual(1);
    expect(note.box!.x).toBeCloseTo(1 - DEFAULT_TEXTBOX_WIDTH, 4);
  });

  it('never narrows a box below two characters', () => {
    const note = make(0.5, 0.01);
    expect(note.box!.w).toBeGreaterThanOrEqual(minTextboxWidth(FONT) - 1e-4);
  });

  it('widens a box saved too narrow when it is next changed', () => {
    const narrow = { ...make(0.2), box: { page: 0, x: 0.94, y: 0.4, w: 0.06, fontSize: FONT } };
    const fixed = updateTextboxNote(narrow, {}, 5);
    expect(fixed.box!.w).toBeGreaterThanOrEqual(minTextboxWidth(FONT) - 1e-4);
    expect(fixed.box!.x + fixed.box!.w).toBeLessThanOrEqual(1);
  });
});
