import { TEXTBOX_LINE_HEIGHT, type TextboxBox } from './model';
import { minTextboxWidth } from './width';

/**
 * A grip on a selected box: a corner, or the middle of a side. Grips change
 * only the box's extent; its font size is the size menu's.
 */
export type TextboxHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export const TEXTBOX_HANDLES: readonly TextboxHandle[] = [
  'nw',
  'ne',
  'sw',
  'se',
  'n',
  's',
  'w',
  'e',
];

export interface TextboxResizeStart {
  /** The box as it was when the grip was pressed. */
  box: TextboxBox;
  /** The page on screen, CSS px. */
  page: { width: number; height: number };
  /**
   * The height the box's text takes when wrapped to width `w`; both are page
   * fractions (of the page width and page height).
   */
  contentHeight: (w: number) => number;
}

/** What a grip sets: the place and width, and the height for any grip but a side's. */
export type TextboxGeometry = Pick<TextboxBox, 'x' | 'y' | 'w' | 'h'>;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/**
 * The box after its grip `handle` has been dragged `dx`, `dy` CSS px. The
 * edges the grip is on move; the opposite ones stay put. The font never
 * changes.
 *
 * Width: at least the minimum width (a few characters), and the moving edge
 * stops at the side of the page.
 *
 * Height (top and bottom grips and corners): set as the box's least height,
 * at least one line and the height of its text at the new width, and the
 * moving edge stops at the top or bottom of the page. The left and right
 * grips leave the height as it was, so a box without one still follows its
 * text.
 */
export const resizeTextbox = (
  { box, page, contentHeight }: TextboxResizeStart,
  handle: TextboxHandle,
  dx: number,
  dy: number,
): TextboxGeometry => {
  const { x, y, w, fontSize } = box;
  const right = x + w;
  const minW = minTextboxWidth(fontSize);

  let left = x;
  let width = w;
  if (handle.includes('e')) {
    width = Math.max(Math.min(w + dx / page.width, 1 - x), minW);
  } else if (handle.includes('w')) {
    left = clamp(x + dx / page.width, 0, Math.max(0, right - minW));
    width = Math.max(right - left, minW);
  }
  if (handle === 'e' || handle === 'w') return { x: left, y, w: width };

  // The box's height on screen as the grip was pressed.
  const shown = Math.max(box.h ?? 0, contentHeight(w));
  const line = (fontSize * page.width * TEXTBOX_LINE_HEIGHT) / page.height;
  const least = Math.max(line, contentHeight(width));
  if (handle.startsWith('s')) {
    // A box already past the bottom of the page is not pulled back up.
    const most = Math.max(1 - y, shown);
    return { x: left, y, w: width, h: Math.max(least, Math.min(shown + dy / page.height, most)) };
  }
  const bottom = y + shown;
  const height = Math.max(least, Math.min(shown - dy / page.height, bottom));
  return { x: left, y: Math.max(0, bottom - height), w: width, h: height };
};

/** The CSS cursor for a grip. */
export const handleCursor = (handle: TextboxHandle): string =>
  handle === 'w' || handle === 'e'
    ? 'ew-resize'
    : handle === 'n' || handle === 's'
      ? 'ns-resize'
      : handle === 'nw' || handle === 'se'
        ? 'nwse-resize'
        : 'nesw-resize';
