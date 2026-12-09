import type { PageRect, Point2D } from './coords';
import type { HandwritingEditor, PlaceStroke } from './editor';
import type { InkPoint, InkStroke } from './model';

/** Extra reach (CSS px) past a stroke's half width that still picks it. */
export const STROKE_PICK_SLOP_PX = 4;

const toWindow = ([x, y]: InkPoint, rect: PageRect): Point2D => ({
  x: rect.left + x * rect.width,
  y: rect.top + y * rect.height,
});

const distanceToSegment = (p: Point2D, a: Point2D, b: Point2D) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
};

const distanceToPolyline = (p: Point2D, points: InkPoint[], rect: PageRect) => {
  if (points.length === 0) return Infinity;
  const pts = points.map((pt) => toWindow(pt, rect));
  if (pts.length === 1) return Math.hypot(p.x - pts[0]!.x, p.y - pts[0]!.y);
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    best = Math.min(best, distanceToSegment(p, pts[i - 1]!, pts[i]!));
  }
  return best;
};

/**
 * The stroke under a window point, the latest drawn (topmost) first: one
 * within half its drawn width plus a few pixels. Null over bare page.
 */
export const strokeAt = (
  strokes: readonly InkStroke[],
  place: PlaceStroke,
  rect: PageRect,
  point: Point2D,
): string | null => {
  if (rect.width <= 0 || rect.height <= 0) return null;
  for (let i = strokes.length - 1; i >= 0; i--) {
    const stroke = strokes[i]!;
    const placed = place(stroke);
    if (!placed) continue;
    const reach = (stroke.width * rect.width) / 2 + STROKE_PICK_SLOP_PX;
    if (placed.some((points) => distanceToPolyline(point, points, rect) <= reach)) {
      return stroke.id;
    }
  }
  return null;
};

/** A stroke's drawn bounds in window pixels, its pen width included; null when hidden. */
export const strokeBounds = (
  strokes: readonly InkStroke[],
  place: PlaceStroke,
  rect: PageRect,
  id: string,
): PageRect | null => {
  const stroke = strokes.find((s) => s.id === id);
  const placed = stroke ? place(stroke) : null;
  if (!stroke || !placed) return null;
  const pts = placed.flat().map((pt) => toWindow(pt, rect));
  if (pts.length === 0) return null;
  const pad = (stroke.width * rect.width) / 2;
  const left = Math.min(...pts.map((p) => p.x)) - pad;
  const top = Math.min(...pts.map((p) => p.y)) - pad;
  const right = Math.max(...pts.map((p) => p.x)) + pad;
  const bottom = Math.max(...pts.map((p) => p.y)) + pad;
  return { left, top, width: right - left, height: bottom - top };
};

const round4 = (value: number) => Math.round(value * 10000) / 10000;

/** Points shifted by a page fraction, rounded as stored, pressure kept. */
export const translateStroke = (points: InkPoint[], dx: number, dy: number): InkPoint[] =>
  points.map(([x, y, p]) =>
    p === undefined ? [round4(x + dx), round4(y + dy)] : [round4(x + dx), round4(y + dy), p],
  );

/** Deletes one stroke from a page as one undoable edit. */
export const removeStroke = (editor: HandwritingEditor, page: string, id: string): boolean => {
  const strokes = editor.strokes(page);
  if (!strokes.some((s) => s.id === id)) return false;
  editor.setStrokes(
    page,
    strokes.filter((s) => s.id !== id),
  );
  return true;
};

/**
 * Moves one stroke on its page by a page fraction, as one undoable edit. Only
 * ink kept in page coordinates moves; ink pinned to reflowable text follows
 * its text instead.
 */
export const moveStroke = (
  editor: HandwritingEditor,
  page: string,
  id: string,
  dx: number,
  dy: number,
): boolean => {
  const strokes = editor.strokes(page);
  const stroke = strokes.find((s) => s.id === id);
  if (!stroke || stroke.anchor) return false;
  editor.setStrokes(
    page,
    strokes.map((s) => (s.id === id ? { ...s, points: translateStroke(s.points, dx, dy) } : s)),
  );
  return true;
};
