// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { HandwritingDock } from '@/app/reader/components/handwriting/HandwritingBars';
import { HANDWRITING_COLORS } from '@/services/handwriting/model';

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
  textColor: '#1a1a1a',
  textSize: 'medium' as const,
  onSelectTextColor: vi.fn(),
  onSelectTextSize: vi.fn(),
});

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

  it('opens the text colors and three sizes from the active Text tool', () => {
    const text = textProps();
    render(<HandwritingDock {...dockProps()} {...text} textActive />);
    fireEvent.click(screen.getByRole('button', { name: 'Text' }));
    const swatches = screen.getAllByRole('button', { name: 'Text Color' });
    expect(swatches).toHaveLength(HANDWRITING_COLORS.length);
    expect(screen.queryByRole('slider', { name: 'Pen Size' })).toBeNull();
    fireEvent.click(swatches[1]!);
    expect(text.onSelectTextColor).toHaveBeenCalledWith(HANDWRITING_COLORS[1]);
    cleanup();

    render(<HandwritingDock {...dockProps()} {...text} textActive />);
    fireEvent.click(screen.getByRole('button', { name: 'Text' }));
    expect(screen.getByRole('button', { name: 'Medium' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(screen.getByRole('button', { name: 'Small' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Large' }));
    expect(text.onSelectTextSize).toHaveBeenCalledWith('large');
  });
});
