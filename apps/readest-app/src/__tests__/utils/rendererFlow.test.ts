import { describe, expect, it, vi } from 'vitest';
import { setFixedLayoutFlow } from '@/utils/rendererFlow';

/**
 * Stands in for foliate-js's fixed layout as far as the flow switch goes: it
 * keeps the page through the first switch into scrolled flow, and lands on
 * the first page on every later one, because the offsets of the previous
 * scroll strip outlive it. A Z Fold turned landscape -> portrait -> landscape
 * -> portrait hit the second case and went back to page 1.
 */
const fakeFixedLayout = (index: number) => {
  const attrs = new Map<string, string>();
  let page = index;
  let enteredScroll = 0;
  const renderer = {
    get primaryIndex() {
      return page;
    },
    getAttribute: (name: string) => attrs.get(name) ?? null,
    setAttribute: vi.fn((name: string, value: string | number) => {
      attrs.set(name, `${value}`);
      if (name === 'flow' && value === 'scrolled' && ++enteredScroll > 1) page = 0;
    }),
    goTo: vi.fn(async ({ index }: { index: number }) => {
      page = index;
    }),
  };
  return renderer;
};

describe('setFixedLayoutFlow', () => {
  it('stays on the page when scrolled flow is entered a second time', async () => {
    const renderer = fakeFixedLayout(14);
    setFixedLayoutFlow(renderer, 'scrolled');
    setFixedLayoutFlow(renderer, 'paginated');
    setFixedLayoutFlow(renderer, 'scrolled');
    await Promise.resolve();
    expect(renderer.primaryIndex).toBe(14);
    expect(renderer.goTo).toHaveBeenCalledTimes(1);
    expect(renderer.goTo).toHaveBeenCalledWith({ index: 14 });
  });

  it('does not navigate when the switch kept the page', () => {
    const renderer = fakeFixedLayout(14);
    setFixedLayoutFlow(renderer, 'scrolled');
    setFixedLayoutFlow(renderer, 'paginated');
    expect(renderer.primaryIndex).toBe(14);
    expect(renderer.goTo).not.toHaveBeenCalled();
  });

  it('leaves the renderer alone when the flow is already the one asked for', () => {
    const renderer = fakeFixedLayout(3);
    setFixedLayoutFlow(renderer, 'paginated');
    expect(renderer.setAttribute).not.toHaveBeenCalled();
    setFixedLayoutFlow(renderer, 'scrolled');
    setFixedLayoutFlow(renderer, 'scrolled');
    expect(renderer.setAttribute).toHaveBeenCalledTimes(1);
  });

  it('leaves the spread alone while scrolled and writes it once paginated', () => {
    const renderer = fakeFixedLayout(14);
    renderer.setAttribute('spread', 'auto');
    renderer.setAttribute.mockClear();
    // Landscape -> portrait: the portrait spread waits.
    setFixedLayoutFlow(renderer, 'scrolled', 'none');
    expect(renderer.setAttribute.mock.calls).toEqual([['flow', 'scrolled']]);
    expect(renderer.getAttribute('spread')).toBe('auto');
    // Portrait -> landscape: the spread never changed, so it is not written.
    renderer.setAttribute.mockClear();
    setFixedLayoutFlow(renderer, 'paginated', 'auto');
    expect(renderer.setAttribute.mock.calls).toEqual([['flow', 'paginated']]);
  });

  it('writes a changed spread after the flow when leaving scrolled flow', () => {
    const renderer = fakeFixedLayout(14);
    renderer.setAttribute('flow', 'scrolled');
    renderer.setAttribute('spread', 'none');
    renderer.setAttribute.mockClear();
    setFixedLayoutFlow(renderer, 'paginated', 'auto');
    expect(renderer.setAttribute.mock.calls).toEqual([
      ['flow', 'paginated'],
      ['spread', 'auto'],
    ]);
  });

  it('writes a changed spread when the flow stays paginated', () => {
    const renderer = fakeFixedLayout(14);
    renderer.setAttribute('spread', 'auto');
    renderer.setAttribute.mockClear();
    setFixedLayoutFlow(renderer, 'paginated', 'none');
    expect(renderer.setAttribute.mock.calls).toEqual([['spread', 'none']]);
  });

  it('does not navigate when no page was on screen', () => {
    const renderer = fakeFixedLayout(-1);
    setFixedLayoutFlow(renderer, 'scrolled');
    setFixedLayoutFlow(renderer, 'paginated');
    setFixedLayoutFlow(renderer, 'scrolled');
    expect(renderer.goTo).not.toHaveBeenCalled();
  });
});
