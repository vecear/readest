// @vitest-environment happy-dom
import { bookDataStoreHooks } from '@/__tests__/helpers/book-data-store-mock';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useTextboxes } from '@/app/reader/components/textbox/useTextboxes';
import type { BookNote } from '@/types/book';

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

const narrowBox = (): BookNote => ({
  id: 'narrow',
  type: 'textbox',
  cfi: 'epubcfi(/6/2!)',
  page: 1,
  color: '#e11d48',
  note: '測試',
  box: { page: 0, x: 0.94, y: 0.3, w: 0.06, fontSize: 10 / 612 },
  createdAt: 1,
  updatedAt: 1,
});

const saved = () => {
  const hook = setup();
  act(() => hook.result.current.create(1, 0.2, 0.2));
  act(() => hook.result.current.setEditText('first'));
  act(() => hook.result.current.commit());
  act(() => hook.result.current.deselect());
  return { ...hook, id: notes()[0]!.id };
};

describe('useTextboxes selection and keyboard edits', () => {
  it('widens a box saved one character wide when it is opened for editing', () => {
    m.state.config = { booknotes: [narrowBox()] };
    const { result } = setup();
    act(() => result.current.startEdit('narrow'));
    const box = notes()[0]!.box!;
    expect(box.w).toBeGreaterThanOrEqual((2 * 10) / 612 - 1e-3);
    expect(box.x + box.w).toBeLessThanOrEqual(1);
    expect(result.current.editingId).toBe('narrow');
  });

  it('selects a box without opening it', () => {
    const { result, id } = saved();
    act(() => result.current.select(id));
    expect(result.current.selectedId).toBe(id);
    expect(result.current.editingId).toBeNull();
  });

  it('nudges the selected box by a page fraction, undoably', () => {
    const { result, id } = saved();
    act(() => result.current.select(id));
    act(() => result.current.nudge(0.01, -0.02));
    expect(notes()[0]!.box).toMatchObject({ x: 0.21, y: 0.18 });
    act(() => result.current.undo());
    expect(notes()[0]!.box).toMatchObject({ x: 0.2, y: 0.2 });
  });

  it('does nothing to nudge with no box selected', () => {
    const { result } = saved();
    expect(result.current.nudge(0.1, 0)).toBe(false);
    expect(notes()[0]!.box).toMatchObject({ x: 0.2, y: 0.2 });
  });

  it('resizes a box width, held at its minimum', () => {
    const { result, id } = saved();
    act(() => result.current.resize(id, { w: 0.5 }));
    expect(notes()[0]!.box!.w).toBe(0.5);
    act(() => result.current.resize(id, { w: 0.001 }));
    expect(notes()[0]!.box!.w).toBeGreaterThanOrEqual((2 * 11) / 612 - 1e-3);
  });

  it('saves a corner resize (place, width and height) once, as one undo step', () => {
    const { result, id } = saved();
    const before = notes()[0]!.box!;
    m.saveConfig.mockClear();
    act(() => result.current.resize(id, { x: 0.1, y: 0.15, w: 0.45, h: 0.2 }));
    expect(m.saveConfig).toHaveBeenCalledTimes(1);
    expect(notes()[0]!.box).toMatchObject({ x: 0.1, y: 0.15, w: 0.45, h: 0.2 });
    expect(notes()[0]!.box!.fontSize).toBe(before.fontSize);
    act(() => result.current.undo());
    expect(notes()[0]!.box).toEqual(before);
  });

  it('keeps the width and height when the font size steps', () => {
    const { result, id } = saved();
    act(() => result.current.resize(id, { w: 0.4, h: 0.25 }));
    act(() => result.current.select(id));
    act(() => {
      result.current.stepSize(1);
    });
    expect(notes()[0]!.box).toMatchObject({ w: 0.4, h: 0.25 });
  });

  it('steps the selected box font size up and down the offered sizes', () => {
    const { result, rerender, id } = saved();
    act(() => result.current.select(id));
    act(() => {
      result.current.stepSize(1);
    });
    rerender();
    expect(result.current.selectedStyle?.pt).toBe(12);
    act(() => {
      result.current.stepSize(-1);
    });
    rerender();
    expect(result.current.selectedStyle?.pt).toBe(11);
  });

  it('deletes the selected box and undoes the delete', () => {
    const { result, id } = saved();
    act(() => result.current.select(id));
    act(() => {
      result.current.removeSelected();
    });
    expect(notes()[0]!.deletedAt).toBeTruthy();
    expect(result.current.selectedId).toBeNull();
    act(() => result.current.undo());
    expect(notes()[0]!.deletedAt).toBeFalsy();
  });
});
