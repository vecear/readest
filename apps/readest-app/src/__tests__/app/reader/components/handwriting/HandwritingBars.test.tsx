// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HandwritingDock } from '@/app/reader/components/handwriting/HandwritingBars';
import QuickActionMenu from '@/app/reader/components/annotator/QuickActionMenu';
import { HANDWRITING_COLORS, MARKER_COLORS } from '@/services/handwriting/model';

const h = vi.hoisted(() => ({ scrolled: false, dispatch: vi.fn(), flag: false }));

vi.mock('@/utils/fork', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/fork')>()),
  get FORK_DOCK_PAGING_BREAKPOINT() {
    return h.flag;
  },
}));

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

// Swatches are named by color now ("Ink Color: Black"), not all "Ink Color".
const INK_COLOR = /^Ink Color: /;

beforeEach(() => {
  h.flag = false;
});

afterEach(() => {
  cleanup();
  h.dispatch.mockClear();
  h.scrolled = false;
  h.flag = false;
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
    expect(screen.getAllByRole('button', { name: INK_COLOR })).toHaveLength(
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
    expect(screen.getAllByRole('button', { name: INK_COLOR })).toHaveLength(
      HANDWRITING_COLORS.length,
    );
    cleanup();

    render(<HandwritingDock {...dockProps()} tool='marker' penColor={MARKER_COLORS[0]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Style' }));
    const swatches = screen.getAllByRole('button', { name: INK_COLOR });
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
    expect(screen.queryByRole('button', { name: INK_COLOR })).toBeNull();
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

  it('names each ink swatch by its color, with a ring that shows on a dark panel', () => {
    render(<HandwritingDock {...dockProps()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Style' }));
    const black = screen.getByRole('button', { name: 'Ink Color: Black' });
    expect(black.getAttribute('aria-pressed')).toBe('true');
    expect(black.className).toContain('ring-1');
    expect(black.className).toContain('ring-base-content/30');
  });

  it('keeps the options open after a color is chosen, to go on adjusting', () => {
    // Choosing a color used to close the panel, unlike the size controls (U19).
    const props = dockProps();
    render(<HandwritingDock {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Style' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ink Color: Blue' }));
    expect(props.onSelectColor).toHaveBeenCalledWith(HANDWRITING_COLORS[1]);
    expect(screen.getByTestId('handwriting-options')).toBeTruthy();
  });

  it('closes the options on a press outside them or on Style again', () => {
    render(<HandwritingDock {...dockProps()} />);
    const style = screen.getByRole('button', { name: 'Style' });
    fireEvent.click(style);
    fireEvent.pointerDown(screen.getByRole('slider', { name: 'Pen Size' }));
    expect(screen.getByTestId('handwriting-options')).toBeTruthy();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByTestId('handwriting-options')).toBeNull();
    fireEvent.click(style);
    fireEvent.pointerDown(style);
    fireEvent.click(style);
    expect(screen.queryByTestId('handwriting-options')).toBeNull();
  });

  it('offers a custom ink color, applied once picked', () => {
    const props = dockProps();
    render(<HandwritingDock {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Style' }));
    const custom = screen.getByLabelText('Custom Color') as HTMLInputElement;
    expect(custom.type).toBe('color');
    fireEvent.change(custom, { target: { value: '#336699' } });
    expect(props.onSelectColor).toHaveBeenCalledWith('#336699');
  });

  it('marks an ink off the palette as the custom color', () => {
    render(<HandwritingDock {...dockProps()} penColor='#336699' />);
    fireEvent.click(screen.getByRole('button', { name: 'Style' }));
    const swatches = screen.getAllByRole('button', { name: INK_COLOR });
    expect(swatches.some((s) => s.getAttribute('aria-pressed') === 'true')).toBe(false);
    const custom = screen.getByLabelText('Custom Color') as HTMLInputElement;
    expect(custom.closest('[data-selected]')?.getAttribute('data-selected')).toBe('true');
  });

  it('previews the pen width and color beside the slider', () => {
    const { rerender } = render(<HandwritingDock {...dockProps()} penColor='#1f6feb' />);
    fireEvent.click(screen.getByRole('button', { name: 'Style' }));
    const preview = () => screen.getByTestId('pen-width-preview');
    const thin = parseFloat(preview().style.height);
    expect(preview().style.backgroundColor).toBeTruthy();
    rerender(<HandwritingDock {...dockProps()} penColor='#1f6feb' penWidth={0.016} />);
    expect(parseFloat(preview().style.height)).toBeGreaterThan(thin);
  });

  it('gives a finger a 32 px slider', () => {
    render(<HandwritingDock {...dockProps()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Style' }));
    expect(screen.getByRole('slider', { name: 'Pen Size' }).className).toContain(
      'pointer-coarse:[--range-thumb-size:2rem]',
    );
  });

  it('drops the paging buttons on a phone, where the page swipes', () => {
    render(<HandwritingDock {...dockProps()} textAvailable />);
    const paging = screen.getByTestId('dock-paging');
    expect(paging.className).toContain('max-[399px]:hidden');
    expect(paging.contains(screen.getByRole('button', { name: 'Previous Page' }))).toBe(true);
    expect(paging.contains(screen.getByRole('button', { name: 'Next Page' }))).toBe(true);
    expect(paging.contains(screen.getByRole('button', { name: 'Save' }))).toBe(false);
  });

  it('drops paging by the dock width, not the window, when the text tool is there', () => {
    h.flag = true;
    render(<HandwritingDock {...dockProps()} textAvailable />);
    const paging = screen.getByTestId('dock-paging');
    expect(paging.className).toContain('@max-[496px]:hidden');
    expect(paging.className).toContain('max-[399px]:hidden'); // upstream rule stays
    expect(paging.closest('.h-13')!.className).toContain('@container');
  });

  it('keeps upstream paging rules without the text tool', () => {
    h.flag = true;
    render(<HandwritingDock {...dockProps()} />);
    const paging = screen.getByTestId('dock-paging');
    expect(paging.className).not.toContain('@max-[496px]:hidden');
    expect(paging.closest('.h-13')!.className).not.toContain('@container');
  });

  it('keeps upstream paging rules with the flag off', () => {
    render(<HandwritingDock {...dockProps()} textAvailable />);
    const paging = screen.getByTestId('dock-paging');
    expect(paging.className).not.toContain('@max-[496px]:hidden');
    expect(paging.closest('.h-13')!.className).not.toContain('@container');
  });

  it('keeps Undo and Redo out of the scrolling tools, always on screen', () => {
    render(<HandwritingDock {...dockProps()} textAvailable />);
    const tools = screen.getByRole('button', { name: 'Pen' }).parentElement!;
    expect(tools.contains(screen.getByRole('button', { name: 'Undo' }))).toBe(false);
    expect(tools.contains(screen.getByRole('button', { name: 'Redo' }))).toBe(false);
    expect(tools.contains(screen.getByRole('button', { name: 'Eraser' }))).toBe(true);
    const history = screen.getByTestId('dock-history');
    expect(history.parentElement!.className).toContain('shrink-0');
  });

  it('fades the end of the tool row while tools are scrolled out of sight', () => {
    render(<HandwritingDock {...dockProps()} textAvailable />);
    const tools = screen.getByRole('button', { name: 'Pen' }).parentElement!;
    expect(screen.queryByTestId('dock-fade-after')).toBeNull();
    Object.defineProperty(tools, 'scrollWidth', { configurable: true, value: 312 });
    Object.defineProperty(tools, 'clientWidth', { configurable: true, value: 176 });
    fireEvent.scroll(tools);
    expect(screen.getByTestId('dock-fade-after')).toBeTruthy();
    expect(screen.queryByTestId('dock-fade-before')).toBeNull();
    Object.defineProperty(tools, 'scrollLeft', { configurable: true, value: 136 });
    fireEvent.scroll(tools);
    expect(screen.getByTestId('dock-fade-before')).toBeTruthy();
    expect(screen.queryByTestId('dock-fade-after')).toBeNull();
  });
});
