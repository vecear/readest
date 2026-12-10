// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { createTextboxNote, updateTextboxNote } from '@/services/textbox/notes';
import { resizeTextbox, type TextboxResizeStart } from '@/services/textbox/resize';
import { ptToFontSize } from '@/services/textbox/style';
import { minTextboxWidth } from '@/services/textbox/width';

// An A4 page (595 pt wide) shown 595 x 842 CSS px: 1 px = 1 pt.
const PAGE = { width: 595, height: 842 };
const WIDTH_PT = 595;
const pt = (size: number) => ptToFontSize(size, WIDTH_PT);

const start = (
  box: Partial<TextboxResizeStart['box']> = {},
  height = 26 / PAGE.height,
): TextboxResizeStart => ({
  box: { page: 0, x: 0.2, y: 0.3, w: 0.4, fontSize: pt(10), ...box },
  height,
  page: PAGE,
  widthPt: WIDTH_PT,
});

describe('resizeTextbox: side handles change the width only', () => {
  it('widens from the right edge, the left edge and the font left alone', () => {
    const s = start();
    const r = resizeTextbox(s, 'e', 59.5, 33);
    expect(r.x).toBeCloseTo(0.2);
    expect(r.y).toBeCloseTo(0.3);
    expect(r.w).toBeCloseTo(0.5);
    expect(r.fontSize).toBe(s.box.fontSize);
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

describe('resizeTextbox: corner handles scale the font and width together', () => {
  // The box is 238 x 26 px on screen.
  const box = start();
  const W = 0.4 * PAGE.width;
  const H = 26;

  it('grows from the bottom right corner with the top left corner held', () => {
    // Along the diagonal, to 1.5 times the size.
    const r = resizeTextbox(box, 'se', W * 0.5, H * 0.5);
    expect(r.x).toBeCloseTo(0.2);
    expect(r.y).toBeCloseTo(0.3);
    expect(r.w).toBeCloseTo(0.6);
    expect(r.fontSize).toBeCloseTo(pt(15));
  });

  it('shrinks from the top left corner with the bottom right corner held', () => {
    const r = resizeTextbox(box, 'nw', W * 0.25, H * 0.25);
    expect(r.w).toBeCloseTo(0.3);
    expect(r.fontSize).toBeCloseTo(pt(7.5));
    expect(r.x + r.w).toBeCloseTo(0.6);
    // The bottom stays put: the text is 3/4 as tall.
    expect(r.y + (H * 0.75) / PAGE.height).toBeCloseTo(0.3 + H / PAGE.height);
  });

  it('holds the bottom left corner for the top right handle', () => {
    const r = resizeTextbox(box, 'ne', W * 0.5, -H * 0.5);
    expect(r.x).toBeCloseTo(0.2);
    expect(r.w).toBeCloseTo(0.6);
    expect(r.y).toBeCloseTo(0.3 - (H * 0.5) / PAGE.height);
  });

  it('holds the top right corner for the bottom left handle', () => {
    const r = resizeTextbox(box, 'sw', -W * 0.5, H * 0.5);
    expect(r.x + r.w).toBeCloseTo(0.6);
    expect(r.w).toBeCloseTo(0.6);
    expect(r.y).toBeCloseTo(0.3);
  });

  it('takes any size in between, not only the offered ones', () => {
    const r = resizeTextbox(box, 'se', W * 0.13, H * 0.13);
    expect(r.fontSize).toBeCloseTo(pt(11.3));
  });

  it('keeps the font between the smallest and largest offered sizes', () => {
    const big = resizeTextbox(start({ x: 0, w: 0.2 }, 0.01), 'se', 2000, 2000);
    expect(big.fontSize).toBeCloseTo(pt(36));
    expect(big.w).toBeCloseTo(0.2 * 3.6);
    const small = resizeTextbox(box, 'se', -2000, -2000);
    expect(small.fontSize).toBeCloseTo(pt(6));
    expect(small.w).toBeCloseTo(0.4 * 0.6);
    expect(small.x).toBeCloseTo(0.2);
  });

  it('stops growing at the edges of the page', () => {
    const right = resizeTextbox(start({ x: 0.5, w: 0.4 }), 'se', 2000, 0);
    expect(right.x + right.w).toBeCloseTo(1);
    expect(right.fontSize).toBeCloseTo(pt(10 * (0.5 / 0.4)));
    const left = resizeTextbox(start({ x: 0.1, w: 0.4 }), 'nw', -2000, 0);
    expect(left.x).toBeCloseTo(0);
    expect(left.w).toBeCloseTo(0.5);
    const bottom = resizeTextbox(start({ y: 0.9 }, 0.05), 'se', 0, 2000);
    expect(bottom.y + 0.05 * (bottom.w / 0.4)).toBeCloseTo(1);
  });

  it('leaves the box as it was for a move across the diagonal', () => {
    // Perpendicular to the (W, H) diagonal.
    const r = resizeTextbox(box, 'se', -H, W);
    expect(r.w).toBeCloseTo(0.4);
    expect(r.fontSize).toBeCloseTo(pt(10));
  });
});
