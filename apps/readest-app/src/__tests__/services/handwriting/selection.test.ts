// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { HandwritingEditor } from '@/services/handwriting/editor';
import type { InkStroke } from '@/services/handwriting/model';
import {
  moveStroke,
  removeStroke,
  strokeAt,
  strokeBounds,
  translateStroke,
} from '@/services/handwriting/selection';

const stroke = (id: string, points: [number, number][], extra: Partial<InkStroke> = {}) =>
  ({ id, color: '#000', width: 0.004, points, ...extra }) as InkStroke;

const rect = { left: 100, top: 50, width: 1000, height: 1000 };
const place = (s: InkStroke) => [s.points];

describe('strokeAt', () => {
  const strokes = [
    stroke('a', [
      [0.1, 0.1],
      [0.5, 0.1],
    ]),
    stroke('b', [
      [0.3, 0.05],
      [0.3, 0.3],
    ]),
  ];

  it('finds the stroke under a window point within half its width plus 4px', () => {
    // 2px from line a (y = 0.1 → 150px), well inside 2px half width + 4px.
    expect(strokeAt(strokes, place, rect, { x: 200, y: 152 })).toBe('a');
    // 7px away: past 2 + 4.
    expect(strokeAt(strokes, place, rect, { x: 200, y: 157 })).toBeNull();
  });

  it('prefers the topmost (latest) stroke where two cross', () => {
    expect(strokeAt(strokes, place, rect, { x: 400, y: 150 })).toBe('b');
  });

  it('skips strokes not shown on the page', () => {
    expect(strokeAt(strokes, () => null, rect, { x: 200, y: 150 })).toBeNull();
  });
});

describe('strokeBounds', () => {
  it('gives the stroke box in window pixels, padded by half its width', () => {
    const b = strokeBounds(strokes0(), place, rect, 'a')!;
    expect(b.left).toBeCloseTo(100 + 100 - 2);
    expect(b.top).toBeCloseTo(50 + 100 - 2);
    expect(b.width).toBeCloseTo(400 + 4);
    expect(b.height).toBeCloseTo(4);
  });
});

function strokes0() {
  return [
    stroke('a', [
      [0.1, 0.1],
      [0.5, 0.1],
    ]),
  ];
}

describe('editing strokes', () => {
  it('translates a stroke, keeping pressure', () => {
    const moved = translateStroke(
      stroke('a', [
        [0.1, 0.1],
        [0.2, 0.2],
      ]).points.map((p) => [...p, 0.5]) as never,
      0.1,
      -0.05,
    );
    expect(moved[0]).toEqual([0.2, 0.05, 0.5]);
  });

  it('removes and moves one stroke as one undoable step', () => {
    const editor = new HandwritingEditor({
      'page:0': { strokes: strokes0(), updatedAt: 0 },
    });
    expect(moveStroke(editor, 'page:0', 'a', 0.1, 0.2)).toBe(true);
    expect(editor.strokes('page:0')[0]!.points[0]).toEqual([0.2, 0.3]);
    editor.undo('page:0');
    expect(editor.strokes('page:0')[0]!.points[0]).toEqual([0.1, 0.1]);
    expect(removeStroke(editor, 'page:0', 'a')).toBe(true);
    expect(editor.strokes('page:0')).toHaveLength(0);
    editor.undo('page:0');
    expect(editor.strokes('page:0')).toHaveLength(1);
    expect(removeStroke(editor, 'page:0', 'missing')).toBe(false);
  });

  it('does not move ink pinned to reflowable text', () => {
    const editor = new HandwritingEditor({
      'sec:0': {
        strokes: [stroke('a', [[0.1, 0.1]], { anchor: 'epubcfi(/6/2!/4/2)' })],
        updatedAt: 0,
      },
    });
    expect(moveStroke(editor, 'sec:0', 'a', 0.1, 0.1)).toBe(false);
  });
});
