/**
 * Text box sizes in points and colors. A box stores its font size as a
 * fraction of the page width (see `TextboxBox.fontSize`); the toolbar speaks
 * points, converted with the page's own width in points so "8 pt" matches the
 * 8 pt print of the page beside it.
 */

/** Font sizes offered in the toolbar, in points, smallest first. */
export const TEXTBOX_FONT_PTS = [6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36] as const;

export const DEFAULT_TEXTBOX_PT = 10;

/** Page width (pt) used where a page has none of its own: A4. */
export const FALLBACK_PAGE_WIDTH_PT = 595;

const pageWidth = (widthPt: number) =>
  Number.isFinite(widthPt) && widthPt > 0 ? widthPt : FALLBACK_PAGE_WIDTH_PT;

/** A size in points as a fraction of a page `widthPt` wide. */
export const ptToFontSize = (pt: number, widthPt: number) => pt / pageWidth(widthPt);

/** A stored fraction of the page width back in points. */
export const fontSizeToPt = (fontSize: number, widthPt: number) => fontSize * pageWidth(widthPt);

/** The offered size closest to `pt`. */
export const nearestPt = (pt: number): number => {
  if (!Number.isFinite(pt)) return DEFAULT_TEXTBOX_PT;
  let best: number = TEXTBOX_FONT_PTS[0];
  for (const size of TEXTBOX_FONT_PTS) {
    if (Math.abs(size - pt) < Math.abs(best - pt)) best = size;
  }
  return best;
};

/** The offered size one step up (1) or down (-1) from `pt`, held at the ends. */
export const stepPt = (pt: number, direction: 1 | -1): number => {
  const index = TEXTBOX_FONT_PTS.indexOf(nearestPt(pt) as (typeof TEXTBOX_FONT_PTS)[number]);
  const next = Math.min(TEXTBOX_FONT_PTS.length - 1, Math.max(0, index + direction));
  return TEXTBOX_FONT_PTS[next]!;
};

/**
 * The page width from a page document's viewport meta. A PDF page's document
 * carries its unscaled pdf.js viewport there, so the width is in points.
 */
export const pageWidthFromViewport = (content: string | null | undefined): number | null => {
  const match = content?.match(/(?:^|[,;\s])width\s*=\s*([\d.]+)/);
  const width = match ? parseFloat(match[1]!) : NaN;
  return Number.isFinite(width) && width > 0 ? width : null;
};

export const DEFAULT_TEXTBOX_COLOR = '#e11d48';

/** Text colors offered in the toolbar, all readable on a white page. */
export const TEXTBOX_COLORS = [
  '#1a1a1a', // black
  '#4b5563', // dark gray
  DEFAULT_TEXTBOX_COLOR, // red
  '#9f1239', // dark red
  '#ea580c', // orange
  '#ca8a04', // dark yellow
  '#16a34a', // green
  '#0891b2', // cyan
  '#2563eb', // blue
  '#1e3a8a', // dark blue
  '#7c3aed', // purple
  '#db2777', // pink
] as const;
