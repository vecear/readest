// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';

import {
  createAnnotationKeyHandlers,
  createTextModeKeyGuard,
  type AnnotationKeyContext,
} from '@/app/reader/components/annotationSelect/annotationKeys';

const textActions = () => ({
  hasSelection: vi.fn(() => false),
  isEditing: vi.fn(() => false),
  createAtCenter: vi.fn(() => true),
  nudge: vi.fn(() => false),
  stepSize: vi.fn(() => false),
  editSelected: vi.fn(() => false),
  deleteSelected: vi.fn(() => false),
  clearSelection: vi.fn(() => false),
  undo: vi.fn(),
  redo: vi.fn(),
});

const context = (overrides: Partial<AnnotationKeyContext> = {}) => {
  const text = textActions();
  const ctx: AnnotationKeyContext = {
    enabled: () => true,
    textAvailable: () => true,
    drawing: () => false,
    textMode: () => false,
    lastDomain: () => null,
    text: () => text,
    ink: {
      deleteSelected: vi.fn(() => false),
      nudge: vi.fn(() => false),
      clearSelection: vi.fn(() => false),
      undo: vi.fn(),
      redo: vi.fn(),
    },
    toggleTextMode: vi.fn(),
    enterTextMode: vi.fn(),
    toggleDrawing: vi.fn(),
    selectTool: vi.fn(),
    toggleEraser: vi.fn(),
    saveDrawing: vi.fn(() => true),
    closeTools: vi.fn(() => false),
    overlayOpen: () => false,
    closeToolOptions: vi.fn(() => false),
    exportPdf: vi.fn(() => true),
    ...overrides,
  };
  return { ctx, text, handlers: createAnnotationKeyHandlers(ctx) };
};

const key = (k: string, init: KeyboardEventInit = {}) =>
  new KeyboardEvent('keydown', { key: k, ...init });

describe('annotation key handlers', () => {
  it('do nothing where disabled (phones, other books)', () => {
    const { ctx, handlers } = context({ enabled: () => false });
    expect(handlers.onToggleTextMode!(key('x'))).toBe(false);
    expect(handlers.onUndoAnnotation!(key('z', { ctrlKey: true }))).toBe(false);
    expect(ctx.toggleTextMode).not.toHaveBeenCalled();
  });

  it('toggles text mode, only where text boxes are offered', () => {
    const { ctx, handlers } = context();
    expect(handlers.onToggleTextMode!(key('x'))).toBe(true);
    expect(ctx.toggleTextMode).toHaveBeenCalled();
    const off = context({ textAvailable: () => false });
    expect(off.handlers.onToggleTextMode!(key('x'))).toBe(false);
  });

  it('adds a text box in the middle of the page, entering text mode first', () => {
    const { ctx, text, handlers } = context();
    expect(handlers.onAddTextBox!(key('Insert'))).toBe(true);
    expect(ctx.enterTextMode).toHaveBeenCalled();
    expect(text.createAtCenter).toHaveBeenCalled();
  });

  it('switches drawing tools', () => {
    const { ctx, handlers } = context();
    handlers.onSelectPen!(key('p'));
    handlers.onSelectMarker!(key('g'));
    handlers.onSelectLine!(key('i'));
    expect(vi.mocked(ctx.selectTool).mock.calls.map(([t]) => t)).toEqual(['pen', 'marker', 'line']);
    handlers.onToggleEraser!(key('r'));
    expect(ctx.toggleEraser).toHaveBeenCalled();
    handlers.onToggleDrawingTools!(key('D', { shiftKey: true }));
    expect(ctx.toggleDrawing).toHaveBeenCalled();
  });

  it('undoes in the mode in use, else the last kind of edit', () => {
    const inText = context({ drawing: () => true, textMode: () => true });
    inText.handlers.onUndoAnnotation!(key('z', { ctrlKey: true }));
    expect(inText.text.undo).toHaveBeenCalled();
    const drawing = context({ drawing: () => true });
    drawing.handlers.onRedoAnnotation!(key('y', { ctrlKey: true }));
    expect(drawing.ctx.ink.redo).toHaveBeenCalled();
    const reading = context({ lastDomain: () => 'ink' });
    expect(reading.handlers.onUndoAnnotation!(key('z', { ctrlKey: true }))).toBe(true);
    expect(reading.ctx.ink.undo).toHaveBeenCalled();
    const fresh = context();
    expect(fresh.handlers.onUndoAnnotation!(key('z', { ctrlKey: true }))).toBe(false);
  });

  it('deletes, nudges and resizes only a selection, else lets the key through', () => {
    const { ctx, text, handlers } = context();
    expect(handlers.onDeleteAnnotation!(key('Delete'))).toBe(false);
    expect(handlers.onNudgeAnnotation!(key('ArrowLeft'))).toBe(false);
    expect(handlers.onIncreaseTextSize!(key(']', { ctrlKey: true }))).toBe(false);
    expect(handlers.onEditTextBox!(key('Enter'))).toBe(false);
    text.nudge.mockReturnValue(true);
    expect(handlers.onNudgeAnnotation!(key('ArrowLeft', { shiftKey: true }))).toBe(true);
    expect(text.nudge).toHaveBeenLastCalledWith(-10, 0);
    vi.mocked(ctx.ink.deleteSelected).mockReturnValue(true);
    expect(handlers.onDeleteAnnotation!(key('Delete'))).toBe(true);
  });

  it('nudges by one pixel, or ten with Shift, from keys sent by the page frame', () => {
    const { text, handlers } = context();
    text.nudge.mockReturnValue(true);
    const fromFrame = new MessageEvent('message', {
      data: { type: 'iframe-keydown', key: 'ArrowDown', shiftKey: false },
    });
    handlers.onNudgeAnnotation!(fromFrame);
    expect(text.nudge).toHaveBeenLastCalledWith(0, 1);
  });

  it('stops other reader shortcuts from also handling a key it took', () => {
    const { text, handlers } = context();
    text.deleteSelected.mockReturnValue(true);
    const event = key('Delete');
    const stop = vi.spyOn(event, 'stopImmediatePropagation');
    handlers.onDeleteAnnotation!(event);
    expect(stop).toHaveBeenCalled();
  });

  it('drops a selection on Escape, and with no tool on stops there', () => {
    const { ctx, text, handlers } = context();
    text.clearSelection.mockReturnValue(true);
    expect(handlers.onEscape!(key('Escape'))).toBe(true);
    expect(ctx.closeTools).toHaveBeenCalled();
    const idle = context();
    expect(idle.handlers.onEscape!(key('Escape'))).toBe(false);
  });

  it('closes the tool on one Escape, a selection in it dropped along the way', () => {
    const closeTools = vi.fn(() => true);
    const { ctx, text, handlers } = context({ drawing: () => true, closeTools });
    text.clearSelection.mockReturnValue(true);
    vi.mocked(ctx.ink.clearSelection).mockReturnValue(true);
    expect(handlers.onEscape!(key('Escape'))).toBe(true);
    expect(text.clearSelection).toHaveBeenCalled();
    expect(ctx.ink.clearSelection).toHaveBeenCalled();
    expect(closeTools).toHaveBeenCalledTimes(1);
  });

  it('closes the quick action on Escape too', () => {
    const closeTools = vi.fn(() => true);
    const { handlers } = context({ closeTools });
    expect(handlers.onEscape!(key('Escape'))).toBe(true);
    expect(closeTools).toHaveBeenCalled();
  });

  it('leaves Escape to an open dialog or popup', () => {
    const closeTools = vi.fn(() => true);
    const { text, handlers } = context({
      drawing: () => true,
      closeTools,
      overlayOpen: () => true,
    });
    text.clearSelection.mockReturnValue(true);
    expect(handlers.onEscape!(key('Escape'))).toBe(false);
    expect(closeTools).not.toHaveBeenCalled();
    expect(text.clearSelection).not.toHaveBeenCalled();
  });

  it('saves the drawing only while drawing, and exports the annotated PDF', () => {
    const reading = context();
    expect(reading.handlers.onSaveDrawing!(key('s', { ctrlKey: true }))).toBe(false);
    const drawing = context({ drawing: () => true });
    expect(drawing.handlers.onSaveDrawing!(key('s', { ctrlKey: true }))).toBe(true);
    expect(
      drawing.handlers.onExportAnnotatedPdf!(key('E', { ctrlKey: true, shiftKey: true })),
    ).toBe(true);
  });

  it('closes an open Style panel on Escape before the tool', () => {
    const closeTools = vi.fn(() => true);
    const closeToolOptions = vi.fn(() => true);
    const { text, handlers } = context({
      drawing: () => true,
      textMode: () => true,
      closeTools,
      closeToolOptions,
    });
    expect(handlers.onEscape!(key('Escape'))).toBe(true);
    expect(closeToolOptions).toHaveBeenCalledOnce();
    expect(closeTools).not.toHaveBeenCalled();
    expect(text.clearSelection).not.toHaveBeenCalled();
    closeToolOptions.mockReturnValue(false);
    expect(handlers.onEscape!(key('Escape'))).toBe(true);
    expect(closeTools).toHaveBeenCalledOnce();
  });
});

