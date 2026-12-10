// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { HandwritingDock } from '@/app/reader/components/handwriting/HandwritingBars';
import QuickActionMenu from '@/app/reader/components/annotator/QuickActionMenu';
import { HANDWRITING_COLORS, MARKER_COLORS } from '@/services/handwriting/model';

const h = vi.hoisted(() => ({ scrolled: false, dispatch: vi.fn() }));

vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (key: string, params?: Record<string, string>) =>
    key.replace(/\{\{(\w+)\}\}/g, (_m, name: string) => params?.[name] ?? ''),
}));
vi.mock('@/hooks/useResponsiveSize', () => ({ useResponsiveSize: (n: number) => n }));
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ appService: {} }) }));
vi.mock('@/utils/event', () => ({ eventDispatcher: { dispatch: h.dispatch } }));
vi.mock('@/store/readerStore', () => ({
  useReaderStore: () => ({ getViewSettings: () => ({ scrolled: h.scrolled }) }),
}));
vi.mock('@/store/settingsStore', () => ({
  useSettingsStore: () => ({ settings: { globalViewSettings: { isEink: false } } }),
}));

afterEach(() => {
  cleanup();
  h.dispatch.mockClear();
  h.scrolled = false;
});

describe('Draw in the instant annotation tools', () => {
  it('starts drawing on this book', () => {
    render(<QuickActionMenu bookKey='book-1' onActionSelect={vi.fn()} />);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Instant Draw' }));
    expect(h.dispatch).toHaveBeenCalledWith('handwriting', { action: 'toggle', bookKey: 'book-1' });
  });

  it('works in scrolled mode too', () => {
    h.scrolled = true;
    render(<QuickActionMenu bookKey='book-1' onActionSelect={vi.fn()} />);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Instant Draw' }));
    expect(h.dispatch).toHaveBeenCalledWith('handwriting', { action: 'toggle', bookKey: 'book-1' });
  });
});

