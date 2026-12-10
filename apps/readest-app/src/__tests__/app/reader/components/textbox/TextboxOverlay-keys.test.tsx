// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import TextboxOverlay, {
  type TextboxOverlayHandle,
} from '@/app/reader/components/textbox/TextboxOverlay';
import { createTextboxNote } from '@/services/textbox/notes';

const k = vi.hoisted(() => ({
  nudge: vi.fn(),
  stepSize: vi.fn(),
  removeSelected: vi.fn(),
  startEdit: vi.fn(),
  create: vi.fn(),
}));

const m = vi.hoisted(() => ({
  frames: [] as {
    index: number;
    rect: { left: number; top: number; width: number; height: number };
    widthPt?: number;
  }[],
  selectedId: null as string | null,
  selectedStyle: null as { color: string; pt: number } | null,
  boxes: [] as unknown[],
  deselect: vi.fn(),
  editingId: null as string | null,
  commit: vi.fn(),
  format: 'PDF',
  withPoints: undefined as boolean | undefined,
  pageWidthPt: null as ((page: number) => number) | null,
}));

vi.mock('@/app/reader/components/textbox/usePageFrames', () => ({
  usePageFrames: (_key: string, _el: unknown, withPoints?: boolean) => {
    m.withPoints = withPoints;
    return { origin: { left: 0, top: 0 }, frames: m.frames };
  },
}));
vi.mock('@/store/bookDataStore', () => ({
  useBookData: () => ({ isFixedLayout: true, book: { format: m.format } }),
}));
vi.mock('@/app/reader/components/textbox/useTextboxes', () => ({
  useTextboxes: (_key: string, _style: unknown, pageWidthPt: (page: number) => number) => {
    m.pageWidthPt = pageWidthPt;
    return {
      boxes: m.boxes,
      selectedId: m.selectedId,
      selectedStyle: m.selectedStyle,
      editingId: m.editingId,
      editText: '',
      deselect: m.deselect,
      commit: m.commit,
      undo: vi.fn(),
      redo: vi.fn(),
      restyle: vi.fn(),
      ...k,
    };
  },
}));
vi.mock('@/app/reader/components/textbox/TextboxLayer', () => ({ default: () => null }));
vi.mock('@/app/reader/components/textbox/useTextboxPaper', () => ({
  useTextboxPaper: () => ({ color: '#ffffff', opacity: 0.9 }),
}));
vi.mock('@/store/readerStore', () => ({ useReaderStore: () => ({ getView: () => null }) }));
const rect = { left: 0, top: 0, width: 600, height: 800 };
const box = (id: string, page: number) =>
  createTextboxNote({
    id,
    page,
    x: 0.1,
    y: 0.1,
    fontSize: 0.02,
    color: '#1a1a1a',
    text: '字',
    cfi: 'epubcfi(/6/2!)',
    now: 1,
  });

const renderOverlay = (props: { active?: boolean; selectable?: boolean } = {}) => {
  const ref = createRef<TextboxOverlayHandle>();
  render(
    <TextboxOverlay
      ref={ref}
      bookKey='book-1'
      active={props.active ?? false}
      selectable={props.selectable ?? true}
      style={{ color: '#1a1a1a', pt: 10 }}
    />,
  );
  return ref;
};

beforeEach(() => {
  m.boxes = [box('a', 0)];
  m.frames = [{ index: 0, rect }];
  m.selectedId = 'a';
  for (const fn of Object.values(k)) fn.mockReset();
  k.nudge.mockReturnValue(true);
  k.stepSize.mockReturnValue(true);
  k.removeSelected.mockReturnValue(true);
  m.deselect.mockClear();
  m.editingId = null;
  m.commit.mockClear();
});
afterEach(cleanup);

describe('TextboxOverlay keyboard handle', () => {
  it('nudges the selected box by screen pixels', () => {
    const ref = renderOverlay();
    expect(ref.current!.nudge(6, -8)).toBe(true);
    expect(k.nudge).toHaveBeenCalledWith(0.01, -0.01);
  });

  it('reports nothing to nudge without a selection', () => {
    m.selectedId = null;
    const ref = renderOverlay();
    expect(ref.current!.nudge(6, 0)).toBe(false);
    expect(k.nudge).not.toHaveBeenCalled();
  });

  it('opens, deletes and resizes the selected box', () => {
    const ref = renderOverlay();
    expect(ref.current!.editSelected()).toBe(true);
    expect(k.startEdit).toHaveBeenCalledWith('a');
    expect(ref.current!.deleteSelected()).toBe(true);
    expect(k.removeSelected).toHaveBeenCalled();
    expect(ref.current!.stepSize(1)).toBe(true);
    expect(k.stepSize).toHaveBeenCalledWith(1);
  });

  it('adds a box in the middle of the page on screen', () => {
    const ref = renderOverlay({ active: true });
    expect(ref.current!.createAtCenter()).toBe(true);
    const [page, x, y] = k.create.mock.calls[0]!;
    expect(page).toBe(0);
    expect(x).toBeGreaterThan(0.2);
    expect(y).toBeGreaterThan(0.3);
  });

  it('deselects on a press elsewhere in the window or on the page', () => {
    renderOverlay();
    window.dispatchEvent(new Event('pointerdown'));
    expect(m.deselect).toHaveBeenCalledTimes(1);
    window.dispatchEvent(
      new MessageEvent('message', { data: { type: 'iframe-mousedown', bookKey: 'book-1' } }),
    );
    expect(m.deselect).toHaveBeenCalledTimes(2);
  });

  it('keeps the selection for a press on a box', () => {
    renderOverlay();
    const el = document.createElement('div');
    el.setAttribute('data-textbox-id', 'a');
    document.body.appendChild(el);
    el.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    el.remove();
    expect(m.deselect).not.toHaveBeenCalled();
  });

  it('keeps the selection for a press on the floating style panel', () => {
    renderOverlay();
    const el = document.createElement('div');
    el.setAttribute('data-textbox-panel', '');
    const swatch = document.createElement('button');
    el.appendChild(swatch);
    document.body.appendChild(el);
    swatch.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    el.remove();
    expect(m.deselect).not.toHaveBeenCalled();
  });

  // Escape with the focus left nowhere (a native menu of the floating panel
  // just closed) reaches the reader's keys, which drop the selection only. The
  // edit must end with it, or the box stays open with no caret, no panel and
  // no press that closes it.
  it('ends an edit whose selection was dropped', () => {
    m.editingId = 'a';
    m.selectedId = null;
    renderOverlay();
    expect(m.commit).toHaveBeenCalledTimes(1);
  });

  it('keeps an edit while its box stays selected', () => {
    m.editingId = 'a';
    renderOverlay();
    expect(m.commit).not.toHaveBeenCalled();
  });
});
