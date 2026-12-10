// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { HandwritingDock } from '@/app/reader/components/handwriting/HandwritingBars';
import { TEXTBOX_COLORS, TEXTBOX_FONT_PTS } from '@/services/textbox/style';

vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));
vi.mock('@/hooks/useResponsiveSize', () => ({ useResponsiveSize: (n: number) => n }));
vi.mock('@/store/settingsStore', () => ({
  useSettingsStore: () => ({ settings: { globalViewSettings: { isEink: false } } }),
}));

afterEach(cleanup);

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

const textProps = () => ({
  textAvailable: true,
  textActive: false,
  onSelectText: vi.fn(),
  textColor: '#e11d48',
  textPt: 10,
  onSelectTextColor: vi.fn(),
  onSelectTextPt: vi.fn(),
});

const openTextOptions = (text = textProps()) => {
  render(<HandwritingDock {...dockProps()} {...text} textActive />);
  fireEvent.click(screen.getByRole('button', { name: 'Style' }));
  return text;
};

describe('text tool in the drawing dock', () => {
  it('offers a Text tool next to the pens', () => {
    const text = textProps();
    render(<HandwritingDock {...dockProps()} {...text} />);
    const labels = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(labels.indexOf('Text')).toBe(labels.indexOf('Line') + 1);
    fireEvent.click(screen.getByRole('button', { name: 'Text' }));
    expect(text.onSelectText).toHaveBeenCalled();
  });

  it('is absent where text boxes are not offered (reflowable books, BOOX)', () => {
    render(<HandwritingDock {...dockProps()} />);
    expect(screen.queryByRole('button', { name: 'Text' })).toBeNull();
    cleanup();
    render(<HandwritingDock {...dockProps()} {...textProps()} textAvailable={false} />);
    expect(screen.queryByRole('button', { name: 'Text' })).toBeNull();
  });

  it('shows Text as the active tool instead of the pen', () => {
    render(<HandwritingDock {...dockProps()} {...textProps()} textActive />);
    expect(screen.getByRole('button', { name: 'Text' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Pen' }).getAttribute('aria-pressed')).toBe('false');
  });

  it('switches back to the pen from the text tool', () => {
    const props = dockProps();
    render(<HandwritingDock {...props} {...textProps()} textActive />);
    fireEvent.click(screen.getByRole('button', { name: 'Pen' }));
    expect(props.onSelectTool).toHaveBeenCalledWith('pen');
  });

  it('opens twelve text colors and a custom color from the active Text tool', () => {
    const text = openTextOptions();
    const swatches = screen.getAllByRole('button', { name: 'Text Color' });
    expect(swatches.length).toBeGreaterThanOrEqual(12);
    expect(swatches).toHaveLength(TEXTBOX_COLORS.length);
    expect(screen.queryByRole('slider', { name: 'Pen Size' })).toBeNull();
    // The current color is marked.
    const red = swatches[TEXTBOX_COLORS.indexOf('#e11d48')]!;
    expect(red.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(swatches[8]!);
    expect(text.onSelectTextColor).toHaveBeenCalledWith(TEXTBOX_COLORS[8]);
  });

  it('applies a custom color once it is picked', () => {
    const text = openTextOptions();
    const custom = screen.getByLabelText('Custom Color') as HTMLInputElement;
    expect(custom.type).toBe('color');
    fireEvent.change(custom, { target: { value: '#336699' } });
    expect(text.onSelectTextColor).toHaveBeenCalledWith('#336699');
  });

  it('marks a color off the palette as the custom color', () => {
    openTextOptions({ ...textProps(), textColor: '#336699' });
    const swatches = screen.getAllByRole('button', { name: 'Text Color' });
    expect(swatches.some((s) => s.getAttribute('aria-pressed') === 'true')).toBe(false);
    const custom = screen.getByLabelText('Custom Color') as HTMLInputElement;
    expect(custom.value).toBe('#336699');
    expect(custom.closest('[data-selected]')?.getAttribute('data-selected')).toBe('true');
  });

  it('offers every font size in points, showing the current one', () => {
    const text = openTextOptions();
    const select = screen.getByRole('combobox', { name: 'Font Size' }) as HTMLSelectElement;
    const options = Array.from(select.options).map((o) => o.textContent);
    expect(options.length).toBeGreaterThanOrEqual(8);
    expect(options).toEqual(TEXTBOX_FONT_PTS.map((pt) => `${pt} pt`));
    expect(select.value).toBe('10');
    fireEvent.change(select, { target: { value: '8' } });
    expect(text.onSelectTextPt).toHaveBeenCalledWith(8);
    // Picking a size leaves the panel open, to step on from there.
    expect(screen.getByRole('combobox', { name: 'Font Size' })).toBeTruthy();
  });

  it('steps the font size one offered size at a time', () => {
    const text = openTextOptions({ ...textProps(), textPt: 12 });
    fireEvent.click(screen.getByRole('button', { name: 'Increase Font Size' }));
    expect(text.onSelectTextPt).toHaveBeenLastCalledWith(14);
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Font Size' }));
    expect(text.onSelectTextPt).toHaveBeenLastCalledWith(11);
  });

  it('disables stepping past the smallest and largest sizes', () => {
    openTextOptions({ ...textProps(), textPt: TEXTBOX_FONT_PTS[0] });
    const down = screen.getByRole('button', { name: 'Decrease Font Size' }) as HTMLButtonElement;
    expect(down.disabled).toBe(true);
    cleanup();
    openTextOptions({ ...textProps(), textPt: TEXTBOX_FONT_PTS[TEXTBOX_FONT_PTS.length - 1]! });
    const up = screen.getByRole('button', { name: 'Increase Font Size' }) as HTMLButtonElement;
    expect(up.disabled).toBe(true);
  });

  it('keeps the options panel within a phone-wide screen', () => {
    openTextOptions();
    const panel = screen.getByTestId('handwriting-options');
    // Bounded by the viewport, so 360 px wide screens don't clip it.
    expect(panel.className).toMatch(/max-w-\[calc\(100vw-1\.5rem\)\]/);
    const grid = screen.getAllByRole('button', { name: 'Text Color' })[0]!.parentElement!;
    expect(grid.className).toMatch(/grid-cols-7/);
  });
});
