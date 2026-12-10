// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { createTextboxNote, updateTextboxNote } from '@/services/textbox/notes';
import {
  handleCursor,
  resizeTextbox,
  TEXTBOX_HANDLES,
  type TextboxResizeStart,
} from '@/services/textbox/resize';
import { ptToFontSize } from '@/services/textbox/style';
import { minTextboxWidth } from '@/services/textbox/width';

// An A4 page (595 pt wide) shown 595 x 842 CSS px: 1 px = 1 pt.
const PAGE = { width: 595, height: 842 };
const WIDTH_PT = 595;
const pt = (size: number) => ptToFontSize(size, WIDTH_PT);
const px = (n: number) => n / PAGE.height;

// 400 px of 10 pt text in 13 px lines: two lines in the 238 px wide box.
const LINE = 13;
const textHeight = (w: number) => px(Math.ceil(400 / (w * PAGE.width)) * LINE);

const start = (box: Partial<TextboxResizeStart['box']> = {}): TextboxResizeStart => ({
  box: { page: 0, x: 0.2, y: 0.3, w: 0.4, fontSize: pt(10), ...box },
  page: PAGE,
  contentHeight: textHeight,
});

describe('TEXTBOX_HANDLES', () => {
  it('offers the four corners and the middle of each side', () => {
    expect([...TEXTBOX_HANDLES].sort()).toEqual(['e', 'n', 'ne', 'nw', 's', 'se', 'sw', 'w']);
  });

  it('gives each grip the cursor of the way it pulls', () => {
    expect(handleCursor('n')).toBe('ns-resize');
    expect(handleCursor('s')).toBe('ns-resize');
    expect(handleCursor('e')).toBe('ew-resize');
    expect(handleCursor('w')).toBe('ew-resize');
    expect(handleCursor('nw')).toBe('nwse-resize');
    expect(handleCursor('se')).toBe('nwse-resize');
    expect(handleCursor('ne')).toBe('nesw-resize');
    expect(handleCursor('sw')).toBe('nesw-resize');
  });
});

describe('resizeTextbox never changes the font', () => {
  it.each(TEXTBOX_HANDLES.map((h) => [h]))('%s leaves the font size out', (handle) => {
    for (const [dx, dy] of [
      [80, 60],
      [-80, -60],
      [2000, -2000],
    ] as const) {
      const r = resizeTextbox(start(), handle, dx, dy);
      expect('fontSize' in r).toBe(false);
    }
  });
});

describe('resizeTextbox: side handles change the width only', () => {
  it('widens from the right edge, the left edge and the height left alone', () => {
    const r = resizeTextbox(start(), 'e', 59.5, 33);
    expect(r.x).toBeCloseTo(0.2);
    expect(r.y).toBeCloseTo(0.3);
    expect(r.w).toBeCloseTo(0.5);
    expect(r.h).toBeUndefined();
  });

  it('narrows from the right edge down to the minimum width, then stops there', () => {
    const r = resizeTextbox(start(), 'e', -1000, 0);
    expect(r.x).toBeCloseTo(0.2);
    expect(r.w).toBeCloseTo(minTextboxWidth(pt(10)));
  });

  it('keeps a box already at its minimum where it is when narrowed further', () => {
    const min = minTextboxWidth(pt(36));
    const r = resizeTextbox(start({ w: min, fontSize: pt(36) }), 'e', -90, 0);
    expect(r.w).toBeCloseTo(min);
    expect(r.x).toBeCloseTo(0.2);
  });

  it('stops the right edge at the edge of the page instead of moving the box', () => {
    const s = start({ x: 0.6, w: 0.3 });
    const r = resizeTextbox(s, 'e', 400, 0);
    expect(r.x).toBeCloseTo(0.6);
    expect(r.w).toBeCloseTo(0.4);
    // Saved as is: the store's own fitting leaves it in place.
    const saved = updateTextboxNote(
      createTextboxNote({
        id: 'a',
        ...s.box,
        color: '#000',
        text: 'x',
        cfi: 'epubcfi(/6/2!)',
        now: 1,
      }),
      r,
      2,
    );
    expect(saved.box.x).toBeCloseTo(0.6);
    expect(saved.box.w).toBeCloseTo(0.4);
  });

  it('moves the left edge with the right edge held', () => {
    const r = resizeTextbox(start(), 'w', -59.5, 20);
    expect(r.x).toBeCloseTo(0.1);
    expect(r.w).toBeCloseTo(0.5);
    expect(r.x + r.w).toBeCloseTo(0.6);
    expect(r.y).toBeCloseTo(0.3);
  });

  it('stops the left edge at the page and at the minimum width', () => {
    const far = resizeTextbox(start(), 'w', -1000, 0);
    expect(far.x).toBe(0);
    expect(far.w).toBeCloseTo(0.6);
    const near = resizeTextbox(start(), 'w', 1000, 0);
    expect(near.w).toBeCloseTo(minTextboxWidth(pt(10)));
    expect(near.x + near.w).toBeCloseTo(0.6);
  });
});

