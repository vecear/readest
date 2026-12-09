// @vitest-environment node
import { describe, it, expect } from 'vitest';

import { straightLine } from '@/services/handwriting/line';

// A 400x800 page: normalized x and y have different pixel scales.
const size = { width: 400, height: 800 };

describe('straightLine', () => {
  it('keeps only the first and last sample', () => {
    const line = straightLine(
      [
        [0.1, 0.1],
        [0.2, 0.3],
        [0.5, 0.4],
      ],
      size,
      false,
    );
    expect(line).toEqual([
      [0.1, 0.1],
      [0.5, 0.4],
    ]);
  });

  it('drops pressure so a line is drawn at an even width', () => {
    const line = straightLine(
      [
        [0.1, 0.1, 0.2],
        [0.5, 0.4, 0.9],
      ],
      size,
      false,
    );
    expect(line).toEqual([
      [0.1, 0.1],
      [0.5, 0.4],
    ]);
  });

  it('snaps a nearly horizontal line flat', () => {
    // 160px across, 4px down: about 1.4 degrees.
    const [, end] = straightLine(
      [
        [0.1, 0.5],
        [0.5, 0.505],
      ],
      size,
      false,
    );
    expect(end).toEqual([0.5, 0.5]);
  });

  it('snaps a nearly vertical line upright', () => {
    // 4px across, 160px down.
    const [, end] = straightLine(
      [
        [0.5, 0.1],
        [0.51, 0.3],
      ],
      size,
      false,
    );
    expect(end).toEqual([0.5, 0.3]);
  });

  it('measures the angle in pixels, not normalized units', () => {
    // Normalized dx 0.1, dy 0.006: 3.4 degrees in page units, but on a
    // 400x800 page that is 40px across and 4.8px down, about 6.8 degrees.
    const [, end] = straightLine(
      [
        [0.1, 0.5],
        [0.2, 0.506],
      ],
      size,
      false,
    );
    expect(end).toEqual([0.2, 0.506]);
  });

  it('leaves a diagonal line alone', () => {
    const [, end] = straightLine(
      [
        [0.1, 0.1],
        [0.4, 0.3],
      ],
      size,
      false,
    );
    expect(end).toEqual([0.4, 0.3]);
  });

  it('forces the nearest of horizontal or vertical when asked (Shift)', () => {
    const flat = straightLine(
      [
        [0.1, 0.1],
        [0.5, 0.15],
      ],
      size,
      true,
    );
    expect(flat[1]).toEqual([0.5, 0.1]);
    const upright = straightLine(
      [
        [0.1, 0.1],
        [0.2, 0.4],
      ],
      size,
      true,
    );
    expect(upright[1]).toEqual([0.1, 0.4]);
  });

  it('keeps only the start while the drag is too short to be a line', () => {
    // 2px across, 2px down.
    expect(
      straightLine(
        [
          [0.1, 0.1, 0.5],
          [0.105, 0.1025],
        ],
        size,
        false,
      ),
    ).toEqual([[0.1, 0.1]]);
  });

  it('returns nothing for no samples', () => {
    expect(straightLine([], size, false)).toEqual([]);
  });
});
