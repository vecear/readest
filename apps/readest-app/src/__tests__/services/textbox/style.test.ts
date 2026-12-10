// @vitest-environment node
import { describe, expect, it } from 'vitest';

import {
  DEFAULT_TEXTBOX_COLOR,
  DEFAULT_TEXTBOX_PT,
  EINK_TEXTBOX_COLOR,
  FALLBACK_PAGE_WIDTH_PT,
  TEXTBOX_COLORS,
  TEXTBOX_COLOR_NAMES,
  TEXTBOX_FONT_PTS,
  fontSizeToPt,
  nearestPt,
  pageWidthFromViewport,
  ptToFontSize,
  stepPt,
  textboxColorFor,
} from '@/services/textbox/style';

/** WCAG 2 contrast ratio of a #rrggbb color against white. */
const contrastOnWhite = (hex: string) => {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
  return 1.05 / (luminance + 0.05);
};

describe('text box font sizes in points', () => {
  it('offers at least eight sizes, small ones included, in rising order', () => {
    expect(TEXTBOX_FONT_PTS.length).toBeGreaterThanOrEqual(8);
    expect(TEXTBOX_FONT_PTS).toContain(6);
    expect(TEXTBOX_FONT_PTS).toContain(8);
    expect([...TEXTBOX_FONT_PTS].sort((a, b) => a - b)).toEqual([...TEXTBOX_FONT_PTS]);
    expect(new Set(TEXTBOX_FONT_PTS).size).toBe(TEXTBOX_FONT_PTS.length);
  });

  it('defaults to 10 pt, one of the offered sizes', () => {
    expect(DEFAULT_TEXTBOX_PT).toBe(10);
    expect(TEXTBOX_FONT_PTS).toContain(DEFAULT_TEXTBOX_PT);
  });

  it('stores a size as a fraction of the page width in points', () => {
    // US Letter is 612 pt wide: 8 pt there is 8/612 of the page width.
    expect(ptToFontSize(8, 612)).toBeCloseTo(8 / 612, 10);
    expect(ptToFontSize(12, 595)).toBeCloseTo(12 / 595, 10);
  });

  it('reads a stored fraction back as points on the same page', () => {
    expect(fontSizeToPt(ptToFontSize(14, 612), 612)).toBeCloseTo(14, 10);
    expect(fontSizeToPt(0.02, 600)).toBeCloseTo(12, 10);
  });

  it('falls back to the A4 width for a page without a size', () => {
    expect(FALLBACK_PAGE_WIDTH_PT).toBe(595);
    expect(ptToFontSize(10, Number.NaN)).toBeCloseTo(10 / 595, 10);
    expect(ptToFontSize(10, 0)).toBeCloseTo(10 / 595, 10);
    expect(fontSizeToPt(10 / 595, -1)).toBeCloseTo(10, 10);
  });

  it('picks the nearest offered size for any value', () => {
    expect(nearestPt(10)).toBe(10);
    expect(nearestPt(10.4)).toBe(10);
    expect(nearestPt(13.2)).toBe(14);
    expect(nearestPt(12.9)).toBe(12);
    expect(nearestPt(2)).toBe(TEXTBOX_FONT_PTS[0]);
    expect(nearestPt(400)).toBe(TEXTBOX_FONT_PTS[TEXTBOX_FONT_PTS.length - 1]);
    // An old medium box (0.022 of a 612 pt page = 13.5 pt).
    expect(nearestPt(fontSizeToPt(0.022, 612))).toBe(14);
    expect(nearestPt(Number.NaN)).toBe(DEFAULT_TEXTBOX_PT);
  });

  it('steps one offered size up or down, stopping at the ends', () => {
    expect(stepPt(10, 1)).toBe(11);
    expect(stepPt(12, 1)).toBe(14);
    expect(stepPt(14, -1)).toBe(12);
    expect(stepPt(TEXTBOX_FONT_PTS[0]!, -1)).toBe(TEXTBOX_FONT_PTS[0]);
    const last = TEXTBOX_FONT_PTS[TEXTBOX_FONT_PTS.length - 1]!;
    expect(stepPt(last, 1)).toBe(last);
    // An off-list value steps from its nearest size.
    expect(stepPt(13.2, 1)).toBe(16);
  });
});

describe('page width from the page document', () => {
  it('reads the width from a PDF page viewport meta', () => {
    expect(pageWidthFromViewport('width=612, height=792')).toBe(612);
    expect(pageWidthFromViewport('width=595.276,height=841.89')).toBeCloseTo(595.276);
  });

  it('gives nothing for a missing or sizeless viewport', () => {
    expect(pageWidthFromViewport(null)).toBeNull();
    expect(pageWidthFromViewport('')).toBeNull();
    expect(pageWidthFromViewport('width=device-width, minimum-scale=0.1')).toBeNull();
    expect(pageWidthFromViewport('width=0, height=0')).toBeNull();
  });
});

describe('text box colors', () => {
  it('offers at least twelve distinct colors with red as the default', () => {
    expect(TEXTBOX_COLORS.length).toBeGreaterThanOrEqual(12);
    expect(new Set(TEXTBOX_COLORS.map((c) => c.toLowerCase())).size).toBe(TEXTBOX_COLORS.length);
    for (const color of TEXTBOX_COLORS) expect(color).toMatch(/^#[0-9a-f]{6}$/);
    expect(DEFAULT_TEXTBOX_COLOR).toBe('#e11d48');
    expect(TEXTBOX_COLORS).toContain(DEFAULT_TEXTBOX_COLOR);
  });

  it('keeps every color readable as small text on a white page (4.5:1)', () => {
    for (const color of TEXTBOX_COLORS) {
      expect(contrastOnWhite(color), color).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('uses the darker shade of the four colors that were too light', () => {
    // #ea580c, #ca8a04, #16a34a and #0891b2 measured 2.9-3.7:1 on white.
    for (const light of ['#ea580c', '#ca8a04', '#16a34a', '#0891b2']) {
      expect(TEXTBOX_COLORS).not.toContain(light);
    }
    for (const dark of ['#c2410c', '#a16207', '#15803d', '#0e7490']) {
      expect(TEXTBOX_COLORS).toContain(dark);
    }
  });

  it('names every color, for its button label', () => {
    for (const color of TEXTBOX_COLORS) expect(TEXTBOX_COLOR_NAMES[color]).toMatch(/^[A-Z]/);
  });
});

describe('text box color on e-ink', () => {
  it('writes in near black on black-and-white e-ink, whatever was picked', () => {
    expect(EINK_TEXTBOX_COLOR).toBe('#1a1a1a');
    expect(textboxColorFor('#e11d48', { isEink: true, isColorEink: false })).toBe('#1a1a1a');
    expect(textboxColorFor(undefined, { isEink: true })).toBe('#1a1a1a');
  });

  it('keeps the picked color, or red by default, elsewhere', () => {
    expect(textboxColorFor('#2563eb', { isEink: false })).toBe('#2563eb');
    expect(textboxColorFor('#2563eb', { isEink: true, isColorEink: true })).toBe('#2563eb');
    expect(textboxColorFor('', {})).toBe(DEFAULT_TEXTBOX_COLOR);
    expect(textboxColorFor(undefined, { isEink: false })).toBe(DEFAULT_TEXTBOX_COLOR);
  });
});
