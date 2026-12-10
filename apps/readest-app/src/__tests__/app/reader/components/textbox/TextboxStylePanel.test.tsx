// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import TextboxStylePanel from '@/app/reader/components/textbox/TextboxStylePanel';

vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (key: string, params?: Record<string, string>) =>
    key.replace(/\{\{(\w+)\}\}/g, (_m, name: string) => params?.[name] ?? ''),
}));
vi.mock('@/hooks/useResponsiveSize', () => ({ useResponsiveSize: (n: number) => n }));
vi.mock('@/store/settingsStore', () => ({
  useSettingsStore: () => ({ settings: { globalViewSettings: { isEink: false } } }),
}));

let boxEl: HTMLDivElement;
let field: HTMLTextAreaElement;

beforeEach(() => {
  // The box the panel belongs to, as TextboxLayer draws it.
  boxEl = document.createElement('div');
  boxEl.setAttribute('data-textbox-id', 'a');
  boxEl.getBoundingClientRect = () =>
    ({ left: 300, top: 400, width: 200, height: 40, right: 500, bottom: 440 }) as DOMRect;
  field = document.createElement('textarea');
  boxEl.appendChild(field);
  document.body.appendChild(boxEl);
});
afterEach(() => {
  cleanup();
  boxEl.remove();
});

const setup = (props: Partial<React.ComponentProps<typeof TextboxStylePanel>> = {}) => {
  const handlers = { onRestyle: vi.fn(), onEndEdit: vi.fn(), onDeselect: vi.fn() };
  render(
    <TextboxStylePanel
      boxId='a'
      style={{ color: '#e11d48', pt: 10 }}
      editing={false}
      layoutKey={0}
      {...handlers}
      {...props}
    />,
  );
  return handlers;
};

const panel = () => document.querySelector('[data-textbox-panel]') as HTMLElement;

describe('TextboxStylePanel', () => {
  it('shows the text options for the box as a labeled group, not a dialog', () => {
    setup();
    expect(panel().getAttribute('role')).toBe('group');
    expect(panel().getAttribute('aria-label')).toBe('Text Style');
    expect(screen.getByRole('button', { name: 'Text Color: Red' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Text Background' })).toBeTruthy();
  });

  it('restyles the box with what is picked', () => {
    const h = setup({ style: { color: '#e11d48', pt: 10, bg: true } });
    fireEvent.click(screen.getByRole('button', { name: 'Text Color: Blue' }));
    expect(h.onRestyle).toHaveBeenLastCalledWith({ color: '#2563eb' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Font Size' }), {
      target: { value: '14' },
    });
    expect(h.onRestyle).toHaveBeenLastCalledWith({ pt: 14 });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Text Background' }));
    expect(h.onRestyle).toHaveBeenLastCalledWith({ bg: false });
    fireEvent.click(screen.getByRole('button', { name: 'Background Color: Light Pink' }));
    expect(h.onRestyle).toHaveBeenLastCalledWith({ bgColor: '#fce7f3' });
    fireEvent.change(screen.getByRole('slider', { name: 'Opacity' }), { target: { value: '60' } });
    expect(h.onRestyle).toHaveBeenLastCalledWith({ bgOpacity: 0.6 });
  });

  it('sits above the box, clear of its delete button', () => {
    setup();
    const style = panel().style;
    expect(style.position).toBe('fixed');
    expect(parseFloat(style.left)).toBe(300);
    // happy-dom lays nothing out: the panel measures 0 tall.
    expect(parseFloat(style.top)).toBeLessThanOrEqual(400 - 50);
  });

  it('goes below a box at the top of the window', () => {
    boxEl.getBoundingClientRect = () =>
      ({ left: 300, top: 20, width: 200, height: 40, right: 500, bottom: 60 }) as DOMRect;
    setup();
    expect(parseFloat(panel().style.top)).toBeGreaterThanOrEqual(60);
  });

  it('keeps the field focused when a swatch or button is pressed', () => {
    setup({ editing: true });
    const swatch = screen.getByRole('button', { name: 'Text Color: Blue' });
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    swatch.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    // A menu or slider needs its press.
    const select = screen.getByRole('combobox', { name: 'Font Size' });
    const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    select.dispatchEvent(press);
    expect(press.defaultPrevented).toBe(false);
  });

  it('gives the focus back to the field after a pick made while editing', () => {
    setup({ editing: true });
    const select = screen.getByRole('combobox', { name: 'Font Size' }) as HTMLSelectElement;
    select.focus();
    fireEvent.change(select, { target: { value: '14' } });
    expect(document.activeElement).toBe(field);
  });

  it('does not take the focus when not editing', () => {
    setup();
    const select = screen.getByRole('combobox', { name: 'Font Size' }) as HTMLSelectElement;
    select.focus();
    fireEvent.change(select, { target: { value: '14' } });
    expect(document.activeElement).toBe(select);
  });

  it('ends the edit when the focus leaves for somewhere other than the box', () => {
    const h = setup({ editing: true });
    const select = screen.getByRole('combobox', { name: 'Font Size' });
    fireEvent.blur(select, { relatedTarget: field });
    expect(h.onEndEdit).not.toHaveBeenCalled();
    fireEvent.blur(select, {
      relatedTarget: screen.getByRole('button', { name: 'Text Color: Blue' }),
    });
    expect(h.onEndEdit).not.toHaveBeenCalled();
    fireEvent.blur(select, { relatedTarget: null });
    expect(h.onEndEdit).toHaveBeenCalledTimes(1);
  });

  it('ends the edit and the selection on Escape, as the field does', () => {
    const h = setup({ editing: true });
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Font Size' }), { key: 'Escape' });
    expect(h.onEndEdit).toHaveBeenCalledTimes(1);
    expect(h.onDeselect).toHaveBeenCalledTimes(1);
  });

  it('drops the selection on Escape when not editing', () => {
    const h = setup();
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Font Size' }), { key: 'Escape' });
    expect(h.onEndEdit).not.toHaveBeenCalled();
    expect(h.onDeselect).toHaveBeenCalledTimes(1);
  });
});
