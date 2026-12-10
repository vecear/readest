// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import HandwritingOverlay from '@/app/reader/components/handwriting/HandwritingOverlay';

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
  saved: { color: '#e11d48', pt: 10 } as {
    color: string;
    pt: number;
    bg?: boolean;
    bgColor?: string;
    bgOpacity?: number;
  },
  setColor: vi.fn(),
  setPt: vi.fn(),
  setBg: vi.fn(),
  setBgColor: vi.fn(),
  setBgOpacity: vi.fn(),
  desktop: false,
}));

vi.mock('@/app/reader/components/textbox/useTextboxStyle', () => ({
  useTextboxStyle: () => ({
    style: h.saved,
    setColor: h.setColor,
    setPt: h.setPt,
    setBg: h.setBg,
    setBgColor: h.setBgColor,
    setBgOpacity: h.setBgOpacity,
  }),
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
vi.mock('@/app/reader/components/annotationSelect/useDesktopAnnotations', () => ({
  useDesktopAnnotations: () => ({
    desktop: h.desktop,
    ink: { bounds: null, nudge: () => false },
    takePendingErase: () => false,
  }),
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
  h.saved = { color: '#e11d48', pt: 10 };
  h.desktop = false;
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

  it('starts new boxes with the color and size saved last time', () => {
    h.saved = { color: '#2563eb', pt: 8 };
    renderOverlay();
    expect(h.overlay!['style']).toEqual({ color: '#2563eb', pt: 8 });
    expect(dock()['textColor']).toBe('#2563eb');
    expect(dock()['textPt']).toBe(8);
  });

  it('saves the picked color and size and applies them to the selected box', () => {
    renderOverlay();
    act(() => void dock()['onSelectText']!());
    act(() => void dock()['onSelectTextColor']!('#c2410c'));
    act(() => void dock()['onSelectTextPt']!(14));
    expect(h.setColor).toHaveBeenCalledWith('#c2410c');
    expect(h.setPt).toHaveBeenCalledWith(14);
    expect(h.handle.restyle).toHaveBeenCalledWith({ color: '#c2410c' });
    expect(h.handle.restyle).toHaveBeenCalledWith({ pt: 14 });
  });

  it('shows the selected box’s own color and size in the dock', () => {
    renderOverlay();
    act(() => void dock()['onSelectText']!());
    const report = h.overlay!['onSelectedStyleChange'] as (s: unknown) => void;
    act(() => report({ color: '#7c3aed', pt: 18 }));
    expect(dock()['textColor']).toBe('#7c3aed');
    expect(dock()['textPt']).toBe(18);
    // New boxes keep the saved style.
    expect(h.overlay!['style']).toEqual({ color: '#e11d48', pt: 10 });
    act(() => report(null));
    expect(dock()['textColor']).toBe('#e11d48');
    expect(dock()['textPt']).toBe(10);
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

describe('text backing in the handwriting overlay', () => {
  it('shows the saved backing and saves and applies a new one', () => {
    h.saved = { color: '#e11d48', pt: 10, bg: true };
    renderOverlay();
    expect(dock()['textBg']).toBe(true);
    act(() => void dock()['onSelectTextBg']!(false));
    expect(h.setBg).toHaveBeenCalledWith(false);
    expect(h.handle.restyle).toHaveBeenCalledWith({ bg: false });
  });

  it('shows the selected box backing over the saved one', () => {
    renderOverlay();
    expect(dock()['textBg']).toBe(false);
    act(() => void h.overlay!['onSelectedStyleChange']!({ color: '#1a1a1a', pt: 8, bg: true }));
    expect(dock()['textBg']).toBe(true);
  });

  it('shows the saved backing color and opacity, and saves and applies new ones', () => {
    h.saved = { color: '#e11d48', pt: 10, bg: true, bgColor: '#fef9c3', bgOpacity: 0.5 };
    renderOverlay();
    expect(dock()['textBgColor']).toBe('#fef9c3');
    expect(dock()['textBgOpacity']).toBe(0.5);
    act(() => void dock()['onSelectTextBgColor']!('#dcfce7'));
    expect(h.setBgColor).toHaveBeenCalledWith('#dcfce7');
    expect(h.handle.restyle).toHaveBeenCalledWith({ bgColor: '#dcfce7' });
    act(() => void dock()['onSelectTextBgOpacity']!(0.75));
    expect(h.setBgOpacity).toHaveBeenCalledWith(0.75);
    expect(h.handle.restyle).toHaveBeenCalledWith({ bgOpacity: 0.75 });
  });
});

describe('floating text style panel wiring', () => {
  it('is offered to the boxes on desktop only', () => {
    h.enabled = false;
    renderOverlay();
    expect(h.overlay!['stylePanel']).toBe(false);
    cleanup();
    h.desktop = true;
    renderOverlay();
    expect(h.overlay!['stylePanel']).toBe(true);
  });

  it('remembers a pick in the panel for new boxes, without entering text mode', () => {
    h.enabled = false;
    h.desktop = true;
    renderOverlay();
    const picked = h.overlay!['onStylePicked']!;
    act(() => void picked({ color: '#2563eb' }));
    act(() => void picked({ pt: 14 }));
    act(() => void picked({ bg: true }));
    act(() => void picked({ bgColor: '' }));
    act(() => void picked({ bgOpacity: 0.4 }));
    expect(h.setColor).toHaveBeenCalledWith('#2563eb');
    expect(h.setPt).toHaveBeenCalledWith(14);
    expect(h.setBg).toHaveBeenCalledWith(true);
    expect(h.setBgColor).toHaveBeenCalledWith('');
    expect(h.setBgOpacity).toHaveBeenCalledWith(0.4);
    // The box itself is restyled by the overlay; the tools stay off.
    expect(h.handle.restyle).not.toHaveBeenCalled();
    expect(h.overlay!['active']).toBe(false);
    expect(h.dock).toBeNull();
  });
});
