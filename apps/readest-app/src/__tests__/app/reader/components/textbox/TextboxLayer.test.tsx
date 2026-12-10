// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import TextboxLayer from '@/app/reader/components/textbox/TextboxLayer';
import { createTextboxNote } from '@/services/textbox/notes';

vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));

const frame = { index: 2, rect: { left: 100, top: 50, width: 600, height: 800 } };

const box = (id: string, page = 2, text = '頁面上的字') =>
  createTextboxNote({
    id,
    page,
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
  active: false,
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
  ...overrides,
});

const layer = () => screen.getByTestId('textbox-layer');
const boxEl = (id: string) => screen.getByTestId(`textbox-${id}`);

afterEach(cleanup);

describe('TextboxLayer', () => {
  it('places each box on its page from the page frame', () => {
    render(<TextboxLayer {...props({ origin: { left: 20, top: 10 } })} />);
    const el = boxEl('a');
    expect(el.textContent).toContain('頁面上的字');
    expect(el.style.left).toBe(`${100 + 0.25 * 600 - 20}px`);
    expect(el.style.top).toBe(`${50 + 0.5 * 800 - 10}px`);
    expect(el.style.width).toBe(`${0.3 * 600}px`);
    expect(el.style.fontSize).toBe(`${0.02 * 600}px`);
    expect(el.style.color).toBe('#1f6feb');
  });

  it('shows only the boxes of pages on screen', () => {
    render(<TextboxLayer {...props({ boxes: [box('a'), box('b', 7)] })} />);
    expect(screen.queryByTestId('textbox-a')).toBeTruthy();
    expect(screen.queryByTestId('textbox-b')).toBeNull();
  });

  it('lets every tap through to the page while the text tool is off', () => {
    render(<TextboxLayer {...props()} />);
    expect(layer().style.pointerEvents).toBe('none');
    expect(boxEl('a').style.pointerEvents).toBe('none');
    fireEvent.click(layer(), { clientX: 400, clientY: 450 });
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('adds a box where an empty spot of the page is tapped', () => {
    const p = props({ active: true });
    render(<TextboxLayer {...p} />);
    expect(layer().style.pointerEvents).toBe('auto');
    fireEvent.pointerDown(layer(), { clientX: 400, clientY: 450 });
    fireEvent.click(layer(), { clientX: 400, clientY: 450 });
    expect(p.onCreate).toHaveBeenCalledWith(2, 0.5, 0.5);
  });

  it('adds nothing off the page', () => {
    const p = props({ active: true });
    render(<TextboxLayer {...p} />);
    fireEvent.pointerDown(layer(), { clientX: 900, clientY: 450 });
    fireEvent.click(layer(), { clientX: 900, clientY: 450 });
    expect(p.onCreate).not.toHaveBeenCalled();
  });

  it('only ends the edit when tapping elsewhere during one', () => {
    const p = props({ active: true, selectedId: 'a' });
    render(<TextboxLayer {...p} />);
    fireEvent.pointerDown(layer(), { clientX: 400, clientY: 300 });
    fireEvent.click(layer(), { clientX: 400, clientY: 300 });
    expect(p.onCreate).not.toHaveBeenCalled();
    expect(p.onDeselect).toHaveBeenCalled();
  });

  it('adds a box on the first tap when the selected box is on a page no longer on screen', () => {
    // Selected on page 7, then the page was turned: nothing on screen is
    // selected, so the tap must not be spent deselecting it.
    const p = props({ active: true, boxes: [box('a'), box('b', 7)], selectedId: 'b' });
    render(<TextboxLayer {...p} />);
    fireEvent.pointerDown(layer(), { clientX: 400, clientY: 450 });
    fireEvent.click(layer(), { clientX: 400, clientY: 450 });
    expect(p.onCreate).toHaveBeenCalledWith(2, 0.5, 0.5);
  });

  it('passes the mouse wheel on to the page while the text tool is on', () => {
    // The layer covers the page, so without this a scrolled or zoomed PDF
    // can't be scrolled with the wheel while placing text.
    const onScroll = vi.fn();
    render(<TextboxLayer {...props({ active: true, onScroll })} />);
    fireEvent.wheel(layer(), { deltaX: 5, deltaY: 120 });
    expect(onScroll).toHaveBeenCalledWith(5, 120);
    fireEvent.wheel(layer(), { deltaY: 3, deltaMode: 1 });
    expect(onScroll).toHaveBeenLastCalledWith(0, 48);
    onScroll.mockClear();
    // A ctrl+wheel is a zoom gesture, not a scroll. (happy-dom's WheelEvent
    // drops ctrlKey, so the modifier rides on a MouseEvent of the same type.)
    fireEvent(layer(), new MouseEvent('wheel', { bubbles: true, ctrlKey: true }));
    expect(onScroll).not.toHaveBeenCalled();
  });

  it('edits the box in a focused text field and saves on blur or Escape', () => {
    const p = props({ active: true, editingId: 'a', selectedId: 'a', editText: '頁面上的字' });
    render(<TextboxLayer {...p} />);
    const field = screen.getByRole('textbox') as HTMLTextAreaElement;
    expect(document.activeElement).toBe(field);
    expect(field.value).toBe('頁面上的字');
    fireEvent.change(field, { target: { value: '改過的字' } });
    expect(p.onEditTextChange).toHaveBeenCalledWith('改過的字');
    fireEvent.blur(field);
    expect(p.onCommit).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(p.onCommit).toHaveBeenCalledTimes(2);
  });

  it('keeps editing when the focus moves into the floating style panel', () => {
    const p = props({ selectable: true, editingId: 'a', selectedId: 'a', editText: 'x' });
    render(<TextboxLayer {...p} />);
    const panel = document.createElement('div');
    panel.setAttribute('data-textbox-panel', '');
    const select = document.createElement('select');
    panel.appendChild(select);
    document.body.appendChild(panel);
    try {
      fireEvent.blur(screen.getByRole('textbox'), { relatedTarget: select });
      expect(p.onCommit).not.toHaveBeenCalled();
      fireEvent.blur(screen.getByRole('textbox'), { relatedTarget: document.body });
      expect(p.onCommit).toHaveBeenCalledTimes(1);
    } finally {
      panel.remove();
    }
  });

  it('drops the selection with the edit on Escape, so the next Escape closes the tool', () => {
    const p = props({ active: true, editingId: 'a', selectedId: 'a', editText: 'x' });
    render(<TextboxLayer {...p} />);
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
    expect(p.onCommit).toHaveBeenCalledTimes(1);
    expect(p.onDeselect).toHaveBeenCalledTimes(1);
  });

  it('keeps the box selected when the edit ends with Ctrl+Enter', () => {
    const p = props({ active: true, editingId: 'a', selectedId: 'a', editText: 'x' });
    render(<TextboxLayer {...p} />);
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', ctrlKey: true });
    expect(p.onCommit).toHaveBeenCalledTimes(1);
    expect(p.onDeselect).not.toHaveBeenCalled();
  });

  it('keeps keys typed into a box away from the reader shortcuts', () => {
    const onKey = vi.fn();
    window.addEventListener('keydown', onKey);
    render(<TextboxLayer {...props({ active: true, editingId: 'a', editText: 'x' })} />);
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'ArrowRight' });
    window.removeEventListener('keydown', onKey);
    expect(onKey).not.toHaveBeenCalled();
  });

  it('opens a box for editing when tapped, and deletes it from its button', () => {
    const p = props({ active: true });
    const { rerender } = render(<TextboxLayer {...p} />);
    // Only the selected or edited box offers a delete button (U09), not every box.
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    fireEvent.pointerDown(boxEl('a'), { clientX: 260, clientY: 460 });
    fireEvent.pointerUp(window, { clientX: 260, clientY: 460 });
    expect(p.onEdit).toHaveBeenCalledWith('a');
    expect(p.onCreate).not.toHaveBeenCalled();
    rerender(<TextboxLayer {...p} selectedId='a' />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(p.onDelete).toHaveBeenCalledWith('a');
  });

  it('moves a dragged box to where it is dropped, in page coordinates', () => {
    const p = props({ active: true });
    render(<TextboxLayer {...p} />);
    fireEvent.pointerDown(boxEl('a'), { clientX: 260, clientY: 460 });
    fireEvent.pointerMove(window, { clientX: 320, clientY: 540 });
    fireEvent.pointerUp(window, { clientX: 320, clientY: 540 });
    expect(p.onEdit).not.toHaveBeenCalled();
    const [id, x, y] = vi.mocked(p.onMove).mock.calls[0]!;
    expect(id).toBe('a');
    expect(x).toBeCloseTo(0.25 + 60 / 600);
    expect(y).toBeCloseTo(0.5 + 80 / 800);
  });
});

describe('TextboxLayer backing (box.bg)', () => {
  const withBg = (id: string) => ({ ...box(id), box: { ...box(id).box, bg: true as const } });

  it('draws a box without bg on a transparent ground, as before', () => {
    render(<TextboxLayer {...props()} />);
    expect(boxEl('a').style.backgroundColor).toBe('');
    expect(boxEl('a').style.boxShadow).toBe('');
  });

  it('draws a box with bg on the page color, a little see-through, padded by a shadow', () => {
    render(<TextboxLayer {...props({ boxes: [withBg('a')] })} />);
    const el = boxEl('a');
    expect(el.style.backgroundColor.replace(/\s/g, '')).toBe('rgba(255,255,255,0.9)');
    // The pad is a spread shadow, so the text keeps its place.
    expect(el.style.boxShadow).toMatch(/0(px)? 0(px)? 0(px)? [\d.]+px/);
    expect(el.style.padding).toBe('');
  });

  it('uses the paper it is given (a themed dark page)', () => {
    render(
      <TextboxLayer
        {...props({ boxes: [withBg('a')], paper: { color: '#1e1e1e', opacity: 0.9 } })}
      />,
    );
    expect(boxEl('a').style.backgroundColor.replace(/\s/g, '')).toBe('rgba(30,30,30,0.9)');
  });

  it('keeps the backing while the box is edited, and grips over it', () => {
    render(
      <TextboxLayer
        {...props({
          boxes: [withBg('a')],
          active: true,
          editingId: 'a',
          selectedId: 'a',
          editText: 'x',
          onResize: vi.fn(),
        })}
      />,
    );
    expect(boxEl('a').style.backgroundColor).not.toBe('');
    expect(screen.getByRole('textbox').className).toContain('bg-transparent');
  });

  const tinted = (id: string, extra: Record<string, unknown>) => ({
    ...box(id),
    box: { ...box(id).box, bg: true as const, ...extra },
  });
  const fill = (id: string) => boxEl(id).style.backgroundColor.replace(/\s/g, '');

  it('draws a box in its own backing color and opacity', () => {
    render(
      <TextboxLayer
        {...props({
          boxes: [
            tinted('a', { bgColor: '#fef9c3', bgOpacity: 0.5 }),
            { ...tinted('b', { bgOpacity: 0.3 }), id: 'b' },
          ],
          paper: { color: '#1e1e1e', opacity: 0.9 },
        })}
      />,
    );
    expect(fill('a')).toBe('rgba(254,249,195,0.5)');
    // No color of its own: the page's, at the box's opacity.
    expect(fill('b')).toBe('rgba(30,30,30,0.3)');
  });

  it('draws no backing for a box with a color but bg off', () => {
    const plain = { ...box('a'), box: { ...box('a').box, bgColor: '#fef9c3' } };
    render(<TextboxLayer {...props({ boxes: [plain] })} />);
    expect(boxEl('a').style.backgroundColor).toBe('');
  });

  it('keeps opaque white on black-and-white e-ink, whatever the box asks for', () => {
    render(
      <TextboxLayer
        {...props({
          boxes: [tinted('a', { bgColor: '#fef9c3', bgOpacity: 0.2 })],
          paper: { color: '#ffffff', opacity: 1, mono: true },
        })}
      />,
    );
    expect(fill('a')).toBe('rgba(255,255,255,1)');
  });
});
