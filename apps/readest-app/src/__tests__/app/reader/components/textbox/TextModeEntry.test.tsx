// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import HandwritingOverlay from '@/app/reader/components/handwriting/HandwritingOverlay';
import { HandwritingDock } from '@/app/reader/components/handwriting/HandwritingBars';
import TextboxHeaderButton from '@/app/reader/components/textbox/TextboxHeaderButton';
import { useTextModeStore } from '@/app/reader/components/textbox/textModeStore';
import { eventDispatcher } from '@/utils/event';

const h = vi.hoisted(() => ({
  enabled: false,
  fixed: true,
  setEnabled: vi.fn(),
  setErasing: vi.fn(),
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
    selectTool: vi.fn(),
    saveDrawing: vi.fn(),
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
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));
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
      viewStates: { 'book-1': { drawingEnabled: h.enabled } },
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
vi.mock('@/app/reader/components/handwriting/HandwritingCanvas', () => ({ default: () => null }));

const insets = { top: 0, right: 0, bottom: 0, left: 0 };

beforeEach(() => {
  h.enabled = false;
  h.fixed = true;
  h.setEnabled.mockClear();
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
    expect(h.setEnabled).toHaveBeenCalledWith(false);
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
