// @vitest-environment happy-dom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { usePageFrames } from '@/app/reader/components/textbox/usePageFrames';

const h = vi.hoisted(() => ({ readerState: { getView: (): unknown => null } }));

vi.mock('@/store/readerStore', () => ({ useReaderStore: () => h.readerState }));
vi.mock('@/store/readerProgressStore', () => ({ useBookProgressValue: () => 'page-2' }));

const resizeObservers = new Set<{ targets: Set<Element>; callback: () => void }>();
vi.stubGlobal(
  'ResizeObserver',
  class {
    targets = new Set<Element>();
    constructor(public callback: () => void) {
      resizeObservers.add(this);
    }
    observe(el: Element) {
      this.targets.add(el);
    }
    disconnect() {
      resizeObservers.delete(this);
    }
  },
);

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

// The room made for the drawing dock shortens the view inside an unchanged
// cell, which moves the page without resizing it.
it('re-measures the pages when only the view resizes, until unmounted', async () => {
  const frame = document.createElement('iframe');
  const renderer = Object.assign(document.createElement('div'), {
    getContents: () => [{ doc: { defaultView: { frameElement: frame } }, index: 1 }],
  });
  const view = Object.assign(document.createElement('foliate-view'), { renderer });
  h.readerState.getView = () => view;
  let top = 68;
  vi.spyOn(frame, 'getBoundingClientRect').mockImplementation(
    () => ({ left: 0, top, width: 475, height: 615 }) as DOMRect,
  );
  const watching = () => [...resizeObservers].filter(({ targets }) => targets.has(view));

  const layer = document.createElement('div');
  const { result, unmount } = renderHook(() => usePageFrames('book-1', layer));
  expect(result.current.frames[0]?.rect.top).toBe(68);
  // Let the measurement scheduled on mount, and its backup timer, run first.
  await act(() => new Promise((resolve) => setTimeout(resolve, 150)));
  expect(watching()).toHaveLength(1);

  top = 38;
  act(() => watching().forEach(({ callback }) => callback()));
  await waitFor(() => expect(result.current.frames[0]?.rect.top).toBe(38));

  unmount();
  expect(watching()).toHaveLength(0);
});
