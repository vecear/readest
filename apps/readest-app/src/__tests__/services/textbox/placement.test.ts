// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { DEFAULT_TEXTBOX_WIDTH } from '@/services/textbox/model';
import { frameNearest, newBoxSpot, pxToPage } from '@/services/textbox/placement';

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