describe('drawing bars', () => {
  const dockProps = () => ({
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
  });

  it('saves the drawing, then closes from its last button', () => {
    const props = dockProps();
    render(<HandwritingDock {...props} />);
    const labels = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(labels.slice(-2)).toEqual(['Save', 'Close']);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(props.onSave).toHaveBeenCalled();
    expect(props.onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(props.onClose).toHaveBeenCalled();
  });

  it('keeps paging, save and close on screen on a narrow phone, scrolling the tools instead', () => {
    // Eleven buttons need ~436px; a 360-400px phone pushed Close off screen.
    render(<HandwritingDock {...dockProps()} textAvailable />);
    const tools = screen.getByRole('button', { name: 'Pen' }).parentElement!;
    const paging = screen.getByRole('button', { name: 'Close' }).closest('[dir="ltr"]')!;
    expect(tools.className).toContain('overflow-x-auto');
    expect(tools.className).toContain('min-w-0');
    expect(paging.className).toContain('shrink-0');
  });

  it('fills the bottom safe area with its own background instead of floating above it', () => {
    const { container } = render(<HandwritingDock {...dockProps()} bottomInset={34} />);
    const dock = container.firstElementChild as HTMLElement;
    expect(dock.className).toContain('bottom-0');
    expect(dock.className).toContain('box-content');
    expect(dock.style.bottom).toBe('');
    expect(dock.style.paddingBottom).toBe('34px');
  });

  it('offers the pen, marker and eraser side by side', () => {
    const props = dockProps();
    render(<HandwritingDock {...props} />);
    expect(screen.getByRole('button', { name: 'Pen' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Eraser' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Marker' }));
    expect(props.onSelectTool).toHaveBeenCalledWith('marker');
  });

  it('offers a straight line tool that draws in the pen palette', () => {
    const props = dockProps();
    render(<HandwritingDock {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Line' }));
    expect(props.onSelectTool).toHaveBeenCalledWith('line');
    cleanup();

    render(<HandwritingDock {...dockProps()} tool='line' />);
    const line = screen.getByRole('button', { name: 'Line' });
    expect(line.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Pen' }).getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Style' }));
    expect(screen.getAllByRole('button', { name: 'Ink Color' })).toHaveLength(
      HANDWRITING_COLORS.length,
    );
  });

  it('hides the line tool where the pen backend cannot draw one', () => {
    render(<HandwritingDock {...dockProps()} lineAvailable={false} />);
    expect(screen.queryByRole('button', { name: 'Line' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Pen' })).toBeTruthy();
  });

  it('opens the active tool options with its own palette from the Style button', () => {
    render(<HandwritingDock {...dockProps()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Style' }));
    expect(screen.getAllByRole('button', { name: 'Ink Color' })).toHaveLength(
      HANDWRITING_COLORS.length,
    );
    cleanup();

    render(<HandwritingDock {...dockProps()} tool='marker' penColor={MARKER_COLORS[0]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Style' }));
    const swatches = screen.getAllByRole('button', { name: 'Ink Color' });
    expect(swatches).toHaveLength(MARKER_COLORS.length);
    expect(swatches[0]!.getAttribute('aria-pressed')).toBe('true');
  });

  it('hands a press on the tool in use to the reader, which closes the tools', () => {
    const props = dockProps();
    render(<HandwritingDock {...props} />);
    const pen = screen.getByRole('button', { name: 'Pen' });
    expect(pen.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(pen);
    expect(props.onSelectTool).toHaveBeenCalledWith('pen');
    expect(screen.queryByRole('button', { name: 'Ink Color' })).toBeNull();
  });

  it('hands a press on the text tool in use to the reader as well', () => {
    const onSelectText = vi.fn();
    render(
      <HandwritingDock {...dockProps()} textAvailable textActive onSelectText={onSelectText} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Text' }));
    expect(onSelectText).toHaveBeenCalled();
  });

  it('puts the Style button after the pens and Text, and has no style for the eraser', () => {
    const { rerender } = render(<HandwritingDock {...dockProps()} textAvailable />);
    const labels = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(labels.slice(0, 6)).toEqual(['Pen', 'Marker', 'Line', 'Text', 'Style', 'Eraser']);
    const style = () => screen.getByRole('button', { name: 'Style' }) as HTMLButtonElement;
    expect(style().disabled).toBe(false);
    rerender(<HandwritingDock {...dockProps()} textAvailable erasing />);
    expect(style().disabled).toBe(true);
  });

  it('lights exactly one tool', () => {
    const { rerender } = render(<HandwritingDock {...dockProps()} textAvailable />);
    const lit = () =>
      screen
        .getAllByRole('button')
        .filter((b) => b.getAttribute('aria-pressed') === 'true')
        .map((b) => b.getAttribute('aria-label'));
    expect(lit()).toEqual(['Pen']);
    rerender(<HandwritingDock {...dockProps()} textAvailable textActive />);
    expect(lit()).toEqual(['Text']);
    rerender(<HandwritingDock {...dockProps()} textAvailable erasing />);
    expect(lit()).toEqual(['Eraser']);
  });

  it('draws every dock button in the same square, tools included', () => {
    render(<HandwritingDock {...dockProps()} />);
    for (const button of screen.getAllByRole('button')) {
      expect(button.className).toContain('h-8');
      expect(button.className).toContain('w-8');
    }
  });

  it('wires the dock tools', () => {
    const props = dockProps();
    render(<HandwritingDock {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Eraser' }));
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Redo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous Page' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next Page' }));
    expect(props.onToggleErase).toHaveBeenCalled();
    expect(props.onUndo).toHaveBeenCalled();
    expect(props.onRedo).toHaveBeenCalled();
    expect(props.onTurnLeft).toHaveBeenCalled();
    expect(props.onTurnRight).toHaveBeenCalled();
  });

  it('keeps the width slider open while choosing a fine pen width', () => {
    const props = dockProps();
    render(<HandwritingDock {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Style' }));
    const slider = screen.getByRole('slider', { name: 'Pen Size' });
    expect(Number(slider.getAttribute('min'))).toBeLessThan(0.004);
    fireEvent.change(slider, { target: { value: '0.001' } });
    expect(props.onSelectWidth).toHaveBeenCalledWith(0.001);
    expect(screen.getByRole('slider', { name: 'Pen Size' })).toBeTruthy();
  });
});
