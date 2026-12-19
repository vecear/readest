// @vitest-environment node
// Readest CCL (FORK_VERTICAL_SCROLL_WHEEL)
import { describe, expect, test, vi } from 'vitest';

import { scrollVerticalTextByWheel } from '@/app/reader/utils/verticalScrollWheel';

const makeView = (
  scrollProp: 'scrollLeft' | 'scrollTop' = 'scrollLeft',
  { scrolled = true, min = -5000, max = 0, atEnd = false, atStart = false } = {},
) => {
  let position = -1000;
  const renderer = {
    scrolled,
    scrollProp,
    size: 600,
    atEnd,
    atStart,
    get containerPosition() {
      return position;
    },
    set containerPosition(value: number) {
      position = Math.max(min, Math.min(max, value));
    },
  };
  return { renderer, next: vi.fn(), prev: vi.fn() } as never as {
    renderer: typeof renderer;
    next: ReturnType<typeof vi.fn>;
    prev: ReturnType<typeof vi.fn>;
  };
};

describe('scrollVerticalTextByWheel', () => {
  test('wheel down reads forward: vertical-rl scrolls to more negative offsets', () => {
    const view = makeView();
    expect(scrollVerticalTextByWheel(view as never, { deltaY: 100, deltaX: 0 })).toBe(true);
    expect(view.renderer.containerPosition).toBe(-1100);
    expect(scrollVerticalTextByWheel(view as never, { deltaY: -40, deltaX: 0 })).toBe(true);
    expect(view.renderer.containerPosition).toBe(-1060);
  });

  test('line and page wheel modes scroll by lines and pages', () => {
    const view = makeView();
    scrollVerticalTextByWheel(view as never, { deltaY: 3, deltaMode: 1 });
    expect(view.renderer.containerPosition).toBe(-1120);
    scrollVerticalTextByWheel(view as never, { deltaY: 1, deltaMode: 2 });
    expect(view.renderer.containerPosition).toBe(-1720);
  });

  test('leaves a mostly-sideways wheel to native scrolling', () => {
    const view = makeView();
    expect(scrollVerticalTextByWheel(view as never, { deltaY: 10, deltaX: -100 })).toBe(false);
    expect(view.renderer.containerPosition).toBe(-1000);
  });

  test.each([
    ['a horizontal book', makeView('scrollTop')],
    ['paginated mode', makeView('scrollLeft', { scrolled: false })],
  ])('does nothing in %s', (_label, view) => {
    expect(scrollVerticalTextByWheel(view as never, { deltaY: 100 })).toBe(false);
    expect(view.renderer.containerPosition).toBe(-1000);
  });

  test('moves on a section, once per hop interval, at the end of the rendered sections', () => {
    const view = makeView('scrollLeft', { min: -1000 });
    scrollVerticalTextByWheel(view as never, { deltaY: 100 }, 1000);
    scrollVerticalTextByWheel(view as never, { deltaY: 100 }, 1100);
    expect(view.next).toHaveBeenCalledTimes(1);
    scrollVerticalTextByWheel(view as never, { deltaY: 100 }, 2000);
    expect(view.next).toHaveBeenCalledTimes(2);
    expect(view.prev).not.toHaveBeenCalled();
  });

  test('moves back a section at the start of the rendered sections', () => {
    const view = makeView('scrollLeft', { max: -1000 });
    scrollVerticalTextByWheel(view as never, { deltaY: -100 }, 1000);
    expect(view.prev).toHaveBeenCalledTimes(1);
  });

  test('stops at the end of the book', () => {
    const view = makeView('scrollLeft', { min: -1000, atEnd: true });
    expect(scrollVerticalTextByWheel(view as never, { deltaY: 100 }, 1000)).toBe(true);
    expect(view.next).not.toHaveBeenCalled();
  });
});
