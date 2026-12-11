// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import TextboxLayer from '@/app/reader/components/textbox/TextboxLayer';
import { createTextboxNote } from '@/services/textbox/notes';

vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));

const frame = { index: 2, rect: { left: 100, top: 50, width: 600, height: 800 } };

const box = (id: string, text = '頁面上的字') =>
  createTextboxNote({
    id,
    page: 2,
    x: 0.25,
    y: 0.5,
    w: 0.3,
    fontSize: 0.02,
    color: '#1f6feb',
    text,
    cfi: 'epubcfi(/6/6!)',
    now: 1,
  });

const props = (overrides: Partial<React.ComponentProps<typeof TextboxLayer>> = {}) => ({
  layerRef: vi.fn(),
  origin: { left: 0, top: 0 },
  frames: [frame],
  boxes: [box('a')],
  active: true,
  editingId: null,
  selectedId: null,
  editText: '',
  onEditTextChange: vi.fn(),
  onCreate: vi.fn(),
  onEdit: vi.fn(),
  onCommit: vi.fn(),
  onMove: vi.fn(),
  onDelete: vi.fn(),
  onDeselect: vi.fn(),
  onResize: vi.fn(),
  ...overrides,
});

const editing = (overrides: Partial<React.ComponentProps<typeof TextboxLayer>> = {}) =>
  props({ editingId: 'a', selectedId: 'a', editText: '觸控測試', ...overrides });

const boxEl = (id: string) => screen.getByTestId(`textbox-${id}`);
const bar = () => screen.queryByTestId('textbox-input-bar');

const pointer = (coarse: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: coarse && query === '(pointer: coarse)',
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));

