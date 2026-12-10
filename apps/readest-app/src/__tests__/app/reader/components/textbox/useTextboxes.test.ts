// @vitest-environment happy-dom
import { bookDataStoreHooks } from '@/__tests__/helpers/book-data-store-mock';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useTextboxes } from '@/app/reader/components/textbox/useTextboxes';
import type { BookNote } from '@/types/book';
import { eventDispatcher } from '@/utils/event';

const m = vi.hoisted(() => {
  const state = { config: { booknotes: [] as BookNote[] } };
  return {
    state,
    saveConfig: vi.fn(),
    setConfig: vi.fn((_key: string, partial: { booknotes?: BookNote[] }) => {
      state.config = { ...state.config, ...partial } as typeof state.config;
    }),
    getCFI: vi.fn((index: number) => `epubcfi(/6/${(index + 1) * 2}!)`),
  };
});

vi.mock('@/store/bookDataStore', () => ({
  ...bookDataStoreHooks(() => ({
    getConfig: () => m.state.config,
    setConfig: m.setConfig,
    saveConfig: m.saveConfig,
  })),
}));
vi.mock('@/store/readerStore', () => ({
  useReaderStore: () => ({ getView: () => ({ getCFI: m.getCFI }) }),
}));
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ envConfig: {} }) }));
vi.mock('@/store/settingsStore', () => ({
  useSettingsStore: { getState: () => ({ settings: {} }) },
}));

const style = { color: '#c2410c', pt: 11 };
const notes = () => m.state.config.booknotes;
// Page 4 is a landscape page; every other page is US Letter.
const pageWidthPt = (page: number) => (page === 4 ? 792 : 612);

const setup = () => renderHook(() => useTextboxes('book-1', style, pageWidthPt));

beforeEach(() => {
  m.state.config = { booknotes: [] };
  vi.clearAllMocks();
});

