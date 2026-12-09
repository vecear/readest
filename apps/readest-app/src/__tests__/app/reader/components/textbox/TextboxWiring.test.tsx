// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import HandwritingOverlay from '@/app/reader/components/handwriting/HandwritingOverlay';
import { TEXTBOX_FONT_SIZES } from '@/services/textbox/model';

type Props = Record<string, unknown> & { [key: string]: (...args: unknown[]) => unknown };

const h = vi.hoisted(() => ({
  enabled: true,
  fixedLayout: true,
  lineAvailable: true,
  dock: null as Props | null,
  canvas: null as Props | null,
  overlay: null as Props | null,
  handle: { undo: vi.fn(), redo: vi.fn(), restyle: vi.fn() },
  hw: { undo: vi.fn(), redo: vi.fn(), selectTool: vi.fn(), setErasing: vi.fn() },
}));

vi.mock('@/app/reader/hooks/useHandwriting', () => ({
  useHandwriting: () => ({
    visible: true,
    editable: true,
    enabled: h.enabled,
    setEnabled: vi.fn(),
    hitTest: () => false,
    layers: [],
    cellRect: { left: 0, top: 0, width: 400, height: 800 },
    containerRef: vi.fn(),
    attach: vi.fn(),
    detach: vi.fn(),
    erasing: false,
    setErasing: h.hw.setErasing,
    undo: h.hw.undo,
    redo: h.hw.redo,
    turnPage: vi.fn(),
    penColor: '#1a1a1a',
    penWidth: 0.004,
    selectPenColor: vi.fn(),
    selectPenWidth: vi.fn(),
    tool: 'pen',
    selectTool: h.hw.selectTool,
    lineAvailable: h.lineAvailable,
    saveDrawing: vi.fn(),
  }),
}));
vi.mock('@/store/bookDataStore', () => ({
  useBookData: () => ({ isFixedLayout: h.fixedLayout }),
}));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));
vi.mock('@/store/readerStore', () => ({
  useReaderStore: () => ({ setHoveredBookKey: vi.fn() }),
}));
vi.mock('@/app/reader/components/handwriting/HandwritingBars', () => ({
  HandwritingDock: (props: Props) => {
    h.dock = props;
    return null;
  },
}));
vi.mock('@/app/reader/components/handwriting/HandwritingCanvas', () => ({
  default: (props: Props) => {
    h.canvas = props;
    return null;
  },
}));
vi.mock('@/app/reader/components/textbox/TextboxOverlay', async () => {
  const { forwardRef, useImperativeHandle } = await import('react');
  return {
    default: forwardRef((props: Props, ref) => {
      h.overlay = props;
      useImperativeHandle(ref, () => h.handle);
      return null;
    }),
  };
});

const insets = { top: 0, right: 0, bottom: 0, left: 0 };
const renderOverlay = () => render(<HandwritingOverlay bookKey='book-1' gridInsets={insets} />);
const dock = () => h.dock!;

beforeEach(() => {
  h.enabled = true;
  h.fixedLayout = true;
  h.lineAvailable = true;
  h.dock = h.canvas = h.overlay = null;
  vi.clearAllMocks();
});
afterEach(cleanup);

describe('text boxes in the handwriting overlay', () => {
  it('shows a PDF’s text boxes even when not drawing', () => {
    h.enabled = false;
    renderOverlay();
    expect(h.overlay).toBeTruthy();
    expect(h.overlay!['active']).toBe(false);
  });

  it('turns the text tool on from the dock and keeps the pen off meanwhile', () => {
    renderOverlay();
    expect(dock()['textAvailable']).toBe(true);
    expect(h.canvas!['interactive']).toBe(true);
    act(() => void dock()['onSelectText']!());
    expect(dock()['textActive']).toBe(true);
    expect(h.overlay!['active']).toBe(true);
    // No ink while typing: the pen backend lets go of the page.
    expect(h.canvas!['interactive']).toBe(false);
  });

  it('sends undo and redo to the text boxes while the text tool is on', () => {
    renderOverlay();
    act(() => void dock()['onSelectText']!());
    act(() => void dock()['onUndo']!());
    act(() => void dock()['onRedo']!());
    expect(h.handle.undo).toHaveBeenCalled();
    expect(h.handle.redo).toHaveBeenCalled();
    expect(h.hw.undo).not.toHaveBeenCalled();
  });

  it('goes back to drawing when a pen is picked', () => {
    renderOverlay();
    act(() => void dock()['onSelectText']!());
    act(() => void dock()['onSelectTool']!('pen'));
    expect(dock()['textActive']).toBe(false);
    expect(h.hw.selectTool).toHaveBeenCalledWith('pen');
    expect(h.canvas!['interactive']).toBe(true);
  });

  it('applies the picked color and size to new boxes and the selected one', () => {
    renderOverlay();
    act(() => void dock()['onSelectText']!());
    act(() => void dock()['onSelectTextColor']!('#c2410c'));
    act(() => void dock()['onSelectTextSize']!('large'));
    expect(h.overlay!['style']).toEqual({ color: '#c2410c', fontSize: TEXTBOX_FONT_SIZES.large });
    expect(h.handle.restyle).toHaveBeenCalledWith({ color: '#c2410c' });
    expect(h.handle.restyle).toHaveBeenCalledWith({ fontSize: TEXTBOX_FONT_SIZES.large });
    expect(dock()['textSize']).toBe('large');
  });

  it('offers no text tool and shows no boxes in a reflowable book', () => {
    h.fixedLayout = false;
    renderOverlay();
    expect(dock()['textAvailable']).toBe(false);
    expect(h.overlay).toBeNull();
  });

  it('offers no text tool on the BOOX pen backend', () => {
    h.lineAvailable = false;
    renderOverlay();
    expect(dock()['textAvailable']).toBe(false);
  });

  it('ends the text tool when drawing ends', () => {
    const { rerender } = renderOverlay();
    act(() => void dock()['onSelectText']!());
    h.enabled = false;
    rerender(<HandwritingOverlay bookKey='book-1' gridInsets={insets} />);
    expect(h.overlay!['active']).toBe(false);
    h.enabled = true;
    rerender(<HandwritingOverlay bookKey='book-1' gridInsets={insets} />);
    expect(dock()['textActive']).toBe(false);
  });
});
