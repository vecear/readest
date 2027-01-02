import { useCallback, useEffect, useRef, useState } from 'react';

import { useReaderStore } from '@/store/readerStore';
import { useBookProgressValue } from '@/store/readerProgressStore';
import type { PageFrame } from '@/services/textbox/layout';
import { pageWidthFromViewport } from '@/services/textbox/style';

interface Measured {
  origin: { left: number; top: number };
  frames: PageFrame[];
}

const EMPTY: Measured = { origin: { left: 0, top: 0 }, frames: [] };

interface FrameEl {
  index: number;
  el: Element;
  doc: Document;
}

/**
 * Where each fixed-layout page loaded in the view is on screen now, and, for
 * a PDF, its width in points: a PDF page's document carries its unscaled
 * pdf.js viewport (pt) in its viewport meta.
 */
const measurePages = (frameEls: FrameEl[], withPoints: boolean): PageFrame[] =>
  frameEls.map(({ index, el, doc }) => {
    const r = el.getBoundingClientRect();
    const rect = { left: r.left, top: r.top, width: r.width, height: r.height };
    if (!withPoints) return { index, rect };
    const meta = doc.querySelector('meta[name="viewport"]')?.getAttribute('content');
    const widthPt = pageWidthFromViewport(meta);
    return widthPt ? { index, rect, widthPt } : { index, rect };
  });

/**
 * The page frames on screen, relative to which text boxes are placed. Kept
 * current through the same changes the ink layer tracks: a resize, a page
 * turn, scrolling, zoom, and the style writes of a sliding page turn.
 */
export function usePageFrames(
  bookKey: string,
  layerEl: HTMLElement | null,
  /** Read each page's width in points (PDFs). */
  withPoints = false,
): Measured {
  const { getView } = useReaderStore();
  const location = useBookProgressValue(bookKey, (p) => p.location);
  const [measured, setMeasured] = useState<Measured>(EMPTY);
  const lastRef = useRef('');

  const frameEls = useCallback(
    () =>
      (getView(bookKey)?.renderer.getContents() ?? []).flatMap(({ doc, index }) => {
        const el = doc?.defaultView?.frameElement;
        return el && doc && index !== undefined ? [{ index, el, doc }] : [];
      }),
    [getView, bookKey],
  );

  const measure = useCallback(() => {
    if (!layerEl) return;
    const r = layerEl.getBoundingClientRect();
    const next = {
      origin: { left: r.left, top: r.top },
      frames: measurePages(frameEls(), withPoints),
    };
    const key = JSON.stringify(next);
    if (key === lastRef.current) return;
    lastRef.current = key;
    setMeasured(next);
  }, [layerEl, frameEls, withPoints]);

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
    // The view can resize inside an unchanged cell, as when room is made for the
    // drawing dock: the page then moves, often without resizing itself.
    if (view) ro.observe(view);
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
