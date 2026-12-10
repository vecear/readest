// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import HandwritingOverlay from '@/app/reader/components/handwriting/HandwritingOverlay';
import { HandwritingDock } from '@/app/reader/components/handwriting/HandwritingBars';
import TextboxHeaderButton from '@/app/reader/components/textbox/TextboxHeaderButton';
import DrawHeaderButton from '@/app/reader/components/tools/DrawHeaderButton';
import { useTextModeStore } from '@/app/reader/components/textbox/textModeStore';
import { eventDispatcher } from '@/utils/event';

const h = vi.hoisted(() => ({
  enabled: false,
  fixed: true,
  setEnabled: vi.fn(),
  setErasing: vi.fn(),
  saveDrawing: vi.fn(),
  selectTool: vi.fn(),
  quick: null as string | null,
  saveViewSettings: vi.fn(),
  dockProps: null as Record<string, unknown> | null,
}));

vi.mock('@/app/reader/hooks/useHandwriting', () => ({
  useHandwriting: () => ({
    visible: true,
    editable: true,
    enabled: h.enabled,
    setEnabled: h.setEnabled,
    hitTest: () => false,
    layers: [],
    cellRect: { left: 0, top: 0, width: 400, height: 800 },
    containerRef: vi.fn(),
    attach: vi.fn(),
    detach: vi.fn(),
    erasing: false,
    setErasing: h.setErasing,
    undo: vi.fn(),
    redo: vi.fn(),
    turnPage: vi.fn(),
    penColor: '#1a1a1a',
    penWidth: 0.004,
    selectPenColor: vi.fn(),
    selectPenWidth: vi.fn(),
    tool: 'pen',
    selectTool: h.selectTool,
    saveDrawing: h.saveDrawing,
    lineAvailable: true,
  }),
}));
vi.mock('@/app/reader/components/annotationSelect/useDesktopAnnotations', () => ({
  useDesktopAnnotations: () => ({
    desktop: false,
    ink: { bounds: null, nudge: () => false },
    takePendingErase: () => false,
  }),
}));
vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (key: string, params?: Record<string, string>) =>
    key.replace(/\{\{(\w+)\}\}/g, (_m, name: string) => params?.[name] ?? ''),
}));
vi.mock('@/hooks/useResponsiveSize', () => ({ useResponsiveSize: (n: number) => n }));
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ appService: { isMobile: true } }) }));
vi.mock('@/app/reader/components/textbox/useTextboxStyle', () => ({
  useTextboxStyle: () => ({
    style: { color: '#e11d48', pt: 10 },
    setColor: vi.fn(),
    setPt: vi.fn(),
  }),
}));
vi.mock('@/store/readerStore', () => ({
  useReaderStore: (selector?: (s: unknown) => unknown) => {
    const state = {
      setHoveredBookKey: vi.fn(),
      viewStates: {
        'book-1': {
          drawingEnabled: h.enabled,
          viewSettings: { enableAnnotationQuickActions: true, annotationQuickAction: h.quick },
        },
      },
    };
    return selector ? selector(state) : state;
  },
}));
vi.mock('@/store/settingsStore', () => ({
  useSettingsStore: () => ({ settings: { globalViewSettings: { isEink: false } } }),
}));
vi.mock('@/store/bookDataStore', () => ({
  useBookData: () => ({ isFixedLayout: h.fixed }),
}));
vi.mock('@/app/reader/components/textbox/TextboxOverlay', () => ({ default: () => null }));
vi.mock('@/helpers/settings', () => ({ saveViewSettings: h.saveViewSettings }));
vi.mock('@/app/reader/components/handwriting/HandwritingCanvas', () => ({ default: () => null }));

const insets = { top: 0, right: 0, bottom: 0, left: 0 };

beforeEach(() => {
  h.enabled = false;
  h.fixed = true;
  h.quick = null;
  h.setEnabled.mockClear();
  h.saveDrawing.mockClear();
  h.selectTool.mockClear();
  h.saveViewSettings.mockClear();
  useTextModeStore.setState({ modes: {}, optionsRequests: {} });
});
afterEach(cleanup);

describe('text mode store', () => {
  it('keeps text mode per book', () => {
    useTextModeStore.getState().setTextMode('book-1', true);
    expect(useTextModeStore.getState().modes['book-1']).toBe(true);
    expect(useTextModeStore.getState().modes['book-2']).toBeFalsy();
  });
});