describe('useTextboxes', () => {
  it('saves a new box as one textbox booknote on its page', () => {
    const { result } = setup();
    act(() => result.current.create(4, 0.3, 0.6));
    expect(result.current.editingId).toBeTruthy();
    // Shown while typed, but nothing saved before the edit ends.
    expect(result.current.boxes).toHaveLength(1);
    expect(notes()).toHaveLength(0);
    act(() => result.current.setEditText('打字筆記'));
    act(() => result.current.commit());

    expect(notes()).toHaveLength(1);
    const note = notes()[0]!;
    expect(note.type).toBe('textbox');
    expect(note.note).toBe('打字筆記');
    expect(note.color).toBe('#c2410c');
    expect(note.cfi).toBe('epubcfi(/6/10!)');
    expect(note.page).toBe(5);
    expect(note.box).toMatchObject({ page: 4, x: 0.3, y: 0.6 });
    // 11 pt on a 792 pt wide page, stored as a fraction of the page width.
    expect(note.box!.fontSize).toBeCloseTo(11 / 792, 4);
    expect(m.saveConfig).toHaveBeenCalled();
    expect(result.current.editingId).toBeNull();
  });

  it('keeps nothing of a new box left blank', () => {
    const { result } = setup();
    act(() => result.current.create(0, 0.1, 0.1));
    act(() => result.current.setEditText('   '));
    act(() => result.current.commit());
    expect(notes()).toHaveLength(0);
    expect(result.current.boxes).toHaveLength(0);
    expect(m.setConfig).not.toHaveBeenCalled();
  });

  const saved = () => {
    const hook = setup();
    act(() => hook.result.current.create(1, 0.2, 0.2));
    act(() => hook.result.current.setEditText('first'));
    act(() => hook.result.current.commit());
    return { ...hook, id: notes()[0]!.id, first: notes()[0]! };
  };

  it('offers undo on the deleted toast, which brings the box back', () => {
    const dispatch = vi.spyOn(eventDispatcher, 'dispatch').mockResolvedValue(undefined);
    try {
      const { result, id } = saved();
      act(() => result.current.remove(id));
      const detail = dispatch.mock.calls.find(([name]) => name === 'toast')![1] as {
        action?: { label: string; onClick: () => void };
      };
      expect(detail.action?.label).toBe('Undo');
      act(() => detail.action!.onClick());
      expect(notes()[0]!.deletedAt).toBeFalsy();
    } finally {
      dispatch.mockRestore();
    }
  });

  it('stamps an edit of the text', () => {
    const { result, id, first } = saved();
    act(() => result.current.startEdit(id));
    expect(result.current.editText).toBe('first');
    act(() => result.current.setEditText('second'));
    act(() => result.current.commit());
    expect(notes()).toHaveLength(1);
    expect(notes()[0]!.note).toBe('second');
    expect(notes()[0]!.updatedAt).toBeGreaterThan(first.updatedAt);
  });

  it('deletes a box emptied while editing', () => {
    const { result, id } = saved();
    act(() => result.current.startEdit(id));
    act(() => result.current.setEditText(''));
    act(() => result.current.commit());
    expect(notes()[0]!.deletedAt).toBeTruthy();
    expect(result.current.boxes).toHaveLength(0);
  });

  it('deletes a box from its button with a tombstone', () => {
    const { result, id } = saved();
    act(() => result.current.remove(id));
    expect(notes()).toHaveLength(1);
    expect(notes()[0]!.deletedAt).toBeTruthy();
  });

  it('tells the reader a box was deleted, but not for a draft that was never saved', () => {
    const dispatch = vi.spyOn(eventDispatcher, 'dispatch').mockResolvedValue(undefined);
    try {
      const { result, id } = saved();
      act(() => result.current.remove(id));
      expect(dispatch).toHaveBeenCalledWith(
        'toast',
        expect.objectContaining({ type: 'info', message: 'Text box deleted' }),
      );

      dispatch.mockClear();
      act(() => result.current.create(0, 0.1, 0.1));
      const draftId = result.current.editingId!;
      act(() => result.current.remove(draftId));
      expect(dispatch).not.toHaveBeenCalledWith('toast', expect.anything());
    } finally {
      dispatch.mockRestore();
    }
  });

  it('moves and restyles the selected box', () => {
    const { result, id } = saved();
    act(() => result.current.move(id, 0.5, 0.7));
    expect(notes()[0]!.box).toMatchObject({ x: 0.5, y: 0.7 });
    act(() => result.current.startEdit(id));
    act(() => result.current.commit());
    act(() => result.current.restyle({ color: '#15803d', pt: 24 }));
    expect(notes()[0]!.color).toBe('#15803d');
    expect(notes()[0]!.box!.fontSize).toBeCloseTo(24 / 612, 4);
  });

  it('moves a box to the facing page of a spread, anchored there', () => {
    const { result, id } = saved();
    act(() => result.current.move(id, 0.1, 0.3, 2));
    expect(notes()[0]!.box).toMatchObject({ page: 2, x: 0.1, y: 0.3 });
    expect(notes()[0]!.page).toBe(3);
    expect(notes()[0]!.cfi).toBe('epubcfi(/6/6!)');
  });

  it('reports the selected box style in points, nearest offered size', () => {
    const { result, rerender, id } = saved();
    act(() => result.current.deselect());
    expect(result.current.selectedStyle).toBeNull();
    act(() => result.current.startEdit(id));
    expect(result.current.selectedStyle).toEqual({ color: '#c2410c', pt: 11 });
    act(() => result.current.restyle({ pt: 8 }));
    // The stubbed store does not re-render on a write, as the real one does.
    rerender();
    expect(result.current.selectedStyle).toEqual({ color: '#c2410c', pt: 8 });
    act(() => result.current.deselect());
    expect(result.current.selectedStyle).toBeNull();
  });

  it('undoes and redoes a restyle', () => {
    const { result, id } = saved();
    act(() => result.current.startEdit(id));
    act(() => result.current.commit());
    act(() => result.current.restyle({ color: '#2563eb' }));
    act(() => result.current.restyle({ pt: 16 }));
    expect(notes()[0]!.box!.fontSize).toBeCloseTo(16 / 612, 4);
    act(() => result.current.undo());
    expect(notes()[0]!.box!.fontSize).toBeCloseTo(11 / 612, 4);
    expect(notes()[0]!.color).toBe('#2563eb');
    act(() => result.current.undo());
    expect(notes()[0]!.color).toBe('#c2410c');
    act(() => result.current.redo());
    act(() => result.current.redo());
    expect(notes()[0]!.color).toBe('#2563eb');
    expect(notes()[0]!.box!.fontSize).toBeCloseTo(16 / 612, 4);
  });

  it('undoes and redoes its own changes', () => {
    const { result } = saved();
    act(() => result.current.undo());
    expect(notes()[0]!.deletedAt).toBeTruthy();
    act(() => result.current.redo());
    expect(notes()[0]!.deletedAt).toBeFalsy();
    expect(notes()[0]!.note).toBe('first');
  });

  it('leaves other notes alone', () => {
    const highlight: BookNote = {
      id: 'h1',
      type: 'annotation',
      cfi: 'epubcfi(/6/2!/4/2,/1:0,/1:5)',
      note: '',
      createdAt: 1,
      updatedAt: 1,
    };
    m.state.config = { booknotes: [highlight] };
    const { result } = setup();
    act(() => result.current.create(0, 0.1, 0.1));
    act(() => result.current.setEditText('x'));
    act(() => result.current.commit());
    expect(notes()[0]).toBe(highlight);
    expect(notes()).toHaveLength(2);
  });

  it('gives a new box the backing of the current style', () => {
    const { result } = renderHook(() =>
      useTextboxes('book-1', { ...style, bg: true }, pageWidthPt),
    );
    act(() => result.current.create(1, 0.2, 0.2));
    act(() => result.current.setEditText('on paper'));
    act(() => result.current.commit());
    expect(notes()[0]!.box!.bg).toBe(true);
    // Without one in the style, no key is stored at all.
    const plain = saved();
    expect(notes()[1]!.box).not.toHaveProperty('bg');
    expect(plain.result.current.selectedStyle).toEqual({ color: '#c2410c', pt: 11 });
  });

  it('turns the selected box backing on and off as one undo step each', () => {
    const { result, rerender, id } = saved();
    act(() => result.current.startEdit(id));
    act(() => result.current.restyle({ bg: true }));
    expect(notes()[0]!.box!.bg).toBe(true);
    rerender();
    expect(result.current.selectedStyle).toEqual({ color: '#c2410c', pt: 11, bg: true });
    act(() => result.current.commit());
    act(() => result.current.restyle({ bg: false }));
    expect(notes()[0]!.box).not.toHaveProperty('bg');
    act(() => result.current.undo());
    expect(notes()[0]!.box!.bg).toBe(true);
    act(() => result.current.undo());
    expect(notes()[0]!.box).not.toHaveProperty('bg');
    act(() => result.current.redo());
    expect(notes()[0]!.box!.bg).toBe(true);
  });

  it('gives a new box with a backing the style backing color and opacity', () => {
    const { result } = renderHook(() =>
      useTextboxes(
        'book-1',
        { ...style, bg: true, bgColor: '#fef9c3', bgOpacity: 0.5 },
        pageWidthPt,
      ),
    );
    act(() => result.current.create(1, 0.2, 0.2));
    act(() => result.current.setEditText('tinted'));
    act(() => result.current.commit());
    expect(notes()[0]!.box).toMatchObject({ bg: true, bgColor: '#fef9c3', bgOpacity: 0.5 });
  });

  it('stores no backing color or opacity on a new box without a backing', () => {
    const { result } = renderHook(() =>
      useTextboxes('book-1', { ...style, bgColor: '#fef9c3', bgOpacity: 0.5 }, pageWidthPt),
    );
    act(() => result.current.create(1, 0.2, 0.2));
    act(() => result.current.setEditText('plain'));
    act(() => result.current.commit());
    expect(notes()[0]!.box).not.toHaveProperty('bgColor');
    expect(notes()[0]!.box).not.toHaveProperty('bgOpacity');
  });

  it('restyles the selected box backing color and opacity, one undo step each', () => {
    const { result, rerender, id } = saved();
    act(() => result.current.select(id));
    act(() => result.current.restyle({ bg: true }));
    act(() => result.current.restyle({ bgColor: '#dcfce7' }));
    act(() => result.current.restyle({ bgOpacity: 0.4 }));
    expect(notes()[0]!.box).toMatchObject({ bg: true, bgColor: '#dcfce7', bgOpacity: 0.4 });
    rerender();
    expect(result.current.selectedStyle).toEqual({
      color: '#c2410c',
      pt: 11,
      bg: true,
      bgColor: '#dcfce7',
      bgOpacity: 0.4,
    });
    // Back to the page's color.
    act(() => result.current.restyle({ bgColor: '' }));
    expect(notes()[0]!.box).not.toHaveProperty('bgColor');
    act(() => result.current.undo());
    expect(notes()[0]!.box!.bgColor).toBe('#dcfce7');
    act(() => result.current.undo());
    expect(notes()[0]!.box).not.toHaveProperty('bgOpacity');
  });
});
