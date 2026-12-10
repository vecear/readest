// @vitest-environment node
import { describe, expect, it } from 'vitest';

import {
  TEXTBOX_BG_OPACITY,
  textboxBackgroundFill,
  textboxPaper,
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
