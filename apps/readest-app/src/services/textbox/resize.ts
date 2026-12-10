import { MIN_TEXTBOX_WIDTH, type TextboxBox } from './model';
import { ptToFontSize, TEXTBOX_FONT_PTS } from './style';
import { minTextboxWidth } from './width';

/** A grip on a selected box: a side (width only) or a corner (scales the text). */
export type TextboxHandle = 'w' | 'e' | 'nw' | 'ne' | 'sw' | 'se';

export const TEXTBOX_HANDLES: readonly TextboxHandle[] = ['nw', 'ne', 'sw', 'se', 'w', 'e'];

export interface TextboxResizeStart {
  /** The box as it was when the grip was pressed. */
  box: TextboxBox;
  /** Its height then, as a fraction of the page height (it follows the text). */
  height: number;
  /** The page on screen, CSS px. */
  page: { width: number; height: number };
  /** The page's width in points, for the range of font sizes. */
  widthPt: number;
}

export type TextboxGeometry = Pick<TextboxBox, 'x' | 'y' | 'w' | 'fontSize'>;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/**
 * The box after its grip `handle` has been dragged `dx`, `dy` CSS px.
 *
 * A side moves that edge, the other one held: only the width changes and the
 * text wraps to it, kept at least the minimum width and on the page.
 *
 * A corner scales the box about the opposite corner, which stays put: the
 * font and width change together, so the text keeps its lines and the height
 * scales with them. The scale is the pointer's travel along the box's
 * diagonal, held so the font stays within the offered sizes and the box on
 * the page.
 */
export const resizeTextbox = (
  { box, height, page, widthPt }: TextboxResizeStart,
  handle: TextboxHandle,
  dx: number,
  dy: number,
): TextboxGeometry => {
  const { x, y, w, fontSize } = box;
  const right = x + w;
  const minW = minTextboxWidth(fontSize);

  if (handle === 'e') {
    const width = Math.max(Math.min(w + dx / page.width, 1 - x), minW);
    return { x, y, w: width, fontSize };
  }
  if (handle === 'w') {
    const left = clamp(x + dx / page.width, 0, Math.max(0, right - minW));
    return { x: left, y, w: Math.max(right - left, minW), fontSize };
  }

  if (!(w > 0) || !(fontSize > 0)) return { x, y, w, fontSize };
  const sx = handle.includes('w') ? -1 : 1;
  const sy = handle.startsWith('n') ? -1 : 1;
  // The diagonal from the held corner to the grip, in CSS px.
  const vx = sx * w * page.width;
  const vy = sy * height * page.height;
  const length2 = vx * vx + vy * vy;
  const raw = length2 > 0 ? ((vx + dx) * vx + (vy + dy) * vy) / length2 : 1;

  const minFont = ptToFontSize(TEXTBOX_FONT_PTS[0], widthPt);
  const maxFont = ptToFontSize(TEXTBOX_FONT_PTS[TEXTBOX_FONT_PTS.length - 1]!, widthPt);
  const roomX = sx > 0 ? 1 - x : right;
  const roomY = sy > 0 ? 1 - y : y + height;
  const lower = Math.max(minFont / fontSize, MIN_TEXTBOX_WIDTH / w);
  const upper = Math.min(maxFont / fontSize, roomX / w, height > 0 ? roomY / height : Infinity);
  const scale = Math.max(lower, Math.min(raw, upper));

  const font = fontSize * scale;
  const width = Math.max(w * scale, minTextboxWidth(font));
  return {
    x: sx > 0 ? x : Math.max(0, right - width),
    y: sy > 0 ? y : y + height - height * scale,
    w: width,
    fontSize: font,
  };
};

/** The CSS cursor for a grip. */
export const handleCursor = (handle: TextboxHandle): string =>
  handle === 'w' || handle === 'e'
    ? 'ew-resize'
    : handle === 'nw' || handle === 'se'
      ? 'nwse-resize'
      : 'nesw-resize';
