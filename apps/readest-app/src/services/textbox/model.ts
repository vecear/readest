/**
 * Text boxes typed onto a fixed-layout page (PDF). Each box is one `textbox`
 * booknote: its text in `note`, its color in `color`, and its place in `box`.
 * Geometry is normalized to the page, like ink, so a box keeps its place and
 * size on any device, zoom or window size.
 */

export interface TextboxBox {
  /** The page (section index, 0-based) the box is on. */
  page: number;
  /** Top-left corner, 0..1 of the page width and height. */
  x: number;
  y: number;
  /** Width as a fraction of the page width. */
  w: number;
  /**
   * The least height, as a fraction of the page height, set by dragging a
   * grip. The box grows past it to fit its text. Absent (the default, and on
   * every box from before it existed): the height follows the text.
   */
  h?: number;
  /** Font size as a fraction of the page width. */
  fontSize: number;
  /**
   * The box is drawn on a backing in the page's color, so text over print
   * stays readable. Stored only when on; absent (the default) is transparent.
   */
  bg?: true;
  /**
   * The backing's color, `#rrggbb`. Absent: the page's color. Kept while `bg`
   * is off, so turning the backing back on brings it back.
   */
  bgColor?: string;
  /** The backing's opacity, 0..1. Absent: TEXTBOX_BG_OPACITY. */
  bgOpacity?: number;
}

export type TextboxSize = 'small' | 'medium' | 'large';

/** Font sizes offered in the toolbar, as a fraction of the page width. */
export const TEXTBOX_FONT_SIZES: Record<TextboxSize, number> = {
  small: 0.016,
  medium: 0.022,
  large: 0.032,
};

export const TEXTBOX_SIZES: TextboxSize[] = ['small', 'medium', 'large'];

export const DEFAULT_TEXTBOX_SIZE: TextboxSize = 'medium';
export const DEFAULT_TEXTBOX_WIDTH = 0.3;
export const MIN_TEXTBOX_WIDTH = 0.05;
/** Line height of a box's text, in ems (TextboxLayer draws it so). */
export const TEXTBOX_LINE_HEIGHT = 1.3;
