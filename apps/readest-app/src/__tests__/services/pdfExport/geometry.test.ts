// @vitest-environment node
import { describe, it, expect } from 'vitest';

import {
  displaySize,
  normalizeRotation,
  pageGeometry,
  toPdfPoint,
  toPdfRect,
  uprightMatrix,
} from '@/services/pdfExport/geometry';

// A 400 x 600 pt crop box offset by (50, 100) inside a larger media box.
const r6 = (xs: number[]) => xs.map((n) => Math.round(n * 1e6) / 1e6);
const crop = (rotate: number) => pageGeometry([0, 0, 500, 800], [50, 100, 450, 700], rotate);

describe('pageGeometry', () => {
  it('uses the crop box clipped to the media box', () => {
    expect(pageGeometry([0, 0, 500, 800], [-20, 100, 450, 900], 0)).toEqual({
      x0: 0,
      y0: 100,
      x1: 450,
      y1: 800,
      rotate: 0,
    });
  });

  it('falls back to the media box without a usable crop box', () => {
    expect(pageGeometry([0, 0, 300, 400], undefined, 0)).toMatchObject({ x1: 300, y1: 400 });
    expect(pageGeometry([0, 0, 300, 400], [500, 500, 600, 600], 0)).toMatchObject({
      x0: 0,
      x1: 300,
    });
  });

  it('normalizes reversed boxes and odd rotations', () => {
    expect(pageGeometry([300, 400, 0, 0], undefined, -90)).toEqual({
      x0: 0,
      y0: 0,
      x1: 300,
      y1: 400,
      rotate: 270,
    });
    expect(normalizeRotation(450)).toBe(90);
    expect(normalizeRotation(-180)).toBe(180);
    expect(normalizeRotation(Number.NaN)).toBe(0);
  });
});

describe('toPdfPoint', () => {
  it('maps the shown top-left to the crop box top-left on an unrotated page', () => {
    const g = crop(0);
    expect(r6(toPdfPoint(g, 0, 0))).toEqual([50, 700]);
    expect(r6(toPdfPoint(g, 1, 1))).toEqual([450, 100]);
    expect(r6(toPdfPoint(g, 0.25, 0.5))).toEqual([150, 400]);
  });

  it('swaps the shown size on quarter turns', () => {
    expect(displaySize(crop(0))).toEqual({ width: 400, height: 600 });
    expect(displaySize(crop(90))).toEqual({ width: 600, height: 400 });
    expect(displaySize(crop(270))).toEqual({ width: 600, height: 400 });
  });

  // Shown top-left corner of a page turned clockwise: 90 -> the user-space
  // bottom-left, 180 -> bottom-right, 270 -> top-right.
  it('follows /Rotate 90', () => {
    const g = crop(90);
    expect(r6(toPdfPoint(g, 0, 0))).toEqual([50, 100]);
    expect(r6(toPdfPoint(g, 1, 0))).toEqual([50, 700]);
    expect(r6(toPdfPoint(g, 0, 1))).toEqual([450, 100]);
  });

  it('follows /Rotate 180', () => {
    const g = crop(180);
    expect(r6(toPdfPoint(g, 0, 0))).toEqual([450, 100]);
    expect(r6(toPdfPoint(g, 1, 1))).toEqual([50, 700]);
  });

  it('follows /Rotate 270', () => {
    const g = crop(270);
    expect(r6(toPdfPoint(g, 0, 0))).toEqual([450, 700]);
    expect(r6(toPdfPoint(g, 1, 0))).toEqual([450, 100]);
    expect(r6(toPdfPoint(g, 0, 1))).toEqual([50, 700]);
  });
});

describe('toPdfRect', () => {
  it('is a normalized user-space rect for every rotation', () => {
    expect(r6(toPdfRect(crop(0), 0.1, 0.1, 0.5, 0.25))).toEqual([90, 490, 290, 640]);
    // On the turned page, shown width 600 / height 400.
    expect(r6(toPdfRect(crop(90), 0.1, 0.1, 0.5, 0.25))).toEqual([90, 160, 190, 460]);
    expect(r6(toPdfRect(crop(180), 0.1, 0.1, 0.5, 0.25))).toEqual([210, 160, 410, 310]);
    expect(r6(toPdfRect(crop(270), 0.1, 0.1, 0.5, 0.25))).toEqual([310, 340, 410, 640]);
  });
});

describe('uprightMatrix', () => {
  it('turns appearances back against the page rotation', () => {
    expect(uprightMatrix(0)).toEqual([1, 0, 0, 1, 0, 0]);
    expect(uprightMatrix(90)).toEqual([0, 1, -1, 0, 0, 0]);
    expect(uprightMatrix(180)).toEqual([-1, 0, 0, -1, 0, 0]);
    expect(uprightMatrix(270)).toEqual([0, -1, 1, 0, 0, 0]);
  });
});