describe('resizeTextbox: top and bottom handles change the height only', () => {
  it('pulls the bottom edge down with the top held', () => {
    const r = resizeTextbox(start(), 's', 30, 100);
    expect(r.x).toBeCloseTo(0.2);
    expect(r.w).toBeCloseTo(0.4);
    expect(r.y).toBeCloseTo(0.3);
    expect(r.h).toBeCloseTo(px(26 + 100));
  });

  it('grows from a set height, not from the text', () => {
    const r = resizeTextbox(start({ h: px(200) }), 's', 0, -50);
    expect(r.h).toBeCloseTo(px(150));
  });

  it('stops at the text when pulled shorter than it', () => {
    const r = resizeTextbox(start({ h: px(200) }), 's', 0, -1000);
    expect(r.h).toBeCloseTo(px(26));
    expect(r.y).toBeCloseTo(0.3);
  });

  it('is never shorter than one line, even with no text', () => {
    const r = resizeTextbox({ ...start(), contentHeight: () => 0 }, 's', 0, -1000);
    expect(r.h).toBeCloseTo(px(LINE));
  });

  it('stops the bottom edge at the bottom of the page', () => {
    const r = resizeTextbox(start({ y: 0.8 }), 's', 0, 2000);
    expect(r.y).toBeCloseTo(0.8);
    expect(r.h).toBeCloseTo(0.2);
  });

  it('pulls the top edge up with the bottom held', () => {
    const r = resizeTextbox(start(), 'n', 0, -100);
    expect(r.y).toBeCloseTo(0.3 - px(100));
    expect(r.h).toBeCloseTo(px(126));
    expect(r.y + r.h!).toBeCloseTo(0.3 + px(26));
    expect(r.w).toBeCloseTo(0.4);
  });

  it('stops the top edge at the text and at the top of the page', () => {
    const low = resizeTextbox(start({ h: px(200) }), 'n', 0, 1000);
    expect(low.h).toBeCloseTo(px(26));
    expect(low.y + low.h!).toBeCloseTo(0.3 + px(200));
    const high = resizeTextbox(start(), 'n', 0, -5000);
    expect(high.y).toBe(0);
    expect(high.h).toBeCloseTo(0.3 + px(26));
  });
});

describe('resizeTextbox: corner handles change width and height together', () => {
  it('grows from the bottom right corner with the top left corner held', () => {
    const r = resizeTextbox(start(), 'se', 59.5, 100);
    expect(r.x).toBeCloseTo(0.2);
    expect(r.y).toBeCloseTo(0.3);
    expect(r.w).toBeCloseTo(0.5);
    expect(r.h).toBeCloseTo(px(126));
  });

  it('holds the bottom right corner for the top left handle', () => {
    const r = resizeTextbox(start(), 'nw', -59.5, -100);
    expect(r.x).toBeCloseTo(0.1);
    expect(r.w).toBeCloseTo(0.5);
    expect(r.x + r.w).toBeCloseTo(0.6);
    expect(r.y + r.h!).toBeCloseTo(0.3 + px(26));
  });

  it('holds the bottom left corner for the top right handle', () => {
    const r = resizeTextbox(start(), 'ne', 59.5, -50);
    expect(r.x).toBeCloseTo(0.2);
    expect(r.w).toBeCloseTo(0.5);
    expect(r.y).toBeCloseTo(0.3 - px(50));
    expect(r.y + r.h!).toBeCloseTo(0.3 + px(26));
  });

  it('holds the top right corner for the bottom left handle', () => {
    const r = resizeTextbox(start(), 'sw', -59.5, 50);
    expect(r.x + r.w).toBeCloseTo(0.6);
    expect(r.w).toBeCloseTo(0.5);
    expect(r.y).toBeCloseTo(0.3);
    expect(r.h).toBeCloseTo(px(76));
  });

  it('keeps the height at least that of the text at the new width', () => {
    // Narrowed to 119 px, the text takes four lines.
    const r = resizeTextbox(start(), 'se', -119, -1000);
    expect(r.w).toBeCloseTo(0.2);
    expect(r.h).toBeCloseTo(px(4 * LINE));
    const top = resizeTextbox(start(), 'ne', -119, 1000);
    expect(top.h).toBeCloseTo(px(4 * LINE));
    // The bottom stays put.
    expect(top.y + top.h!).toBeCloseTo(0.3 + px(26));
  });

  it('stops at the edges of the page', () => {
    const r = resizeTextbox(start({ x: 0.5, y: 0.8 }), 'se', 2000, 2000);
    expect(r.x + r.w).toBeCloseTo(1);
    expect(r.y + r.h!).toBeCloseTo(1);
    const l = resizeTextbox(start({ x: 0.1 }), 'nw', -2000, -2000);
    expect(l.x).toBe(0);
    expect(l.y).toBe(0);
    expect(l.x + l.w).toBeCloseTo(0.5);
    expect(l.h).toBeCloseTo(0.3 + px(26));
  });
});