beforeEach(() => pointer(true));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('TextboxLayer on a touch screen', () => {
  it('hides the grips while typing, so they do not cover the text', () => {
    render(<TextboxLayer {...editing()} />);
    expect(screen.queryAllByTestId(/^textbox-handle-/)).toHaveLength(0);
  });

  it('still offers the corner grips on a selected box that is not being typed in', () => {
    render(<TextboxLayer {...props({ selectedId: 'a' })} />);
    const grips = screen.getAllByTestId(/^textbox-handle-/).map((el) => el.dataset['testid']);
    expect(grips).toEqual([
      'textbox-handle-nw-a',
      'textbox-handle-ne-a',
      'textbox-handle-sw-a',
      'textbox-handle-se-a',
    ]);
  });

  it('types in a floating bar at a readable size instead of on the page', () => {
    const p = editing();
    render(<TextboxLayer {...p} />);
    // No field in the box itself: the page shows the text as it will look.
    expect(within(boxEl('a')).queryByRole('textbox')).toBeNull();
    expect(boxEl('a').textContent).toContain('觸控測試');
    const inputBar = bar()!;
    expect(inputBar).toBeTruthy();
    // Outside the layer, which clips to the page.
    expect(screen.getByTestId('textbox-layer').contains(inputBar)).toBe(false);
    const field = within(inputBar).getByRole('textbox') as HTMLTextAreaElement;
    expect(document.activeElement).toBe(field);
    expect(field.value).toBe('觸控測試');
    // 16 px or more, so Android does not zoom the page into the field.
    expect(parseFloat(field.style.fontSize)).toBeGreaterThanOrEqual(16);
    fireEvent.change(field, { target: { value: '觸控測試 touch' } });
    expect(p.onEditTextChange).toHaveBeenCalledWith('觸控測試 touch');
  });

  it('shows the text typed in the bar in the box as it changes', () => {
    const { rerender } = render(<TextboxLayer {...editing()} />);
    rerender(<TextboxLayer {...editing({ editText: '第二行\n再一行' })} />);
    expect(boxEl('a').textContent).toContain('第二行\n再一行');
  });

  it('marks an empty new box with the placeholder on the page', () => {
    render(<TextboxLayer {...editing({ editText: '' })} />);
    expect(boxEl('a').textContent).toContain('Type here');
  });

  it('ends the edit from its Done button without dropping the selection', () => {
    const p = editing();
    render(<TextboxLayer {...p} />);
    const done = within(bar()!).getByRole('button', { name: 'Done' });
    fireEvent.click(done);
    expect(p.onCommit).toHaveBeenCalledTimes(1);
    expect(p.onDeselect).not.toHaveBeenCalled();
  });

  it('ends the edit on blur and on Escape, like the field on the page', () => {
    const p = editing();
    render(<TextboxLayer {...p} />);
    const field = within(bar()!).getByRole('textbox');
    fireEvent.blur(field);
    expect(p.onCommit).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(p.onCommit).toHaveBeenCalledTimes(2);
    expect(p.onDeselect).toHaveBeenCalledTimes(1);
  });

  it('keeps keys typed into the bar away from the reader shortcuts', () => {
    const onKey = vi.fn();
    window.addEventListener('keydown', onKey);
    render(<TextboxLayer {...editing()} />);
    fireEvent.keyDown(within(bar()!).getByRole('textbox'), { key: 'ArrowRight' });
    window.removeEventListener('keydown', onKey);
    expect(onKey).not.toHaveBeenCalled();
  });

  it('sits above the on-screen keyboard when the viewport reports one', () => {
    vi.stubGlobal('visualViewport', {
      height: 500,
      offsetTop: 0,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    vi.stubGlobal('innerHeight', 800);
    render(<TextboxLayer {...editing()} />);
    expect(bar()!.style.bottom).toContain('300px');
  });

  it('shows no bar on a box that is only selected', () => {
    render(<TextboxLayer {...props({ selectedId: 'a' })} />);
    expect(bar()).toBeNull();
  });

  it('keeps the bar focused through the mouse events a tap sends after it', () => {
    // A tap on a box opens it at pointerup; the browser's compatibility
    // mousedown that follows would move focus off the bar's new field and
    // end the edit at once.
    render(<TextboxLayer {...props({ selectedId: 'a' })} />);
    const mousedown = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    boxEl('a').dispatchEvent(mousedown);
    expect(mousedown.defaultPrevented).toBe(true);
  });

  it('saves the box being typed in before a tap opens another one', () => {
    const p = editing({ boxes: [box('a'), box('b', '另一個框')] });
    render(<TextboxLayer {...p} />);
    fireEvent.pointerDown(boxEl('b'), { clientX: 260, clientY: 460 });
    fireEvent.pointerUp(window, { clientX: 260, clientY: 460 });
    expect(p.onCommit).toHaveBeenCalledTimes(1);
    expect(p.onEdit).toHaveBeenCalledWith('b');
    expect(vi.mocked(p.onCommit).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(p.onEdit).mock.invocationCallOrder[0]!,
    );
  });

  it('gives the delete button a 40 px touch target', () => {
    render(<TextboxLayer {...props({ selectedId: 'a' })} />);
    const del = screen.getByRole('button', { name: 'Delete' });
    expect(del.className).toContain('pointer-coarse:h-10');
    expect(del.className).toContain('pointer-coarse:w-10');
  });
});

describe('TextboxLayer with a mouse', () => {
  beforeEach(() => pointer(false));

  it('types on the page as before, with no floating bar and the grips kept', () => {
    render(<TextboxLayer {...editing()} />);
    expect(bar()).toBeNull();
    expect(within(boxEl('a')).getByRole('textbox')).toBeTruthy();
    expect(screen.getByTestId('textbox-handle-e-a')).toBeTruthy();
  });

  it('shows the delete button only on the selected or edited box', () => {
    render(<TextboxLayer {...props({ boxes: [box('a'), box('b')], selectedId: 'a' })} />);
    const buttons = screen.getAllByRole('button', { name: 'Delete' });
    expect(buttons).toHaveLength(1);
    expect(boxEl('a').contains(buttons[0]!)).toBe(true);
  });

  it('draws the delete button small, in a 24 px target, with a visible border', () => {
    render(<TextboxLayer {...props({ selectedId: 'a' })} />);
    const del = screen.getByRole('button', { name: 'Delete' });
    expect(del.className).toMatch(/\bh-6 w-6\b/);
    const badge = del.firstElementChild as HTMLElement;
    expect(badge.className).toMatch(/\bh-5 w-5\b/);
    expect(badge.className).toContain('border-base-content/40');
  });

  it('leaves a mouse press on a box its default, so it ends an edit elsewhere', () => {
    render(<TextboxLayer {...props({ selectedId: 'a' })} />);
    const mousedown = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    boxEl('a').dispatchEvent(mousedown);
    expect(mousedown.defaultPrevented).toBe(false);
  });

  it('dims the placeholder in the box color instead of a fixed gray', () => {
    render(<TextboxLayer {...editing({ editText: '' })} />);
    const field = within(boxEl('a')).getByRole('textbox');
    expect(field.className).toContain('placeholder:text-current');
    expect(field.className).toContain('placeholder:opacity-50');
  });
});
