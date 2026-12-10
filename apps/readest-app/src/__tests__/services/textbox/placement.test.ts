// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { DEFAULT_TEXTBOX_WIDTH } from '@/services/textbox/model';
import { frameNearest, newBoxSpot, placeStylePanel, pxToPage } from '@/services/textbox/placement';

const left = { index: 4, rect: { left: 0, top: 0, width: 400, height: 600 } };
const right = { index: 5, rect: { left: 400, top: 0, width: 400, height: 600 } };

describe('textbox placement helpers', () => {
  it('picks the page under a point, else the closest one', () => {
    expect(frameNearest([left, right], { x: 500, y: 300 })).toBe(right);
    expect(frameNearest([left, right], { x: 100, y: 300 })).toBe(left);
    expect(frameNearest([left, right], { x: 900, y: 300 })).toBe(right);
    expect(frameNearest([], { x: 0, y: 0 })).toBeNull();
  });

  it('puts a new box in the middle of the page', () => {
    const { x, y } = newBoxSpot();
    expect(x + DEFAULT_TEXTBOX_WIDTH / 2).toBeCloseTo(0.5);
    expect(y).toBeGreaterThan(0.3);
    expect(y).toBeLessThan(0.6);
  });

  it('turns a screen nudge into page fractions', () => {
    expect(pxToPage(4, -6, left.rect)).toEqual({ dx: 0.01, dy: -0.01 });
    expect(pxToPage(4, 4, { left: 0, top: 0, width: 0, height: 0 })).toEqual({ dx: 0, dy: 0 });
  });
});

describe('placeStylePanel', () => {
  const viewport = { width: 1000, height: 800 };
  const panel = { width: 240, height: 150 };
  const gaps = { above: 56, below: 22 };
  const box = (left: number, top: number, width = 200, height = 40) => ({
    left,
    top,
    width,
    height,
  });

  it('sits above the box, its left edge on the box', () => {
    expect(placeStylePanel(box(300, 400), panel, viewport, gaps)).toEqual({
      left: 300,
      top: 400 - 56 - 150,
      side: 'above',
    });
  });

  it('goes below the box when there is no room above', () => {
    expect(placeStylePanel(box(300, 100), panel, viewport, gaps)).toEqual({
      left: 300,
      top: 100 + 40 + 22,
      side: 'below',
    });
  });

  it('stays within the window sideways', () => {
    expect(placeStylePanel(box(900, 400), panel, viewport, gaps)!.left).toBe(1000 - 8 - 240);
    expect(placeStylePanel(box(-50, 400), panel, viewport, gaps)!.left).toBe(8);
  });

  it('never covers the box when either side has room', () => {
    for (const top of [10, 120, 250, 400, 600, 700]) {
      const b = box(300, top, 200, 60);
      const placed = placeStylePanel(b, panel, viewport, gaps);
      if (!placed) continue;
      const overlaps = placed.top < b.top + b.height && placed.top + panel.height > b.top;
      const roomy = b.top - 56 - 150 >= 8 || b.top + 60 + 22 + 150 <= 800 - 8;
      if (roomy) expect(overlaps).toBe(false);
    }
  });

  it('takes the roomier side, kept on screen, for a box taller than the window allows', () => {
    const placed = placeStylePanel(box(300, 150, 200, 560), panel, viewport, gaps)!;
    expect(placed.top).toBeGreaterThanOrEqual(8);
    expect(placed.top + panel.height).toBeLessThanOrEqual(800 - 8);
  });

  it('is hidden while the box is scrolled out of the window', () => {
    expect(placeStylePanel(box(300, -100), panel, viewport, gaps)).toBeNull();
    expect(placeStylePanel(box(300, 820), panel, viewport, gaps)).toBeNull();
  });
});
