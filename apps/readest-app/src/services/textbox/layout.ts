import { screenToPage, type PageRect, type Point2D } from '@/services/handwriting/coords';
import type { TextboxBox } from './model';
import { FALLBACK_PAGE_WIDTH_PT } from './style';

/** One page frame on screen: its section index and window rect (CSS px). */
export interface PageFrame {
  index: number;
  rect: PageRect;
  /** The page's own width in points (PDF pages only). */
  widthPt?: number;
}

/**
 * The width in points of a page, for converting a size in points: the page's
 * own, else that of a page on screen, else A4 (books that are not PDFs).
 */
export const pageWidthPt = (frames: PageFrame[], page: number): number =>
  frames.find((f) => f.index === page)?.widthPt ??
  frames.find((f) => f.widthPt)?.widthPt ??
  FALLBACK_PAGE_WIDTH_PT;

export interface PlacedTextbox {
  left: number;
  top: number;
  width: number;
  /** The box's set height, if it has one; the text may make it taller. */
  minHeight?: number;
  fontSize: number;
}

/**
 * Where a box goes on screen: normalized page coordinates times the page's
 * current rect, relative to the layer's own origin. The rect absorbs zoom,
 * scroll and spreads, as it does for ink.
 */
export const placeTextbox = (
  box: TextboxBox,
  rect: PageRect,
  origin: { left: number; top: number },
): PlacedTextbox => ({
  left: rect.left + box.x * rect.width - origin.left,
  top: rect.top + box.y * rect.height - origin.top,
  width: box.w * rect.width,
  ...(box.h !== undefined && { minHeight: box.h * rect.height }),
  fontSize: box.fontSize * rect.width,
});

/** A window point as page coordinates, kept on the page. */
export const pointOnPage = (point: Point2D, rect: PageRect): Point2D =>
  screenToPage(point, rect, { clamp: true });

/** The page frame under a window point, if any. */
export const frameAt = (frames: PageFrame[], { x, y }: Point2D): PageFrame | null =>
  frames.find(
    ({ rect }) =>
      x >= rect.left && x <= rect.left + rect.width && y >= rect.top && y <= rect.top + rect.height,
  ) ?? null;
