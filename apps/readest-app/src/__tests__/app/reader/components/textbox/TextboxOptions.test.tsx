// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import TextboxOptions from '@/app/reader/components/textbox/TextboxOptions';
import { TEXTBOX_BG_COLORS } from '@/services/textbox/background';

const m = vi.hoisted(() => ({ view: { isEink: false, isColorEink: false } }));

vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (key: string, params?: Record<string, string>) =>
    key.replace(/\{\{(\w+)\}\}/g, (_m, name: string) => params?.[name] ?? ''),
}));
vi.mock('@/hooks/useResponsiveSize', () => ({ useResponsiveSize: (n: number) => n }));
vi.mock('@/store/settingsStore', () => ({
  useSettingsStore: () => ({ settings: { globalViewSettings: m.view } }),
}));

afterEach(() => {
  cleanup();
  m.view = { isEink: false, isColorEink: false };
});

const BG_COLOR = /^Background Color: /;

const setup = (props: Partial<React.ComponentProps<typeof TextboxOptions>> = {}) => {
  const handlers = {
    onSelectColor: vi.fn(),
    onPickCustomColor: vi.fn(),
    onSelectPt: vi.fn(),
    onSelectBg: vi.fn(),
    onSelectBgColor: vi.fn(),
    onSelectBgOpacity: vi.fn(),
  };
  render(<TextboxOptions color='#e11d48' pt={10} {...handlers} {...props} />);
  return handlers;
};

describe('backing color and opacity in the text options', () => {
  it('shows neither while the backing is off', () => {
    setup({ bg: false });
    expect(screen.queryAllByRole('button', { name: BG_COLOR })).toHaveLength(0);
    expect(screen.queryByRole('slider', { name: 'Opacity' })).toBeNull();
  });

  it('offers the page color first, then light colors and a custom one', () => {
    setup({ bg: true });
    const swatches = screen.getAllByRole('button', { name: BG_COLOR });
    expect(swatches[0]!.getAttribute('aria-label')).toBe('Background Color: Page Color');
    expect(swatches.slice(1).map((s) => s.getAttribute('aria-label'))).toEqual([
      'Background Color: White',
      'Background Color: Light Yellow',
      'Background Color: Light Green',
      'Background Color: Light Blue',
      'Background Color: Light Pink',
      'Background Color: Light Orange',
      'Background Color: Light Purple',
      'Background Color: Light Gray',
    ]);
    expect(swatches).toHaveLength(TEXTBOX_BG_COLORS.length + 1);
    for (const swatch of swatches) expect(swatch.className).toContain('ring-1');
    const custom = screen.getByLabelText('Custom Background Color') as HTMLInputElement;
    expect(custom.type).toBe('color');
  });

  it('marks the page color when the box has no color of its own', () => {
    setup({ bg: true });
    const page = screen.getByRole('button', { name: 'Background Color: Page Color' });
    expect(page.getAttribute('aria-pressed')).toBe('true');
  });

  it('marks the box color and picks another, or the page color', () => {
    const h = setup({ bg: true, bgColor: '#fef9c3' });
    expect(
      screen
        .getByRole('button', { name: 'Background Color: Light Yellow' })
        .getAttribute('aria-pressed'),
    ).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Background Color: Light Blue' }));
    expect(h.onSelectBgColor).toHaveBeenLastCalledWith('#dbeafe');
    fireEvent.click(screen.getByRole('button', { name: 'Background Color: Page Color' }));
    expect(h.onSelectBgColor).toHaveBeenLastCalledWith('');
  });

  it('applies a custom backing color once it is picked', () => {
    const h = setup({ bg: true });
    fireEvent.change(screen.getByLabelText('Custom Background Color'), {
      target: { value: '#336699' },
    });
    expect(h.onSelectBgColor).toHaveBeenCalledWith('#336699');
    expect(h.onPickCustomColor).not.toHaveBeenCalled();
  });

  it('shows the opacity from 10% to 100% in 5% steps, the default 90%', () => {
    setup({ bg: true });
    const slider = screen.getByRole('slider', { name: 'Opacity' }) as HTMLInputElement;
    expect(slider.min).toBe('10');
    expect(slider.max).toBe('100');
    expect(slider.step).toBe('5');
    expect(slider.value).toBe('90');
    expect(screen.getByText('90%')).toBeTruthy();
    // Tall enough for a finger.
    expect(slider.className).toContain('pointer-coarse:h-8');
  });

  it('shows the box opacity and applies a new one when it is let go', () => {
    const h = setup({ bg: true, bgOpacity: 0.5 });
    const slider = screen.getByRole('slider', { name: 'Opacity' }) as HTMLInputElement;
    expect(slider.value).toBe('50');
    fireEvent.change(slider, { target: { value: '35' } });
    expect(h.onSelectBgOpacity).toHaveBeenCalledWith(0.35);
    expect(screen.getByText('35%')).toBeTruthy();
  });

  it('hides the backing color and opacity on black-and-white e-ink', () => {
    m.view = { isEink: true, isColorEink: false };
    setup({ bg: true });
    expect(screen.queryAllByRole('button', { name: BG_COLOR })).toHaveLength(0);
    expect(screen.queryByRole('slider', { name: 'Opacity' })).toBeNull();
  });

  it('scrolls within a bounded height so a phone screen holds it', () => {
    setup({ bg: true });
    const root = screen.getByRole('slider', { name: 'Opacity' }).closest('[data-textbox-options]')!;
    expect(root.className).toMatch(/max-h-/);
    expect(root.className).toContain('overflow-y-auto');
  });
});
