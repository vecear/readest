// @vitest-environment happy-dom
import { bookDataStoreHooks } from '@/__tests__/helpers/book-data-store-mock';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import type { BookNote } from '@/types/book';
import type { DBBookNote } from '@/types/records';
import { transformBookNoteFromDB, transformBookNoteToDB } from '@/utils/transform';
import { mergeNotes } from '@/services/sync/file/merge';
import { createTextboxNote, isTextboxNote, updateTextboxNote } from '@/services/textbox/notes';

// Readest's own cloud stores only the columns it knows: a textbox's `box` never
// reaches it, so a copy pulled from it has no geometry. Textboxes travel by file
// sync only; the cloud must neither receive them nor change them here.
const h = vi.hoisted(() => {
  const makeStore = <T,>(state: T) => {
    const fn = <R,>(selector?: (s: T) => R) => (selector ? selector(state) : state) as R | T;
    (fn as unknown as { getState: () => T }).getState = () => state;
    return fn as {
      (): T;
      <R>(selector: (s: T) => R): R;
      getState: () => T;
    };
  };
  return {
    makeStore,
    book: { hash: 'r', format: 'PDF', metaHash: 'm1' },
    state: {
      syncedNotes: null as unknown[] | null,
      config: { location: 'epubcfi(/6/4!)', booknotes: [] as unknown[] },
    },
    setConfigMock: vi.fn(),
    syncNotesMock: vi.fn(async () => true),
    view: {
      renderer: { getContents: () => [], primaryIndex: 0 },
      addAnnotation: vi.fn(),
    },
  };
});

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1' } }),
}));

vi.mock('@/hooks/useSync', () => ({
  useSync: () => ({
    syncedNotes: h.state.syncedNotes,
    syncNotes: h.syncNotesMock,
    lastSyncedAtNotes: 2000,
    useSyncInited: true,
  }),
}));

vi.mock('@/store/bookDataStore', () => ({
  ...bookDataStoreHooks(
    h.makeStore({
      getConfig: () => h.state.config,
      setConfig: h.setConfigMock,
      getBookData: () => ({ book: h.book, bookDoc: { sections: [] } }),
    }),
  ),
}));

vi.mock('@/store/readerStore', () => ({
  useReaderStore: h.makeStore({ getView: () => h.view, getViewsById: () => [h.view] }),
}));

import { useNotesSync } from '@/app/reader/hooks/useNotesSync';

const textbox = (now: number, x = 0.2) =>
  createTextboxNote({
    id: 'tb1',
    page: 2,
    x,
    y: 0.3,
    fontSize: 0.02,
    color: '#1a1a1a',
    text: 'local text',
    cfi: 'epubcfi(/6/6!)',
    now,
  });

const annotation = (updatedAt: number, note = ''): BookNote => ({
  id: 'a1',
  type: 'annotation',
  cfi: 'epubcfi(/6/4!/4/2/1:0)',
  style: 'highlight',
  color: 'yellow',
  text: 'hello',
  note,
  createdAt: 1000,
  updatedAt,
});

/** A note as Readest's cloud hands it back: through its columns and out again. */
const viaCloud = (note: BookNote): BookNote =>
  transformBookNoteFromDB(
    JSON.parse(
      JSON.stringify(transformBookNoteToDB({ ...note, bookHash: 'r', metaHash: 'm1' }, 'u1')),
    ) as DBBookNote,
  );

const lastSavedNotes = () => {
  const call = h.setConfigMock.mock.calls.findLast(
    (c) => (c[1] as { booknotes?: unknown }).booknotes,
  );
  return (call?.[1] as { booknotes: BookNote[] }).booknotes;
};
const saved = (id: string) => lastSavedNotes().find((n) => n.id === id);

// A pulled annotation rides along with every pull so each test waits on the
// same merge, whatever happens to the textbox.
const pull = async (cloudNotes: BookNote[]) => {
  h.state.syncedNotes = [...cloudNotes, viaCloud(annotation(9000, 'cloud edit'))];
  renderHook(() => useNotesSync('r-1'));
  await waitFor(() => expect(h.setConfigMock).toHaveBeenCalled());
};

