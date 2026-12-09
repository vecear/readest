// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import TextboxOverlay from '@/app/reader/components/textbox/TextboxOverlay';
import { createTextboxNote } from '@/services/textbox/notes';

const m = vi.hoisted(() => ({
  frames: [] as {
    index: number;
    rect: { left: number; top: number; width: number; height: number };
  }[],
  selectedId: null as string | null,
  boxes: [] as unknown[],
  deselect: vi.fn(),
}));

vi.mock('@/app/reader/components/textbox/usePageFrames', () => ({
  usePageFrames: () => ({ origin: { left: 0, top: 0 }, frames: m.frames }),
}));
vi.mock('@/app/reader/components/textbox/useTextboxes', () => ({
  useTextboxes: () => ({
    boxes: m.boxes,
    selectedId: m.selectedId,
    editingId: null,
    editText: '',
    deselect: m.deselect,
    commit: vi.fn(),
    undo: vi.fn(),
    redo: vi.fn(),
    restyle: vi.fn(),
  }),
}));
vi.mock('@/app/reader/components/textbox/TextboxLayer', () => ({ default: () => null }));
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

const renderOverlay = () =>
  render(<TextboxOverlay bookKey='book-1' active style={{ color: '#1a1a1a', fontSize: 0.022 }} />);

beforeEach(() => {
  m.boxes = [box('a', 0), box('b', 1)];
  m.deselect.mockClear();
});
afterEach(cleanup);

describe('TextboxOverlay', () => {
  it('drops the selection once its box is turned off screen', () => {
    // Otherwise a color picked on the next page restyles a box on this one.
    m.selectedId = 'a';
    m.frames = [{ index: 1, rect }];
    renderOverlay();
    expect(m.deselect).toHaveBeenCalled();
  });

  it('keeps the selection while its box is on screen', () => {
    m.selectedId = 'a';
    m.frames = [{ index: 0, rect }];
    renderOverlay();
    expect(m.deselect).not.toHaveBeenCalled();
  });

  it('keeps the selection while no page has been measured yet', () => {
    m.selectedId = 'a';
    m.frames = [];
    renderOverlay();
    expect(m.deselect).not.toHaveBeenCalled();
  });
});
