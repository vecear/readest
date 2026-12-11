// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import TextboxLayer from '@/app/reader/components/textbox/TextboxLayer';
import { touchDeleteSpot, touchGripSpot } from '@/app/reader/components/textbox/touchControls';
import { createTextboxNote } from '@/services/textbox/notes';

vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));

const frame = { index: 2, rect: { left: 100, top: 50, width: 600, height: 800 } };

const box = (id: string, x = 0.25, y = 0.5) =>
  createTextboxNote({
    id,
    page: 2,
    x,
    y,
    w: 0.3,
    fontSize: 0.02,
    color: '#1f6feb',
    text: '頁面上的字',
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
  onSelect: vi.fn(),
  onResize: vi.fn(),
  ...overrides,
});

const boxEl = (id: string) => screen.getByTestId(`textbox-${id}`);
// The box sits at page point (0.25, 0.5): window (250, 450).
const AT = { clientX: 260, clientY: 460 };

/** A finger press on `el`, moved by (dx, dy) before it lifts. */
const fingerPress = (el: Element, dx = 0, dy = 0, start = AT) => {
  fireEvent.pointerDown(el, { ...start, pointerType: 'touch', pointerId: 1, button: 0 });
  const end = { clientX: start.clientX + dx, clientY: start.clientY + dy };
  if (dx || dy) fireEvent.pointerMove(window, { ...end, pointerType: 'touch', pointerId: 1 });
  fireEvent.pointerUp(window, { ...end, pointerType: 'touch', pointerId: 1 });
};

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
  vi.restoreAllMocks();
});

describe('TextboxLayer, text tool on, with a finger', () => {
  it('selects a box on a tap, so its grip and delete button show', () => {
    const p = props();
    render(<TextboxLayer {...p} />);
    fingerPress(boxEl('a'));
    expect(p.onSelect).toHaveBeenCalledWith('a');
    expect(p.onEdit).not.toHaveBeenCalled();
  });

  it('takes a tap that wobbles a few pixels as a tap, not a drag', () => {
    const p = props();
    render(<TextboxLayer {...p} />);
    fingerPress(boxEl('a'), 5, 4);
    expect(p.onMove).not.toHaveBeenCalled();
    expect(p.onSelect).toHaveBeenCalledWith('a');
  });

  it('leaves a box selected after dragging it', () => {
    const p = props();
    render(<TextboxLayer {...p} />);
    fingerPress(boxEl('a'), 40, 30);
    expect(p.onMove).toHaveBeenCalledTimes(1);
    expect(p.onSelect).toHaveBeenCalledWith('a');
  });

  it('opens a box that is already selected on the next tap', () => {
    const p = props({ selectedId: 'a' });
    render(<TextboxLayer {...p} />);
    fingerPress(boxEl('a'));
    expect(p.onEdit).toHaveBeenCalledWith('a');
  });

  it('saves the box being typed in before a tap selects another one', () => {
    const p = props({
      boxes: [box('a'), box('b', 0.25, 0.1)],
      editingId: 'a',
      selectedId: 'a',
      editText: '觸控',
    });
    render(<TextboxLayer {...p} />);
    fingerPress(boxEl('b'), 0, 0, { clientX: 260, clientY: 140 });
    expect(p.onCommit).toHaveBeenCalledTimes(1);
    expect(p.onSelect).toHaveBeenCalledWith('b');
  });

  it('gives a selected box a corner grip with a 40 px touch target that resizes it', () => {
    const p = props({ selectedId: 'a' });
    render(<TextboxLayer {...p} />);
    const grip = screen.getByTestId('textbox-handle-se-a');
    expect(grip.className).toMatch(/\bh-10\b/);
    expect(grip.className).toMatch(/\bw-10\b/);
    expect(grip.style.touchAction).toBe('none');
    fireEvent.pointerDown(grip, { clientX: 430, clientY: 480, pointerType: 'touch', pointerId: 2 });
    fireEvent.pointerMove(window, { clientX: 490, clientY: 520, pointerType: 'touch' });
    fireEvent.pointerUp(window, { clientX: 490, clientY: 520, pointerType: 'touch' });
    expect(p.onResize).toHaveBeenCalledTimes(1);
    const [id, geometry] = vi.mocked(p.onResize).mock.calls[0]!;
    expect(id).toBe('a');
    expect(geometry.w).toBeCloseTo(0.3 + 60 / 600);
    // Neither the press nor the drag reaches the box (a move) or the page.
    expect(p.onMove).not.toHaveBeenCalled();
    expect(p.onEdit).not.toHaveBeenCalled();
  });

  it('shows a delete button on a selected box that deletes it', () => {
    const p = props({ selectedId: 'a' });
    render(<TextboxLayer {...p} />);
    const del = screen.getByRole('button', { name: 'Delete' });
    fireEvent.pointerDown(del, { ...AT, pointerType: 'touch' });
    fireEvent.click(del);
    expect(p.onDelete).toHaveBeenCalledWith('a');
    expect(p.onSelect).not.toHaveBeenCalled();
  });

  it('keeps the grip and the delete button on screen for a box at the corner', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(700);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(850);
    // Right at the layer's right edge (100 + 0.7 * 600 + 0.3 * 600 = 700) and
    // at its top (50 + 0 * 800 = 50: no room above for the button).
    const p = props({ boxes: [box('a', 0.7, 0)], selectedId: 'a' });
    render(<TextboxLayer {...p} />);
    const el = boxEl('a');
    const left = parseFloat(el.style.left);
    const top = parseFloat(el.style.top);
    const width = parseFloat(el.style.width);
    // The grip's clamp is a CSS min(), which happy-dom does not parse; see
    // touchGripSpot's own tests below.
    // The delete button's center: within the layer on both axes.
    const del = screen.getByRole('button', { name: 'Delete' });
    const centerX = left + width - parseFloat(del.style.right);
    const centerY = top + parseFloat(del.style.top);
    expect(centerX).toBeGreaterThanOrEqual(20);
    expect(centerX).toBeLessThanOrEqual(700 - 20);
    expect(centerY).toBeGreaterThanOrEqual(20);
  });
});