describe('textboxes and Readest cloud sync', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.state.syncedNotes = null;
  });

  afterEach(() => {
    cleanup();
  });

  test('the cloud copy of a textbox carries no box', () => {
    const pulled = viaCloud(textbox(3000));
    expect(pulled.type).toBe('textbox');
    expect(pulled).not.toHaveProperty('box');
    expect(isTextboxNote(pulled)).toBe(false);
  });

  test('a textbox is not pushed to the cloud, other notes still are', async () => {
    h.state.config = {
      location: 'epubcfi(/6/4!)',
      booknotes: [textbox(3000), annotation(3000)],
    };
    renderHook(() => useNotesSync('r-1'));
    await waitFor(() => expect(h.syncNotesMock).toHaveBeenCalled());
    const pushed = (h.syncNotesMock.mock.calls[0] as unknown[])[0] as BookNote[];
    expect(pushed.map((n) => n.id)).toEqual(['a1']);
  });

  test('a deleted textbox is not pushed either', async () => {
    h.state.config = {
      location: 'epubcfi(/6/4!)',
      booknotes: [{ ...textbox(1000), deletedAt: 3000 }],
    };
    renderHook(() => useNotesSync('r-1'));
    await waitFor(() => expect(h.syncNotesMock).toHaveBeenCalled());
    const pushed = (h.syncNotesMock.mock.calls[0] as unknown[])[0] as BookNote[] | undefined;
    expect(pushed ?? []).toEqual([]);
  });

  test('a newer box-less cloud copy leaves the local textbox as it is', async () => {
    const local = textbox(3000);
    h.state.config = { location: 'epubcfi(/6/4!)', booknotes: [local, annotation(3000)] };
    await pull([viaCloud({ ...local, note: 'cloud text', updatedAt: 5000 })]);
    expect(saved('tb1')).toEqual(local);
    expect(isTextboxNote(saved('tb1')!)).toBe(true);
  });

  test('a box-less cloud copy with the same stamp leaves the local textbox as it is', async () => {
    const local = textbox(3000);
    h.state.config = { location: 'epubcfi(/6/4!)', booknotes: [local, annotation(3000)] };
    await pull([viaCloud(local)]);
    expect(saved('tb1')).toEqual(local);
  });

  test('a box moved on another device is not held back by its cloud copy', async () => {
    // Device B moves the box at 5000 and pushes it to both backends. Here the
    // cloud copy arrives first; file sync must still bring the new position.
    const before = textbox(3000);
    const moved = updateTextboxNote(before, { x: 0.6 }, 5000);
    h.state.config = { location: 'epubcfi(/6/4!)', booknotes: [before, annotation(3000)] };
    await pull([viaCloud(moved)]);
    const [afterFileSync] = mergeNotes([saved('tb1')!], [moved]);
    expect(afterFileSync).toEqual(moved);
  });

  test('a textbox deleted here is not revived by its live cloud copy', async () => {
    const local = { ...textbox(1000), deletedAt: 3000 };
    h.state.config = { location: 'epubcfi(/6/4!)', booknotes: [local, annotation(3000)] };
    await pull([viaCloud({ ...textbox(1000), updatedAt: 4000 })]);
    expect(saved('tb1')).toEqual(local);
    expect(saved('tb1')?.deletedAt).toBe(3000);
  });

  test('a device without the textbox takes nothing from its box-less cloud copy', async () => {
    h.state.config = { location: 'epubcfi(/6/4!)', booknotes: [annotation(3000)] };
    await pull([viaCloud(textbox(3000))]);
    expect(saved('tb1')).toBeUndefined();
    expect(lastSavedNotes().filter(isTextboxNote)).toEqual([]);
  });

  test('other notes merge from the cloud as before', async () => {
    h.state.config = { location: 'epubcfi(/6/4!)', booknotes: [textbox(3000), annotation(3000)] };
    await pull([]);
    expect(saved('a1')?.note).toBe('cloud edit');
    expect(saved('a1')?.updatedAt).toBe(9000);
  });
});
