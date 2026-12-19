import type { FoliateView } from '@/types/view';

// Readest CCL (FORK_VERTICAL_SCROLL_WHEEL): vertical text in scrolled mode
// scrolls along the x axis, which an ordinary mouse wheel does not move.

const LINE_HEIGHT_PX = 40;
// A wheel held against the end of the rendered sections hops to the next one
// once per this long, rather than once per tick.
const SECTION_HOP_INTERVAL_MS = 800;

interface WheelData {
  deltaX?: number;
  deltaY?: number;
  deltaMode?: number;
}

const lastHops = new WeakMap<object, number>();

/**
 * Scrolls a vertical-text book in scrolled mode by a mostly-vertical wheel tick:
 * down reads forward, as it does in a horizontal book. vertical-rl reads right
 * to left, and foliate's scrolled offsets for it run negative going forward.
 * Like native scrolling in a horizontal book, the Reverse Wheel Paging setting
 * does not apply. At the end of what is rendered (a section in another writing
 * direction is never mounted alongside), the wheel moves on a section, as Auto
 * Scroll does. Returns whether the tick was taken.
 */
export const scrollVerticalTextByWheel = (
  view: Pick<FoliateView, 'renderer' | 'next' | 'prev'> | null | undefined,
  data: WheelData,
  now = Date.now(),
) => {
  const renderer = view?.renderer;
  if (!renderer?.scrolled || renderer.scrollProp !== 'scrollLeft') return false;
  const deltaX = data.deltaX ?? 0;
  const deltaY = data.deltaY ?? 0;
  if (Math.abs(deltaY) <= Math.abs(deltaX)) return false;
  const unit =
    data.deltaMode === 1 ? LINE_HEIGHT_PX : data.deltaMode === 2 ? renderer.size || 1 : 1;
  const before = renderer.containerPosition;
  renderer.containerPosition = before - deltaY * unit;
  if (renderer.containerPosition === before) {
    const forward = deltaY > 0;
    if (forward ? renderer.atEnd : renderer.atStart) return true;
    if (now - (lastHops.get(renderer) ?? -Infinity) < SECTION_HOP_INTERVAL_MS) return true;
    lastHops.set(renderer, now);
    void (forward ? view!.next() : view!.prev());
  }
  return true;
};