describe('TextboxLayer, text tool on, with a mouse', () => {
  beforeEach(() => pointer(false));

  it('still opens a box on a click and keeps all eight small grips', () => {
    const p = props();
    const { rerender } = render(<TextboxLayer {...p} />);
    fireEvent.pointerDown(boxEl('a'), { ...AT, pointerType: 'mouse', button: 0 });
    fireEvent.pointerUp(window, { ...AT, pointerType: 'mouse' });
    expect(p.onEdit).toHaveBeenCalledWith('a');
    expect(p.onSelect).not.toHaveBeenCalled();
    rerender(<TextboxLayer {...p} selectedId='a' />);
    expect(screen.getAllByTestId(/^textbox-handle-/)).toHaveLength(8);
    expect(screen.getByTestId('textbox-handle-se-a').className).toMatch(/\bh-6 w-6\b/);
  });

  it('does not select a box it only drags', () => {
    const p = props();
    render(<TextboxLayer {...p} />);
    fireEvent.pointerDown(boxEl('a'), { ...AT, pointerType: 'mouse', button: 0 });
    fireEvent.pointerMove(window, { clientX: 300, clientY: 500, pointerType: 'mouse' });
    fireEvent.pointerUp(window, { clientX: 300, clientY: 500, pointerType: 'mouse' });
    expect(p.onMove).toHaveBeenCalledTimes(1);
    expect(p.onSelect).not.toHaveBeenCalled();
  });
});

describe('touch controls placement', () => {
  const layer = { width: 700, height: 850 };

  it('puts the grip just outside the corner when there is room', () => {
    const spot = touchGripSpot({ left: 100, top: 100, width: 200 }, 6, null);
    expect(spot).toEqual({ left: 'calc(100% + 6px)', top: 'calc(100% + 6px)' });
  });

  it('keeps the grip a half target inside the layer edges', () => {
    const spot = touchGripSpot({ left: 520, top: 790, width: 180 }, 6, layer);
    expect(spot.left).toBe('min(calc(100% + 6px), 160px)');
    expect(spot.top).toBe('min(calc(100% + 6px), 40px)');
  });

  it('puts the delete button above the top right corner when there is room', () => {
    // Center 26 px above the top edge and 6 px right of the right edge.
    expect(touchDeleteSpot({ left: 100, top: 300, width: 200 }, 6, layer)).toEqual({
      top: -26,
      right: -6,
    });
  });

  it('moves the delete button beside the box when there is no room above', () => {
    const spot = touchDeleteSpot({ left: 300, top: 10, width: 200 }, 6, layer);
    // Center left of the top left corner, its target level with the box top.
    expect(300 + 200 - spot.right).toBe(300 - 6 - 20);
    expect(spot.top).toBe(20);
  });

  it('keeps the delete button inside the layer at its right edge', () => {
    const spot = touchDeleteSpot({ left: 500, top: 300, width: 200 }, 6, layer);
    expect(500 + 200 - spot.right).toBe(700 - 20);
  });
});
