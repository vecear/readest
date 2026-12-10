// @vitest-environment node
import { describe, expect, it } from 'vitest';

import {
  TEXTBOX_BG_COLORS,
  TEXTBOX_BG_COLOR_NAMES,
  TEXTBOX_BG_OPACITY,
  normalizeBgColor,
  textboxBackgroundFill,
  textboxBoxPaper,
  textboxPaper,
  validBgOpacity,
  type PaperSettings,
} from '@/services/textbox/background';

const base: PaperSettings = {
  isPDF: true,
  isDarkMode: false,
  themeBg: '#ffffff',
};

describe('textboxPaper', () => {
  it('is white, slightly see-through, on a page left as the book has it', () => {
    expect(textboxPaper(base)).toEqual({ color: '#ffffff', opacity: TEXTBOX_BG_OPACITY });
    expect(TEXTBOX_BG_OPACITY).toBeGreaterThan(0.8);
    expect(TEXTBOX_BG_OPACITY).toBeLessThan(1);
  });

  it('stays white in a dark theme when the PDF page is not recolored', () => {
    expect(textboxPaper({ ...base, isDarkMode: true, themeBg: '#222222' }).color).toBe('#ffffff');
  });

  it('takes the theme background when the theme is applied to the PDF', () => {
    const paper = textboxPaper({
      ...base,
      isDarkMode: true,
      themeBg: '#1e1e1e',
      applyThemeToPDF: true,
    });
    expect(paper.color).toBe('#1e1e1e');
    // Light themes too (sepia paper).
    expect(textboxPaper({ ...base, themeBg: '#f1e8d0', applyThemeToPDF: true }).color).toBe(
      '#f1e8d0',
    );
  });

  it('ignores the PDF theme setting for pages that are not PDF', () => {
    expect(
      textboxPaper({ ...base, isPDF: false, themeBg: '#1e1e1e', applyThemeToPDF: true }).color,
    ).toBe('#ffffff');
  });

  it('is black where a dark theme inverts the page', () => {
    expect(
      textboxPaper({ ...base, isDarkMode: true, themeBg: '#222222', invertImgColorInDark: true })
        .color,
    ).toBe('#000000');
    // Inverting is a dark-theme setting only.
    expect(textboxPaper({ ...base, invertImgColorInDark: true }).color).toBe('#ffffff');
  });

  it('follows the blend the page gets when the theme colors override it', () => {
    // Light: the white page is multiplied into the theme background.
    expect(textboxPaper({ ...base, themeBg: '#f1e8d0', overrideColor: true }).color).toBe(
      '#f1e8d0',
    );
    // Dark: overlay doubles a dark background.
    expect(
      textboxPaper({ ...base, isDarkMode: true, themeBg: '#202830', overrideColor: true }).color,
    ).toBe('#405060');
  });

  it('is opaque white on black-and-white e-ink', () => {
    expect(
      textboxPaper({ ...base, isEink: true, isDarkMode: true, applyThemeToPDF: true }),
    ).toEqual({ color: '#ffffff', opacity: 1 });
    // Color e-ink follows the usual rules.
    expect(textboxPaper({ ...base, isEink: true, isColorEink: true }).opacity).toBe(
      TEXTBOX_BG_OPACITY,
    );
  });
});

describe('textboxBackgroundFill', () => {
  it('writes the paper as an rgba color', () => {
    expect(textboxBackgroundFill({ color: '#ffffff', opacity: 0.9 })).toBe(
      'rgba(255, 255, 255, 0.9)',
    );
    expect(textboxBackgroundFill({ color: '#1e1e1e', opacity: 1 })).toBe('rgba(30, 30, 30, 1)');
  });

  it('falls back to white for a color it cannot read', () => {
    expect(textboxBackgroundFill({ color: 'oops', opacity: 0.9 })).toBe('rgba(255, 255, 255, 0.9)');
  });
});

describe("a box's own backing (bgColor, bgOpacity)", () => {
  const page = { color: '#f1e8d0', opacity: TEXTBOX_BG_OPACITY };

  it('is the page paper for a box with neither, as before', () => {
    expect(textboxBoxPaper({}, page)).toEqual(page);
    expect(textboxBackgroundFill(textboxBoxPaper({}, page))).toBe('rgba(241, 232, 208, 0.9)');
  });

  it("takes the box's color and opacity over the page's", () => {
    expect(textboxBackgroundFill(textboxBoxPaper({ bgColor: '#fef9c3' }, page))).toBe(
      'rgba(254, 249, 195, 0.9)',
    );
    expect(textboxBackgroundFill(textboxBoxPaper({ bgOpacity: 0.35 }, page))).toBe(
      'rgba(241, 232, 208, 0.35)',
    );
    expect(textboxBackgroundFill(textboxBoxPaper({ bgColor: '#dbeafe', bgOpacity: 1 }, page))).toBe(
      'rgba(219, 234, 254, 1)',
    );
  });

  it('ignores malformed values', () => {
    expect(textboxBoxPaper({ bgColor: 'blue', bgOpacity: 3 }, page)).toEqual(page);
  });

  it('stays opaque white on black-and-white e-ink, whatever the box asks for', () => {
    const eink = { color: '#ffffff', opacity: 1, mono: true as const };
    expect(
      textboxBackgroundFill(textboxBoxPaper({ bgColor: '#fef9c3', bgOpacity: 0.2 }, eink)),
    ).toBe('rgba(255, 255, 255, 1)');
  });
});

describe('background value checks', () => {
  it('reads #rgb and #rrggbb colors, lower-cased, and nothing else', () => {
    expect(normalizeBgColor('#FEF9C3')).toBe('#fef9c3');
    expect(normalizeBgColor('#abc')).toBe('#aabbcc');
    for (const bad of ['', 'red', '#12345', '#1234567', 'rgb(1,2,3)', 5, null, undefined]) {
      expect(normalizeBgColor(bad)).toBeNull();
    }
  });

  it('reads opacities from 0 to 1 and nothing else', () => {
    expect(validBgOpacity(0)).toBe(0);
    expect(validBgOpacity(0.55)).toBe(0.55);
    expect(validBgOpacity(1)).toBe(1);
    for (const bad of [-0.01, 1.01, Number.NaN, Infinity, '0.5', null, undefined]) {
      expect(validBgOpacity(bad)).toBeNull();
    }
  });

  it('offers light backing colors, each named, white first', () => {
    expect(TEXTBOX_BG_COLORS[0]).toBe('#ffffff');
    expect(TEXTBOX_BG_COLORS.length).toBeGreaterThanOrEqual(8);
    for (const hex of TEXTBOX_BG_COLORS) {
      expect(normalizeBgColor(hex)).toBe(hex);
      expect(TEXTBOX_BG_COLOR_NAMES[hex]).toBeTruthy();
    }
  });
});