describe('text mode key guard', () => {
  const plain = (
    k: string,
    mods: Partial<Record<'ctrlKey' | 'altKey' | 'metaKey' | 'shiftKey', boolean>> = {},
  ) => ({
    key: k,
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    shiftKey: false,
    ...mods,
  });

  it("holds back the reader's letter keys while the text tool is on", () => {
    const { ctx } = context({ drawing: () => true, textMode: () => true });
    const guard = createTextModeKeyGuard(ctx);
    const event = key('t');
    const stop = vi.spyOn(event, 'stopImmediatePropagation');
    expect(guard(plain('t'), event)).toBe(true);
    expect(stop).toHaveBeenCalled();
    expect(guard(plain('L', { shiftKey: true }), key('L', { shiftKey: true }))).toBe(true);
  });

  it('lets arrows, paging, Escape, space and modified keys through', () => {
    const { ctx } = context({ drawing: () => true, textMode: () => true });
    const guard = createTextModeKeyGuard(ctx);
    for (const k of [
      'ArrowLeft',
      'ArrowRight',
      'PageUp',
      'PageDown',
      'Escape',
      ' ',
      'Enter',
      '?',
    ]) {
      expect(guard(plain(k), key(k))).toBe(false);
    }
    expect(guard(plain('b', { ctrlKey: true }), key('b', { ctrlKey: true }))).toBe(false);
    expect(guard(plain('f', { metaKey: true }), key('f', { metaKey: true }))).toBe(false);
    expect(guard(plain('t', { altKey: true }), key('t', { altKey: true }))).toBe(false);
  });

  it('leaves the keys alone outside text mode, with a dialog up, or where disabled', () => {
    const t = () => key('t');
    expect(createTextModeKeyGuard(context().ctx)(plain('t'), t())).toBe(false);
    expect(createTextModeKeyGuard(context({ drawing: () => true }).ctx)(plain('t'), t())).toBe(
      false,
    );
    const overlay = context({ drawing: () => true, textMode: () => true, overlayOpen: () => true });
    expect(createTextModeKeyGuard(overlay.ctx)(plain('t'), t())).toBe(false);
    const off = context({ drawing: () => true, textMode: () => true, enabled: () => false });
    expect(createTextModeKeyGuard(off.ctx)(plain('t'), t())).toBe(false);
  });
});
