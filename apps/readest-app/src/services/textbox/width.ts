import { MIN_TEXTBOX_WIDTH } from './model';

/**
 * A box is never narrower than this many characters of its own font. Two is
 * enough to stop the one-character column, and still lets a large-font box be
 * pulled narrow (at eight, a 36pt box could not go below half the page).
 */
export const MIN_TEXTBOX_CHARS = 2;

/**
 * The narrowest a box may be, as a fraction of the page width: a few
 * characters of its font (a CJK character is about one em wide), and never
 * less than MIN_TEXTBOX_WIDTH nor more than the page.
 */
export const minTextboxWidth = (fontSize: number): number => {
  const chars = Number.isFinite(fontSize) && fontSize > 0 ? fontSize * MIN_TEXTBOX_CHARS : 0;
  return Math.min(1, Math.max(MIN_TEXTBOX_WIDTH, chars));
};

/**
 * A box's left edge and width kept on the page: the width held between its
 * minimum and the page, and a box that would run off the right edge moved
 * left rather than narrowed (a box tapped by a spread's gutter used to shrink
 * to one character a line).
 */
export const fitTextboxSpan = (
  x: number,
  w: number,
  fontSize: number,
): { x: number; w: number } => {
  const width = Math.min(1, Math.max(Number.isFinite(w) ? w : 0, minTextboxWidth(fontSize)));
  const left = Math.min(Math.max(Number.isFinite(x) ? x : 0, 0), 1 - width);
  return { x: left, w: width };
};
