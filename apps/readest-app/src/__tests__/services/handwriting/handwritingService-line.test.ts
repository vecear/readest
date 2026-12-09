// @vitest-environment node
import { describe, it, expect } from 'vitest';

import { HandwritingEditor } from '@/services/handwriting/editor';
import { HandwritingService } from '@/services/handwriting/handwritingService';
import type { InkPoint } from '@/services/handwriting/model';

const rect = { left: 0, top: 0, width: 400, height: 800 };

type Internals = {
  onBatch: (points: InkPoint[], kind: string, erase: boolean) => void;
  shift: boolean;
  backend: string | null;
};
const input = (service: HandwritingService) => service as unknown as Internals;

const lineService = (editor = new HandwritingEditor()) =>
  new HandwritingService(editor, 'pdf:1', rect, { tool: 'line', color: '#1f6feb' });

describe('HandwritingService line tool', () => {
  it('commits a drag as a stroke of exactly its two end points', () => {
    const editor = new HandwritingEditor();
    const service = lineService(editor);
    input(service).onBatch([[0.1, 0.1, 0.4]], 'move', false);
    input(service).onBatch(
      [
        [0.2, 0.25, 0.6],
        [0.3, 0.2, 0.7],
      ],
      'move',
      false,
    );
    input(service).onBatch([[0.5, 0.4, 0.5]], 'end', false);
    const strokes = editor.strokes('pdf:1');
    expect(strokes).toHaveLength(1);
    expect(strokes[0]!.points).toEqual([
      [0.1, 0.1],
      [0.5, 0.4],
    ]);
  });

  it('stores a line as plain pen ink in the pen color, so older apps draw it too', () => {
    const editor = new HandwritingEditor();
    const service = lineService(editor);
    input(service).onBatch(
      [
        [0.1, 0.1],
        [0.5, 0.4],
      ],
      'end',
      false,
    );
    const [stroke] = editor.strokes('pdf:1');
    expect(stroke).not.toHaveProperty('tool');
    expect(stroke!.color).toBe('#1f6feb');
  });

  it('previews a straight line from the start to the pointer while dragging', () => {
    const service = lineService();
    input(service).onBatch([[0.1, 0.1]], 'move', false);
    input(service).onBatch(
      [
        [0.2, 0.3],
        [0.4, 0.3],
      ],
      'move',
      false,
    );
    expect(service.liveStrokes()[0]!.points).toEqual([
      [0.1, 0.1],
      [0.4, 0.3],
    ]);
    input(service).onBatch([[0.4, 0.6]], 'move', false);
    expect(service.liveStrokes()[0]!.points).toEqual([
      [0.1, 0.1],
      [0.4, 0.6],
    ]);
  });

  it('snaps a nearly horizontal line flat', () => {
    const editor = new HandwritingEditor();
    const service = lineService(editor);
    input(service).onBatch(
      [
        [0.1, 0.5],
        [0.6, 0.503],
      ],
      'end',
      false,
    );
    expect(editor.strokes('pdf:1')[0]!.points).toEqual([
      [0.1, 0.5],
      [0.6, 0.5],
    ]);
  });

  it('snaps a nearly vertical line upright', () => {
    const editor = new HandwritingEditor();
    const service = lineService(editor);
    input(service).onBatch(
      [
        [0.5, 0.1],
        [0.505, 0.4],
      ],
      'end',
      false,
    );
    expect(editor.strokes('pdf:1')[0]!.points).toEqual([
      [0.5, 0.1],
      [0.5, 0.4],
    ]);
  });

  it('forces horizontal or vertical while Shift is held', () => {
    const editor = new HandwritingEditor();
    const service = lineService(editor);
    input(service).shift = true;
    input(service).onBatch(
      [
        [0.1, 0.1],
        [0.5, 0.15],
      ],
      'end',
      false,
    );
    expect(editor.strokes('pdf:1')[0]!.points).toEqual([
      [0.1, 0.1],
      [0.5, 0.1],
    ]);
  });

  it('drops a drag too short to be a line, as a stray tap', () => {
    const editor = new HandwritingEditor();
    const service = lineService(editor);
    input(service).onBatch(
      [
        [0.1, 0.1],
        [0.102, 0.101],
      ],
      'end',
      false,
    );
    expect(editor.strokes('pdf:1')).toEqual([]);
    expect(service.liveStrokes()).toEqual([]);
    // A single tap is no line either.
    input(service).onBatch([[0.3, 0.3]], 'end', false);
    expect(editor.strokes('pdf:1')).toEqual([]);
  });

  it('is erased by an eraser sweep across it', () => {
    const editor = new HandwritingEditor();
    const service = lineService(editor);
    input(service).onBatch(
      [
        [0.1, 0.5],
        [0.9, 0.5],
      ],
      'end',
      false,
    );
    expect(editor.strokes('pdf:1')).toHaveLength(1);
    // Sweep down across the middle of the line, nowhere near its end points.
    input(service).onBatch(
      [
        [0.5, 0.45],
        [0.5, 0.55],
      ],
      'end',
      true,
    );
    expect(editor.strokes('pdf:1')).toEqual([]);
  });

  it('is undone and redone like any stroke', () => {
    const editor = new HandwritingEditor();
    const service = lineService(editor);
    input(service).onBatch(
      [
        [0.1, 0.5],
        [0.9, 0.5],
      ],
      'end',
      false,
    );
    service.undo();
    expect(editor.strokes('pdf:1')).toEqual([]);
    service.redo();
    expect(editor.strokes('pdf:1')[0]!.points).toEqual([
      [0.1, 0.5],
      [0.9, 0.5],
    ]);
  });

  it('leaves pen strokes as they were', () => {
    const editor = new HandwritingEditor();
    const service = new HandwritingService(editor, 'pdf:1', rect);
    input(service).shift = true;
    input(service).onBatch(
      [
        [0.1, 0.1, 0.5],
        [0.3, 0.4, 0.5],
        [0.5, 0.2, 0.5],
      ],
      'end',
      false,
    );
    expect(editor.strokes('pdf:1')[0]!.points).toHaveLength(3);
  });
});

describe('HandwritingService line tool on BOOX', () => {
  it('reports the line tool unavailable, since the e-ink panel paints the pen path itself', () => {
    const service = lineService();
    expect(service.supportsLine()).toBe(true);
    input(service).backend = 'boox';
    expect(service.supportsLine()).toBe(false);
  });

  it('keeps BOOX strokes as drawn rather than straightening them', () => {
    const editor = new HandwritingEditor();
    const service = lineService(editor);
    input(service).backend = 'boox';
    input(service).onBatch(
      [
        [0.1, 0.1],
        [0.3, 0.4],
        [0.5, 0.2],
      ],
      'end',
      false,
    );
    expect(editor.strokes('pdf:1')[0]!.points).toHaveLength(3);
  });
});
