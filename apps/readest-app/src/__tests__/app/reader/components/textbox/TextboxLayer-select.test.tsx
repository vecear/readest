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
  onSelect: vi.fn(),
  onResize: vi.fn(),
  ...overrides,
});

const layer = () => screen.getByTestId('textbox-layer');
const boxEl = (id: string) => screen.getByTestId(`textbox-${id}`);

afterEach(cleanup);

describe('TextboxLayer editing field', () => {
  it('types on a transparent field, with the caret in the text color', () => {
    render(<TextboxLayer {...props({ active: true, editingId: 'a', editText: 'x' })} />);
    const field = screen.getByRole('textbox') as HTMLTextAreaElement;
    expect(field.className).toContain('bg-transparent');
    expect(field.className).not.toMatch(/bg-base-100/);
    expect(field.style.caretColor).toBe('currentcolor');
  });

  it('ends the edit on Ctrl+Enter; a plain Enter is a new line', () => {
    const p = props({ active: true, editingId: 'a', editText: 'x' });
    render(<TextboxLayer {...p} />);
    const field = screen.getByRole('textbox');
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(p.onCommit).not.toHaveBeenCalled();
    fireEvent.keyDown(field, { key: 'Enter', ctrlKey: true });
    expect(p.onCommit).toHaveBeenCalledTimes(1);
  });
});

describe('TextboxLayer desktop selection (no tool on)', () => {
  it('takes clicks on boxes only, leaving the rest of the page to the reader', () => {
    render(<TextboxLayer {...props({ selectable: true })} />);
    expect(layer().style.pointerEvents).toBe('none');
    expect(boxEl('a').style.pointerEvents).toBe('auto');
    expect(boxEl('a').className).toContain('cursor-pointer');
  });

  it('selects a clicked box instead of opening it', () => {
    const p = props({ selectable: true });
    render(<TextboxLayer {...p} />);
    fireEvent.pointerDown(boxEl('a'), { clientX: 260, clientY: 460 });
    fireEvent.pointerUp(window, { clientX: 260, clientY: 460 });
    expect(p.onSelect).toHaveBeenCalledWith('a');
    expect(p.onEdit).not.toHaveBeenCalled();
  });

  it('opens a box on double click', () => {
    const p = props({ selectable: true, selectedId: 'a' });
    render(<TextboxLayer {...p} />);
    fireEvent.doubleClick(boxEl('a'));
    expect(p.onEdit).toHaveBeenCalledWith('a');
  });

  it('moves a dragged box', () => {
    const p = props({ selectable: true });
    render(<TextboxLayer {...p} />);
    fireEvent.pointerDown(boxEl('a'), { clientX: 260, clientY: 460 });
    fireEvent.pointerMove(window, { clientX: 320, clientY: 540 });
    fireEvent.pointerUp(window, { clientX: 320, clientY: 540 });
    expect(p.onMove).toHaveBeenCalled();
    expect(p.onSelect).toHaveBeenCalledWith('a');
  });

  // The layer lets the page take the pointer with no tool on, so a mouse that
  // outruns the box lands on the page's iframe, whose events never reach this
  // window: the drag must hold the pointer, or it is lost and never saved.
  it('holds the pointer for the drag, so a move over the page still reaches it', () => {
    const p = props({ selectable: true });
    render(<TextboxLayer {...p} />);
    const capture = vi.fn();
    boxEl('a').setPointerCapture = capture;
    fireEvent.pointerDown(boxEl('a'), { clientX: 260, clientY: 460, pointerId: 7 });
    expect(capture).toHaveBeenCalledWith(7);
  });

  it('moves only the box being dragged, not one from an earlier drag left unfinished', () => {
    const p = props({ selectable: true, boxes: [box('a'), { ...box('b'), id: 'b' }] });
    render(<TextboxLayer {...p} />);
    // A drag on 'a' whose release never arrived.
    fireEvent.pointerDown(boxEl('a'), { clientX: 260, clientY: 460 });
    fireEvent.pointerMove(window, { clientX: 270, clientY: 480 });
    // Then a drag on 'b'.
    fireEvent.pointerDown(boxEl('b'), { clientX: 260, clientY: 460 });
    fireEvent.pointerMove(window, { clientX: 320, clientY: 540 });
    fireEvent.pointerUp(window, { clientX: 320, clientY: 540 });
    expect(vi.mocked(p.onMove).mock.calls.map(([id]) => id)).toEqual(['b']);
  });

  it('moves a box dropped on the facing page of a spread onto that page', () => {
    const right = { index: 3, rect: { left: 700, top: 50, width: 600, height: 800 } };
    const p = props({ selectable: true, frames: [frame, right] });
    render(<TextboxLayer {...p} />);
    // 'a' sits at 0.25 of page 2: left edge at 250px; grabbed 10px in.
    fireEvent.pointerDown(boxEl('a'), { clientX: 260, clientY: 460 });
    fireEvent.pointerMove(window, { clientX: 820, clientY: 500 });
    fireEvent.pointerUp(window, { clientX: 820, clientY: 500 });
    const [id, x, y, page] = vi.mocked(p.onMove).mock.calls[0]!;
    expect(id).toBe('a');
    expect(page).toBe(3);
    expect(x).toBeCloseTo((810 - 700) / 600);
    expect(y).toBeCloseTo(0.5 + 40 / 800);
  });

  it('keeps a box on its own page while dropped there', () => {
    const right = { index: 3, rect: { left: 700, top: 50, width: 600, height: 800 } };
    const p = props({ selectable: true, frames: [frame, right] });
    render(<TextboxLayer {...p} />);
    fireEvent.pointerDown(boxEl('a'), { clientX: 260, clientY: 460 });
    fireEvent.pointerMove(window, { clientX: 320, clientY: 540 });
    fireEvent.pointerUp(window, { clientX: 320, clientY: 540 });
    const [, x, , page] = vi.mocked(p.onMove).mock.calls[0]!;
    expect(page).toBeUndefined();
    expect(x).toBeCloseTo(0.25 + 60 / 600);
  });

  it('outlines the selected box and offers its delete button', () => {
    const p = props({ selectable: true, selectedId: 'a' });
    render(<TextboxLayer {...p} />);
    expect(boxEl('a').className).toContain('outline');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(p.onDelete).toHaveBeenCalledWith('a');
  });

  it('shows no delete button on an unselected box', () => {
    render(<TextboxLayer {...props({ selectable: true })} />);
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  });
});

