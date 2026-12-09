import { useCallback, useEffect, useRef, useState } from 'react';

import { useReaderStore } from '@/store/readerStore';
import { useBookProgressValue } from '@/store/readerProgressStore';
import type { PageFrame } from '@/services/textbox/layout';

interface Measured {
  origin: { left: number; top: number };
  frames: PageFrame[];
}

const EMPTY: Measured = { origin: { left: 0, top: 0 }, frames: [] };

/** Where each fixed-layout page loaded in the view is on screen now. */
const measurePages = (frameEls: { index: number; el: Element }[]): PageFrame[] =>
  frameEls.map(({ index, el }) => {
    const r = el.getBoundingClientRect();
    return { index, rect: { left: r.left, top: r.top, width: r.width, height: r.height } };
  });

/**
 * The page frames on screen, relative to which text boxes are placed. Kept
 * current through the same changes the ink layer tracks: a resize, a page
 * turn, scrolling, zoom, and the style writes of a sliding page turn.
 */
export function usePageFrames(bookKey: string, layerEl: HTMLElement | null): Measured {
  const { getView } = useReaderStore();
  const location = useBookProgressValue(bookKey, (p) => p.location);
  const [measured, setMeasured] = useState<Measured>(EMPTY);
  const lastRef = useRef('');

  const frameEls = useCallback(
    () =>
      (getView(bookKey)?.renderer.getContents() ?? []).flatMap(({ doc, index }) => {
        const el = doc?.defaultView?.frameElement;
        return el && index !== undefined ? [{ index, el }] : [];
      }),
    [getView, bookKey],
  );

  const measure = useCallback(() => {
    if (!layerEl) return;
    const r = layerEl.getBoundingClientRect();
    const next = { origin: { left: r.left, top: r.top }, frames: measurePages(frameEls()) };
    const key = JSON.stringify(next);
    if (key === lastRef.current) return;
    lastRef.current = key;
    setMeasured(next);
  }, [layerEl, frameEls]);

  useEffect(() => {
    if (!layerEl) return;
    let pending = false;
    // A frame callback never runs while the page isn't painted (a hidden pane
    // or tab), so a timer backs it up.
    const update = () => {
      if (pending) return;
      pending = true;
      const run = () => {
        if (!pending) return;
        pending = false;
        measure();
      };
      requestAnimationFrame(run);
      setTimeout(run, 100);
    };
    measure();
    update();
    const ro = new ResizeObserver(update);
    ro.observe(layerEl);
    for (const { el } of frameEls()) ro.observe(el);
    const view = getView(bookKey);
    const renderer = view?.renderer;
    renderer?.addEventListener('scroll', update);
    const mo = new MutationObserver(update);
    if (view) mo.observe(view, { attributes: true, attributeFilter: ['style'] });
    if (renderer?.shadowRoot) {
      mo.observe(renderer.shadowRoot, {
        attributes: true,
        attributeFilter: ['style'],
        subtree: true,
      });
    }
    return () => {
      pending = false;
      ro.disconnect();
      mo.disconnect();
      renderer?.removeEventListener('scroll', update);
    };
  }, [layerEl, measure, frameEls, getView, bookKey, location]);

  return measured;
}