describe('header Text button', () => {
  it('is offered only on fixed-layout books', () => {
    h.fixed = false;
    render(<TextboxHeaderButton bookKey='book-1' />);
    expect(screen.queryByRole('button', { name: 'Text Box' })).toBeNull();
  });

  it('asks the book for text mode', () => {
    const dispatch = vi.spyOn(eventDispatcher, 'dispatch');
    render(<TextboxHeaderButton bookKey='book-1' />);
    fireEvent.click(screen.getByRole('button', { name: 'Text Box' }));
    expect(dispatch).toHaveBeenCalledWith('handwriting', { action: 'text', bookKey: 'book-1' });
    dispatch.mockRestore();
  });

  it('shows as pressed while the book is in text mode', () => {
    h.enabled = true;
    useTextModeStore.getState().setTextMode('book-1', true);
    render(<TextboxHeaderButton bookKey='book-1' />);
    expect(screen.getByRole('button', { name: 'Text Box' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });
});

describe('entering text mode from the header', () => {
  it('turns on the tools in text mode', async () => {
    render(<HandwritingOverlay bookKey='book-1' gridInsets={insets} />);
    await act(async () => {
      await eventDispatcher.dispatch('handwriting', { action: 'text', bookKey: 'book-1' });
    });
    expect(h.setEnabled).toHaveBeenCalledWith(true);
    expect(useTextModeStore.getState().modes['book-1']).toBe(true);
    expect(useTextModeStore.getState().optionsRequests['book-1']).toBe(true);
  });

  it('leaves the tools when pressed again in text mode', async () => {
    h.enabled = true;
    useTextModeStore.getState().setTextMode('book-1', true);
    render(<HandwritingOverlay bookKey='book-1' gridInsets={insets} />);
    await act(async () => {
      await eventDispatcher.dispatch('handwriting', { action: 'text', bookKey: 'book-1' });
    });
    expect(h.saveDrawing).toHaveBeenCalled();
    expect(h.setEnabled).toHaveBeenCalledWith(false);
    expect(h.saveDrawing.mock.invocationCallOrder[0]!).toBeLessThan(
      h.setEnabled.mock.invocationCallOrder[0]!,
    );
  });

  it('ignores other books', async () => {
    render(<HandwritingOverlay bookKey='book-1' gridInsets={insets} />);
    await act(async () => {
      await eventDispatcher.dispatch('handwriting', { action: 'text', bookKey: 'book-2' });
    });
    expect(h.setEnabled).not.toHaveBeenCalled();
  });
});

describe('dock text options', () => {
  const dockProps = {
    erasing: false,
    onToggleErase: vi.fn(),
    onUndo: vi.fn(),
    onRedo: vi.fn(),
    onTurnLeft: vi.fn(),
    onTurnRight: vi.fn(),
    penColor: '#1a1a1a',
    penWidth: 0.004,
    onSelectColor: vi.fn(),
    onSelectWidth: vi.fn(),
    onSave: vi.fn(),
    onClose: vi.fn(),
    tool: 'pen' as const,
    onSelectTool: vi.fn(),
    textAvailable: true,
    textActive: true,
  };

  it('opens the text options when asked, and reports it did', () => {
    const opened = vi.fn();
    const { rerender } = render(<HandwritingDock {...dockProps} onOptionsOpened={opened} />);
    expect(screen.queryByTestId('handwriting-options')).toBeNull();
    rerender(<HandwritingDock {...dockProps} openOptions onOptionsOpened={opened} />);
    expect(screen.getByTestId('handwriting-options')).toBeTruthy();
    expect(opened).toHaveBeenCalled();
  });

  it('opens the text options when mounted with the request', () => {
    render(<HandwritingDock {...dockProps} openOptions />);
    expect(screen.getByTestId('handwriting-options')).toBeTruthy();
  });
});

const fire = (action: string) =>
  act(async () => {
    await eventDispatcher.dispatch('handwriting', { action, bookKey: 'book-1' });
  });

describe('one tool at a time', () => {
  it('switches from text mode to the pen on Instant Draw, keeping the dock up', async () => {
    h.enabled = true;
    useTextModeStore.getState().setTextMode('book-1', true);
    render(<HandwritingOverlay bookKey='book-1' gridInsets={insets} />);
    await fire('toggle');
    expect(useTextModeStore.getState().modes['book-1']).toBe(false);
    expect(h.setEnabled).not.toHaveBeenCalledWith(false);
  });

  it('closes the drawing tools on Instant Draw again, saving first', async () => {
    h.enabled = true;
    render(<HandwritingOverlay bookKey='book-1' gridInsets={insets} />);
    await fire('toggle');
    expect(h.saveDrawing).toHaveBeenCalled();
    expect(h.setEnabled).toHaveBeenCalledWith(false);
  });

  it('turns the quick action off when a tool opens', async () => {
    h.quick = 'highlight';
    render(<HandwritingOverlay bookKey='book-1' gridInsets={insets} />);
    await fire('toggle');
    expect(h.saveViewSettings).toHaveBeenCalledWith(
      expect.anything(),
      'book-1',
      'annotationQuickAction',
      null,
      false,
      true,
    );
    expect(h.setEnabled).toHaveBeenCalledWith(true);
  });

  it('closes the dock, saving, when the quick action is turned on elsewhere', () => {
    h.enabled = true;
    const { rerender } = render(<HandwritingOverlay bookKey='book-1' gridInsets={insets} />);
    expect(h.setEnabled).not.toHaveBeenCalledWith(false);
    h.quick = 'underline';
    rerender(<HandwritingOverlay bookKey='book-1' gridInsets={insets} />);
    expect(h.saveDrawing).toHaveBeenCalled();
    expect(h.setEnabled).toHaveBeenCalledWith(false);
    expect(h.saveViewSettings).not.toHaveBeenCalled();
  });

  it('turns the quick action off when the dock opens some other way', () => {
    h.quick = 'highlight';
    const { rerender } = render(<HandwritingOverlay bookKey='book-1' gridInsets={insets} />);
    expect(h.saveViewSettings).not.toHaveBeenCalled();
    h.enabled = true;
    rerender(<HandwritingOverlay bookKey='book-1' gridInsets={insets} />);
    expect(h.saveViewSettings).toHaveBeenCalled();
  });

  it('closes the tools when the dock tool in use is pressed again', () => {
    h.enabled = true;
    render(<HandwritingOverlay bookKey='book-1' gridInsets={insets} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pen' }));
    expect(h.saveDrawing).toHaveBeenCalled();
    expect(h.setEnabled).toHaveBeenCalledWith(false);
  });

  it('switches dock tools without closing', () => {
    h.enabled = true;
    render(<HandwritingOverlay bookKey='book-1' gridInsets={insets} />);
    fireEvent.click(screen.getByRole('button', { name: 'Marker' }));
    expect(h.selectTool).toHaveBeenCalledWith('marker');
    expect(h.setEnabled).not.toHaveBeenCalledWith(false);
  });

  it('saves before closing from the Close button', () => {
    h.enabled = true;
    render(<HandwritingOverlay bookKey='book-1' gridInsets={insets} />);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(h.saveDrawing).toHaveBeenCalled();
    expect(h.setEnabled).toHaveBeenCalledWith(false);
  });
});

describe('header tool buttons', () => {
  const lit = () => ({
    text: screen.getByRole('button', { name: 'Text Box' }).getAttribute('aria-pressed') === 'true',
    draw: screen.getByRole('button', { name: 'Instant Draw' }).className.includes('bg-base-300/50'),
  });
  const header = () =>
    render(
      <>
        <TextboxHeaderButton bookKey='book-1' />
        <DrawHeaderButton bookKey='book-1' />
      </>,
    );

  it('lights neither in plain reading', () => {
    header();
    expect(lit()).toEqual({ text: false, draw: false });
  });

  it('lights only Instant Draw while drawing', () => {
    h.enabled = true;
    header();
    expect(lit()).toEqual({ text: false, draw: true });
  });

  it('lights only the Text button in text mode', () => {
    h.enabled = true;
    useTextModeStore.getState().setTextMode('book-1', true);
    header();
    expect(lit()).toEqual({ text: true, draw: false });
  });

  it('asks the book to toggle drawing', () => {
    const dispatch = vi.spyOn(eventDispatcher, 'dispatch');
    header();
    fireEvent.click(screen.getByRole('button', { name: 'Instant Draw' }));
    expect(dispatch).toHaveBeenCalledWith('handwriting', { action: 'toggle', bookKey: 'book-1' });
    dispatch.mockRestore();
  });
});
