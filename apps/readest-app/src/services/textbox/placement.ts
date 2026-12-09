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
