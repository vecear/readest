// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { HandwritingEditor } from '@/services/handwriting/editor';
import { HandwritingService } from '@/services/handwriting/handwritingService';
import type { InkStroke } from '@/services/handwriting/model';

const rect = { left: 0, top: 0, width: 400, height: 800 };
const line: InkStroke = {
  id: 's1',
  color: '#000',
  width: 0.005,
  points: [
    [0.25, 0.25],
    [0.75, 0.25],
  ],
};

const setup = () => {
  const editor = new HandwritingEditor({ 'page:0': { strokes: [line], updatedAt: 0 } });
  return { editor, service: new HandwritingService(editor, 'page:0', rect) };
};

describe('HandwritingService stroke selection', () => {
  it('picks the stroke under a window point on its page', () => {
    const { service } = setup();
    expect(service.strokeAt(200, 201)).toBe('s1');
    expect(service.strokeAt(200, 260)).toBeNull();
  });

  it('measures the picked stroke in window pixels', () => {
    const { service } = setup();
    const bounds = service.strokeBounds('s1')!;
    expect(bounds.left).toBeCloseTo(100 - 1);
    expect(bounds.width).toBeCloseTo(200 + 2);
  });

  it('deletes and moves the stroke, undoably', () => {
    const { editor, service } = setup();
    expect(service.moveStroke('s1', 40, 80)).toBe(true);
    expect(editor.strokes('page:0')[0]!.points[0]).toEqual([0.35, 0.35]);
    service.undo();
    expect(editor.strokes('page:0')[0]!.points[0]).toEqual([0.25, 0.25]);
    expect(service.removeStroke('s1')).toBe(true);
    expect(editor.strokes('page:0')).toHaveLength(0);
    service.undo();
    expect(editor.strokes('page:0')).toHaveLength(1);
  });
});