describe('TextboxLayer resize handles', () => {
  const KINDS = ['nw', 'ne', 'sw', 'se', 'n', 's', 'w', 'e'] as const;
  const handle = (kind: string, id = 'a') => screen.getByTestId(`textbox-handle-${kind}-${id}`);
  // Box 'a' sits at 0.25 of a 600 px page, 180 px wide (0.3), font 0.02.
  const drag = (el: HTMLElement, dx: number, dy: number, steps = 1) => {
    fireEvent.pointerDown(el, { clientX: 430, clientY: 460, pointerId: 1 });
    for (let i = 1; i <= steps; i++) {
      fireEvent.pointerMove(window, {
        clientX: 430 + (dx * i) / steps,
        clientY: 460 + (dy * i) / steps,
      });
    }
    fireEvent.pointerUp(window, { clientX: 430 + dx, clientY: 460 + dy });
  };

  it.each([
    ['the text tool selects it', { active: true, selectedId: 'a' }],
    ['it is being typed in', { active: true, editingId: 'a', selectedId: 'a', editText: 'x' }],
    ['a desktop click selects it', { selectable: true, selectedId: 'a' }],
  ])('offers eight grips with resize cursors when %s', (_label, state) => {
    render(<TextboxLayer {...props(state)} />);
    const cursors = Object.fromEntries(KINDS.map((k) => [k, handle(k).style.cursor]));
    expect(cursors).toEqual({
      nw: 'nwse-resize',
      se: 'nwse-resize',
      ne: 'nesw-resize',
      sw: 'nesw-resize',
      n: 'ns-resize',
      s: 'ns-resize',
      w: 'ew-resize',
      e: 'ew-resize',
    });
  });

  it('offers no grips on a box that is not selected', () => {
    render(<TextboxLayer {...props({ active: true })} />);
    expect(screen.queryByTestId('textbox-handle-e-a')).toBeNull();
  });

  it('paints the grips over the text field and the delete button', () => {
    render(<TextboxLayer {...props({ active: true, editingId: 'a', selectedId: 'a' })} />);
    const children = [...boxEl('a').children];
    const field = children.indexOf(screen.getByRole('textbox'));
    const del = children.indexOf(screen.getByRole('button', { name: 'Delete' }));
    for (const kind of KINDS) {
      const at = children.indexOf(handle(kind));
      expect(at).toBeGreaterThan(field);
      expect(at).toBeGreaterThan(del);
      expect(handle(kind).className).toContain('z-10');
    }
  });

  it('gives each grip a 24 px hit area around a 10 px square', () => {
    // Desktop grips grew from 16 px to 24 px (U10); touch was already 24 px.
    render(<TextboxLayer {...props({ active: true, selectedId: 'a' })} />);
    for (const kind of KINDS) {
      expect(handle(kind).className).toMatch(/\bh-6 w-6\b/);
      expect((handle(kind).firstElementChild as HTMLElement).className).toMatch(
        /\bh-2\.5 w-2\.5\b/,
      );
    }
  });

  it('widens the box from its right edge', () => {
    const p = props({ active: true, selectedId: 'a' });
    render(<TextboxLayer {...p} />);
    drag(handle('e'), 60, 15);
    const [id, g] = vi.mocked(p.onResize).mock.calls[0]!;
    expect(id).toBe('a');
    expect(g.x).toBeCloseTo(0.25);
    expect(g.w).toBeCloseTo(0.3 + 60 / 600);
    expect(g).not.toHaveProperty('fontSize');
    expect(p.onMove).not.toHaveBeenCalled();
  });

  it('moves the left edge with the right edge held', () => {
    const p = props({ selectable: true, selectedId: 'a' });
    render(<TextboxLayer {...p} />);
    drag(handle('w'), -60, 0);
    const [, g] = vi.mocked(p.onResize).mock.calls[0]!;
    expect(g.x).toBeCloseTo(0.15);
    expect(g.w).toBeCloseTo(0.4);
  });

  it('changes the width and height from a corner, never the font', () => {
    const p = props({ active: true, selectedId: 'a' });
    render(<TextboxLayer {...p} />);
    drag(handle('se'), 90, 120);
    const [, g] = vi.mocked(p.onResize).mock.calls[0]!;
    expect(g.x).toBeCloseTo(0.25);
    expect(g.y).toBeCloseTo(0.5);
    expect(g.w).toBeCloseTo(0.45);
    expect(g.h).toBeCloseTo(120 / 800);
    expect(g).not.toHaveProperty('fontSize');
  });

  it('pulls the bottom edge down, the top held', () => {
    const p = props({ active: true, selectedId: 'a' });
    render(<TextboxLayer {...p} />);
    drag(handle('s'), 30, 160, 3);
    const [, g] = vi.mocked(p.onResize).mock.calls[0]!;
    expect(g.y).toBeCloseTo(0.5);
    expect(g.w).toBeCloseTo(0.3);
    expect(g.h).toBeCloseTo(160 / 800);
  });

  it('pulls the top edge up, the bottom held', () => {
    const p = props({
      active: true,
      selectedId: 'a',
      boxes: [{ ...box('a'), box: { ...box('a').box, h: 0.1 } }],
    });
    render(<TextboxLayer {...p} />);
    drag(handle('n'), 0, -40);
    const [, g] = vi.mocked(p.onResize).mock.calls[0]!;
    expect(g.y).toBeCloseTo(0.45);
    expect(g.h).toBeCloseTo(0.15);
    expect(g.y + g.h!).toBeCloseTo(0.6);
  });

  it('draws a box with a set height at least that tall', () => {
    const tall = { ...box('a'), box: { ...box('a').box, h: 0.1 } };
    render(<TextboxLayer {...props({ boxes: [tall, { ...box('b'), id: 'b' }] })} />);
    expect(boxEl('a').style.minHeight).toBe('80px');
    expect(boxEl('b').style.minHeight).toBe('');
  });

  it('shows the new size while dragging and saves once, on release', () => {
    const p = props({ active: true, selectedId: 'a' });
    render(<TextboxLayer {...p} />);
    fireEvent.pointerDown(handle('se'), { clientX: 430, clientY: 460, pointerId: 1 });
    fireEvent.pointerMove(window, { clientX: 460, clientY: 470 });
    fireEvent.pointerMove(window, { clientX: 520, clientY: 540 });
    expect(boxEl('a').style.width).toBe('270px');
    expect(boxEl('a').style.minHeight).toBe('80px');
    expect(boxEl('a').style.fontSize).toBe('12px');
    expect(p.onResize).not.toHaveBeenCalled();
    fireEvent.pointerUp(window, { clientX: 520, clientY: 540 });
    expect(p.onResize).toHaveBeenCalledTimes(1);
    const [, g] = vi.mocked(p.onResize).mock.calls[0]!;
    expect(g.w * 600).toBeCloseTo(270);
    expect(g.h! * 800).toBeCloseTo(80);
  });

  it('stops at the minimum width while dragging, as it will be saved', () => {
    const p = props({ active: true, selectedId: 'a' });
    render(<TextboxLayer {...p} />);
    fireEvent.pointerDown(handle('e'), { clientX: 430, clientY: 460, pointerId: 1 });
    fireEvent.pointerMove(window, { clientX: 130, clientY: 460 });
    // 2 characters of a 0.02 font is 0.04, under the 0.05 page-width floor.
    expect(parseFloat(boxEl('a').style.width)).toBeCloseTo(0.05 * 600);
    fireEvent.pointerUp(window, { clientX: 130, clientY: 460 });
    expect(vi.mocked(p.onResize).mock.calls[0]![1].w).toBeCloseTo(0.05);
  });

  it('resizes a box being typed in without ending the edit', () => {
    const p = props({ active: true, editingId: 'a', selectedId: 'a', editText: 'x' });
    render(<TextboxLayer {...p} />);
    drag(handle('e'), 30, 0, 4);
    expect(p.onResize).toHaveBeenCalledTimes(1);
    expect(p.onCommit).not.toHaveBeenCalled();
    expect(p.onEdit).not.toHaveBeenCalled();
  });

  it('saves nothing for a press that does not move', () => {
    const p = props({ active: true, selectedId: 'a' });
    render(<TextboxLayer {...p} />);
    drag(handle('ne'), 0, 0);
    expect(p.onResize).not.toHaveBeenCalled();
  });

  it('holds the pointer while a grip is dragged', () => {
    const p = props({ selectable: true, selectedId: 'a' });
    render(<TextboxLayer {...p} />);
    const capture = vi.fn();
    handle('sw').setPointerCapture = capture;
    fireEvent.pointerDown(handle('sw'), { clientX: 430, clientY: 460, pointerId: 3 });
    expect(capture).toHaveBeenCalledWith(3);
  });
});
