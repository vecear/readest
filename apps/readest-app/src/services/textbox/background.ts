/**
 * The backing a text box with `bg` is drawn on: the color the reader sees the
 * page in, slightly see-through, so text over print reads cleanly while the
 * print under it still shows faintly. The text layer sits outside the page's
 * iframe, so it does not get the page's theme filters; the color has to be
 * worked out from the same settings that recolor the page.
 */

/** Opacity of the backing (opaque on black-and-white e-ink). */
export const TEXTBOX_BG_OPACITY = 0.9;

export interface PaperSettings {
  /** The book is a PDF (the theme is only ever applied to PDF pages). */
  isPDF: boolean;
  isDarkMode: boolean;
  /** The theme's background color, `#rrggbb`. */
  themeBg: string;
  /** The theme recolors PDF pages (and the platform can; see FoliateViewer). */
  applyThemeToPDF?: boolean;
  invertImgColorInDark?: boolean;
  overrideColor?: boolean;
  isEink?: boolean;
  isColorEink?: boolean;
}

export interface Paper {
  color: string;
  opacity: number;
  /**
   * Black-and-white e-ink: the backing is always this paper, whatever color
   * or opacity a box asks for.
   */
  mono?: true;
}

/**
 * Backing colors offered in the toolbar, after the page's own color: light
 * tints that keep dark text readable.
 */
export const TEXTBOX_BG_COLORS = [
  '#ffffff', // white
  '#fef9c3', // light yellow
  '#dcfce7', // light green
  '#dbeafe', // light blue
  '#fce7f3', // light pink
  '#ffedd5', // light orange
  '#ede9fe', // light purple
  '#e5e7eb', // light gray
] as const;

/** Each offered backing color's name (an English translation key). */
export const TEXTBOX_BG_COLOR_NAMES: Record<string, string> = {
  '#ffffff': 'White',
  '#fef9c3': 'Light Yellow',
  '#dcfce7': 'Light Green',
  '#dbeafe': 'Light Blue',
  '#fce7f3': 'Light Pink',
  '#ffedd5': 'Light Orange',
  '#ede9fe': 'Light Purple',
  '#e5e7eb': 'Light Gray',
};

const WHITE = '#ffffff';

const channels = (hex: string): number[] | null => {
  const value = hex.trim().toLowerCase();
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(value);
  if (short) return [short[1]!, short[2]!, short[3]!].map((c) => parseInt(c + c, 16));
  const long = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})(?:[0-9a-f]{2})?$/.exec(value);
  if (long) return [long[1]!, long[2]!, long[3]!].map((c) => parseInt(c, 16));
  return null;
};

const toHex = (rgb: number[]) =>
  `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;

/**
 * A white page under `mix-blend-mode: overlay` on a background `bg`: each dark
 * channel doubles, a light one goes white.
 */
const overlayWhite = (bg: string) => {
  const rgb = channels(bg);
  return rgb ? toHex(rgb.map((c) => (c <= 127.5 ? 2 * c : 255))) : WHITE;
};

/**
 * The page color as shown, mirroring applyFixedlayoutStyles and
 * getPDFPageColors (utils/style.ts): a themed PDF takes the theme background;
 * a dark theme that inverts images turns the white page black; overriding
 * colors blends the page into the theme background; otherwise the page is
 * the book's own white.
 */
const pageColor = (s: PaperSettings): string => {
  if (s.isPDF && s.applyThemeToPDF) return s.themeBg;
  if (s.isDarkMode && s.invertImgColorInDark) return '#000000';
  if (s.overrideColor) {
    if (!s.isDarkMode) return s.themeBg;
    // A black background blends by luminosity, which keeps a white page white.
    return s.themeBg.toLowerCase() === '#000000' ? WHITE : overlayWhite(s.themeBg);
  }
  return WHITE;
};

/** The backing for a text box with `bg` on a page shown with these settings. */
export const textboxPaper = (s: PaperSettings): Paper => {
  // E-ink shows no half tones well: plain white.
  if (s.isEink && !s.isColorEink) return { color: WHITE, opacity: 1 };
  return { color: pageColor(s), opacity: TEXTBOX_BG_OPACITY };
};

/** The backing as a CSS color. */
export const textboxBackgroundFill = ({ color, opacity }: Paper): string => {
  const [r, g, b] = channels(color) ?? [255, 255, 255];
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
};

/** A stored backing color as lower-case `#rrggbb`, or null when it is not a hex color. */
export const normalizeBgColor = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const rgb = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.trim()) ? channels(value) : null;
  return rgb ? toHex(rgb) : null;
};

/** A stored backing opacity, or null when it is not a number from 0 to 1. */
export const validBgOpacity = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1 ? value : null;

/**
 * The backing of one box: its own color and opacity where it has them, else
 * the page's paper. Black-and-white e-ink keeps its plain paper.
 */
export const textboxBoxPaper = (
  box: { bgColor?: unknown; bgOpacity?: unknown },
  paper: Paper,
): Paper => {
  if (paper.mono) return paper;
  return {
    color: normalizeBgColor(box.bgColor) ?? paper.color,
    opacity: validBgOpacity(box.bgOpacity) ?? paper.opacity,
  };
};
