import type { PageRect, Point2D } from '@/services/handwriting/coords';
import type { PageFrame } from './layout';
import { DEFAULT_TEXTBOX_WIDTH } from './model';

/** The page under a window point, else the one closest to it. */
export const frameNearest = (frames: PageFrame[], { x, y }: Point2D): PageFrame | null => {
  let best: PageFrame | null = null;
  let bestDistance = Infinity;
  for (const frame of frames) {
    const { left, top, width, height } = frame.rect;
    const dx = Math.max(left - x, 0, x - (left + width));
    const dy = Math.max(top - y, 0, y - (top + height));
    const distance = Math.hypot(dx, dy);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = frame;
    }
  }
  return best;
};

/** Where a box added from the keyboard goes: centered across the page, a little above middle. */
export const newBoxSpot = (): Point2D => ({ x: 0.5 - DEFAULT_TEXTBOX_WIDTH / 2, y: 0.45 });

/** A move in screen pixels as a fraction of a page on screen. */
export const pxToPage = (dxPx: number, dyPx: number, rect: PageRect) => ({
  dx: rect.width > 0 ? dxPx / rect.width : 0,
  dy: rect.height > 0 ? dyPx / rect.height : 0,
});

export interface PanelPlacement {
  left: number;
  top: number;
  side: 'above' | 'below';
}

/** Kept this far (CSS px) inside the window. */
const PANEL_MARGIN = 8;

/**
 * Where a floating style panel goes for a box on screen (window px): above
 * the box, or below it when there is no room above, so it never covers the
 * text; its left edge on the box's, held inside the window. `gaps` keep it
 * clear of what is drawn around the box (the delete button above, the grips
 * below). Null while the box is out of the window.
 */
export const placeStylePanel = (
  box: { left: number; top: number; width: number; height: number },
  panel: { width: number; height: number },
  viewport: { width: number; height: number },
  gaps: { above: number; below: number },
): PanelPlacement | null => {
  const bottom = box.top + box.height;
  if (bottom < 0 || box.top > viewport.height) return null;
  const maxLeft = Math.max(PANEL_MARGIN, viewport.width - PANEL_MARGIN - panel.width);
  const left = Math.min(maxLeft, Math.max(PANEL_MARGIN, box.left));
  const above = box.top - gaps.above - panel.height;
  if (above >= PANEL_MARGIN) return { left, top: above, side: 'above' };
  const below = bottom + gaps.below;
  const maxTop = viewport.height - PANEL_MARGIN - panel.height;
  if (below <= maxTop) return { left, top: below, side: 'below' };
  // No side has room: the roomier one, kept on screen.
  const roomAbove = box.top;
  const roomBelow = viewport.height - bottom;
  const side = roomAbove > roomBelow ? 'above' : 'below';
  const top = Math.min(Math.max(PANEL_MARGIN, side === 'above' ? above : below), maxTop);
  return { left, top: Math.max(PANEL_MARGIN, top), side };
};
