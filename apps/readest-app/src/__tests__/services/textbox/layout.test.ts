// @vitest-environment node
import { describe, it, expect } from 'vitest';

import { frameAt, pageWidthPt, placeTextbox, pointOnPage } from '@/services/textbox/layout';

const rect = { left: 100, top: 50, width: 600, height: 800 };

describe('placeTextbox', () => {
  it('maps the normalized box onto the page rect, relative to the layer', () => {
    const placed = placeTextbox({ page: 0, x: 0.25, y: 0.5, w: 0.3, fontSize: 0.02 }, rect, {
      left: 20,
      top: 10,
    });
    expect(placed.left).toBeCloseTo(100 + 0.25 * 600 - 20);
    expect(placed.top).toBeCloseTo(50 + 0.5 * 800 - 10);
    expect(placed.width).toBeCloseTo(0.3 * 600);
    // Font size is a fraction of the page width, so zoom scales the text too.
    expect(placed.fontSize).toBeCloseTo(0.02 * 600);
  });

  it('keeps the same place on the page at any zoom', () => {
    const box = { page: 0, x: 0.4, y: 0.2, w: 0.3, fontSize: 0.02 };
    const zoomed = { left: 0, top: 0, width: 1200, height: 1600 };
    const a = placeTextbox(box, rect, { left: 0, top: 0 });
    const b = placeTextbox(box, zoomed, { left: 0, top: 0 });
    expect((a.left - rect.left) / rect.width).toBeCloseTo((b.left - zoomed.left) / zoomed.width);
    expect(b.fontSize / a.fontSize).toBeCloseTo(2);
  });

  it('gives a box with a set height that height (of the page height) at the least', () => {
    const box = { page: 0, x: 0.4, y: 0.2, w: 0.3, fontSize: 0.02 };
    expect(placeTextbox(box, rect, { left: 0, top: 0 }).minHeight).toBeUndefined();
    expect(placeTextbox({ ...box, h: 0.1 }, rect, { left: 0, top: 0 }).minHeight).toBeCloseTo(80);
  });
});

describe('pointOnPage', () => {
  it('turns a window point into clamped page coordinates', () => {
    expect(pointOnPage({ x: 400, y: 450 }, rect)).toEqual({ x: 0.5, y: 0.5 });
    expect(pointOnPage({ x: 0, y: 2000 }, rect)).toEqual({ x: 0, y: 1 });
  });
});

describe('frameAt', () => {
  const frames = [
    { index: 4, rect: { left: 0, top: 0, width: 300, height: 400 } },
    { index: 5, rect: { left: 300, top: 0, width: 300, height: 400 } },
  ];

  it('finds the page of a spread under the point', () => {
    expect(frameAt(frames, { x: 100, y: 100 })?.index).toBe(4);
    expect(frameAt(frames, { x: 450, y: 100 })?.index).toBe(5);
  });

  it('finds nothing off the pages', () => {
    expect(frameAt(frames, { x: 700, y: 100 })).toBeNull();
    expect(frameAt([], { x: 1, y: 1 })).toBeNull();
  });
});

describe('pageWidthPt', () => {
  const r = { left: 0, top: 0, width: 300, height: 400 };

  it('takes the width in points of the box’s own page', () => {
    const frames = [
      { index: 4, rect: r, widthPt: 612 },
      { index: 5, rect: r, widthPt: 842 },
    ];
    expect(pageWidthPt(frames, 5)).toBe(842);
    expect(pageWidthPt(frames, 4)).toBe(612);
  });

  it('borrows a page on screen when its own page is not loaded', () => {
    expect(pageWidthPt([{ index: 4, rect: r, widthPt: 612 }], 9)).toBe(612);
  });

  it('falls back to A4 where pages carry no size (not a PDF)', () => {
    expect(pageWidthPt([{ index: 0, rect: r }], 0)).toBe(595);
    expect(pageWidthPt([], 0)).toBe(595);
  });
});
