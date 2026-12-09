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

describe('TextboxLayer width handle', () => {
  it('resizes the selected box by dragging its right edge', () => {
    const p = props({ active: true, selectedId: 'a' });
    render(<TextboxLayer {...p} />);
    const handle = screen.getByTestId('textbox-resize-a');
    fireEvent.pointerDown(handle, { clientX: 430, clientY: 460 });
    fireEvent.pointerMove(window, { clientX: 490, clientY: 460 });
    fireEvent.pointerUp(window, { clientX: 490, clientY: 460 });
    const [id, w] = vi.mocked(p.onResize).mock.calls[0]!;
    expect(id).toBe('a');
    expect(w).toBeCloseTo(0.3 + 60 / 600);
    expect(p.onMove).not.toHaveBeenCalled();
  });

  it('holds the pointer while the edge is dragged', () => {
    const p = props({ selectable: true, selectedId: 'a' });
    render(<TextboxLayer {...p} />);
    const handle = screen.getByTestId('textbox-resize-a');
    const capture = vi.fn();
    handle.setPointerCapture = capture;
    fireEvent.pointerDown(handle, { clientX: 430, clientY: 460, pointerId: 3 });
    expect(capture).toHaveBeenCalledWith(3);
  });
});
