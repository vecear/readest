import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import type { Book, BookConfig, BookNote } from '@/types/book';
import type { FoliateView } from '@/types/view';
import { buildRemotePayload, type RemoteBookConfig } from '@/services/sync/file/wire';
import { useReaderStore } from '@/store/readerStore';
import {
  mergeRemoteNotesBeforePush,
  PUSH_MERGE_READ_TIMEOUT_MS,
  type PushMergeDeps,
  type PushMergeSource,
} from '@/app/reader/hooks/pushMergeNotes';

const BOOK_KEY = 'h1-view1';
const book = { hash: 'h1', title: 'Book', format: 'PDF' } as Book;

const makeNote = (id: string, at: number, overrides: Partial<BookNote> = {}): BookNote => ({
  id,
  type: 'textbox',
  cfi: `epubcfi(/6/${at * 2})`,
  note: id,
  createdAt: at,
  updatedAt: at,
  ...overrides,
});

const remote = (config: Partial<BookConfig>): RemoteBookConfig =>
  buildRemotePayload(book, { updatedAt: 1, ...config }, 'peer');

const source = (kind: string, config: Partial<BookConfig>): PushMergeSource => ({
  kind,
  engine: { readBookConfig: async () => remote(config) },
});

const ids = (config: BookConfig | null) => (config?.booknotes ?? []).map(({ id }) => id).sort();

let stored: BookConfig | null;
const view = { addAnnotation: vi.fn() };
const sibling = { addAnnotation: vi.fn() };
const deps = {
  book,
  bookKey: BOOK_KEY,
  getConfig: vi.fn(() => stored),
  setConfig: vi.fn((_key: string, partial: Partial<BookConfig>) => {
    stored = { ...stored!, ...partial };
  }),
  persistConfig: vi.fn(async (_config: BookConfig) => {}),
  getView: vi.fn(() => view as unknown as FoliateView),
  getViewsById: vi.fn(() => [view, sibling] as unknown as FoliateView[]),
  onReadError: vi.fn(),
} satisfies PushMergeDeps;

const local = makeNote('local', 1);
const fromPeer = makeNote('from-peer', 2);
let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.clearAllMocks();
  deps.persistConfig.mockResolvedValue(undefined);
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  stored = { updatedAt: 5, location: 'here', progress: [3, 10], booknotes: [local] };
  openInReader();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const mergeAll = (...sources: PushMergeSource[]) =>
  mergeRemoteNotesBeforePush(stored!, sources, deps);
const merge = async (...sources: PushMergeSource[]) => (await mergeAll(...sources)).config;

// The reader's own bookkeeping, so closing a book here is what closing it does.
type ReaderState = ReturnType<typeof useReaderStore.getState>;
const openInReader = () =>
  useReaderStore.setState({
    bookKeys: [BOOK_KEY],
    viewStates: { [BOOK_KEY]: { key: BOOK_KEY, view } } as unknown as ReaderState['viewStates'],
  });

describe('mergeRemoteNotesBeforePush', () => {
  test('folds in a note this device lacks and converges the store and the disk', async () => {
    const result = await merge(source('gdrive', { booknotes: [local, fromPeer] }));

    expect(ids(result)).toEqual(['from-peer', 'local']);
    expect(ids(stored)).toEqual(['from-peer', 'local']);
    expect(deps.setConfig).toHaveBeenCalledTimes(1);
    expect(deps.persistConfig).toHaveBeenCalledTimes(1);
    expect(ids(deps.persistConfig.mock.calls[0]![0])).toEqual(['from-peer', 'local']);
  });

  test.each([
    ['the same notes', { booknotes: [local] }],
    ['an older copy of a note', { booknotes: [makeNote('local', 1, { updatedAt: 0 })] }],
    ['no notes', { booknotes: [] }],
  ])('writes nothing when the remote has %s', async (_name, config) => {
    const before = stored;

    const result = await merge(source('gdrive', config));

    expect(result).toBe(before);
    expect(deps.setConfig).not.toHaveBeenCalled();
    expect(deps.persistConfig).not.toHaveBeenCalled();
  });

  test('writes nothing when the remote has no config yet', async () => {
    const result = await merge({ kind: 'gdrive', engine: { readBookConfig: async () => null } });

    expect(result).toBe(stored);
    expect(deps.setConfig).not.toHaveBeenCalled();
  });

  test('takes notes only: a newer remote position never replaces the local one', async () => {
    const result = await merge(
      source('gdrive', {
        updatedAt: 99,
        location: 'peer',
        progress: [9, 10],
        booknotes: [fromPeer],
      }),
    );

    const scalars = { updatedAt: 5, location: 'here', progress: [3, 10] };
    expect(ids(result)).toEqual(['from-peer', 'local']);
    expect(result).toMatchObject(scalars);
    expect(stored).toMatchObject(scalars);
    expect(Object.keys(deps.setConfig.mock.calls[0]![1])).toEqual(['booknotes']);
  });

  test('reports a backend it could not read, so the caller holds that push back', async () => {
    const offline = new Error('offline');
    const result = await mergeAll({
      kind: 'gdrive',
      engine: { readBookConfig: () => Promise.reject(offline) },
    });

    expect(result).toEqual({ config: stored, unread: ['gdrive'] });
    expect(deps.onReadError.mock.calls).toEqual([['gdrive', offline]]);
    expect(warn).not.toHaveBeenCalled();
    expect(deps.setConfig).not.toHaveBeenCalled();
  });

  test('a remote without a config is read, not failed', async () => {
    const result = await mergeAll({ kind: 'gdrive', engine: { readBookConfig: async () => null } });

    expect(result.unread).toEqual([]);
    expect(deps.onReadError).not.toHaveBeenCalled();
  });

  test('a failed read does not stop a sibling backend from contributing', async () => {
    const { config, unread } = await mergeAll(
      { kind: 'webdav', engine: { readBookConfig: () => Promise.reject(new Error('offline')) } },
      source('gdrive', { booknotes: [fromPeer] }),
    );

    expect(ids(config)).toEqual(['from-peer', 'local']);
    expect(unread).toEqual(['webdav']);
  });

  test('a read that never answers counts as failed once it times out', async () => {
    vi.useFakeTimers();
    let settled: Awaited<ReturnType<typeof mergeAll>> | undefined;
    void mergeAll(
      { kind: 'webdav', engine: { readBookConfig: () => new Promise(() => {}) } },
      source('gdrive', { booknotes: [fromPeer] }),
    ).then((result) => {
      settled = result;
    });

    await vi.advanceTimersByTimeAsync(PUSH_MERGE_READ_TIMEOUT_MS - 1);
    expect(settled).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);

    expect(settled?.unread).toEqual(['webdav']);
    expect(ids(settled!.config)).toEqual(['from-peer', 'local']);
    expect(deps.onReadError).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  test('keeps a note added while the remote read is in flight', async () => {
    const request = Promise.withResolvers<RemoteBookConfig>();
    const pending = merge({ kind: 'gdrive', engine: { readBookConfig: () => request.promise } });

    const added = makeNote('added-meanwhile', 3);
    stored = { ...stored!, updatedAt: 6, location: 'turned', booknotes: [local, added] };
    request.resolve(remote({ booknotes: [fromPeer] }));
    const result = await pending;

    expect(ids(stored)).toEqual(['added-meanwhile', 'from-peer', 'local']);
    expect(ids(result)).toEqual(['added-meanwhile', 'from-peer', 'local']);
    expect(result.location).toBe('turned');
  });

  test('pushes a note added while the merged config is being saved', async () => {
    const saving = Promise.withResolvers<void>();
    deps.persistConfig.mockReturnValueOnce(saving.promise);
    const pending = merge(source('gdrive', { booknotes: [fromPeer] }));
    await vi.waitFor(() => expect(deps.persistConfig).toHaveBeenCalled());

    const added = makeNote('added-meanwhile', 3);
    stored = { ...stored!, booknotes: [...stored!.booknotes!, added] };
    saving.resolve();

    expect(ids(await pending)).toEqual(['added-meanwhile', 'from-peer', 'local']);
  });

  test('a failed save does not stop the push', async () => {
    deps.persistConfig.mockRejectedValueOnce(new Error('disk full'));

    const result = await merge(source('gdrive', { booknotes: [fromPeer] }));

    expect(ids(result)).toEqual(['from-peer', 'local']);
    expect(warn).toHaveBeenCalled();
  });

  test('applies a newer remote deletion and takes the overlay off every view', async () => {
    const highlight = makeNote('highlight', 1, {
      type: 'annotation',
      style: 'highlight',
      note: '',
    });
    stored = { ...stored!, booknotes: [highlight] };

    const result = await merge(
      source('gdrive', { booknotes: [{ ...highlight, updatedAt: 9, deletedAt: 9 }] }),
    );

    expect(result.booknotes).toEqual([expect.objectContaining({ id: 'highlight', deletedAt: 9 })]);
    expect(stored!.booknotes![0]!.deletedAt).toBe(9);
    for (const { addAnnotation } of [view, sibling]) {
      expect(addAnnotation).toHaveBeenCalledTimes(1);
      expect(addAnnotation).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'highlight', value: highlight.cfi }),
        true,
      );
    }
  });

  test('does not bring back a note deleted here after the remote copy was written', async () => {
    stored = { ...stored!, booknotes: [{ ...local, updatedAt: 9, deletedAt: 9 }] };

    const result = await merge(source('gdrive', { booknotes: [local] }));

    expect(result.booknotes![0]!.deletedAt).toBe(9);
    expect(deps.setConfig).not.toHaveBeenCalled();
  });

  test('draws only the highlights the merge changed', async () => {
    const known = makeNote('known', 1, { type: 'annotation' });
    const incoming = makeNote('incoming', 2, { type: 'annotation' });
    stored = { ...stored!, booknotes: [known] };

    await merge(source('gdrive', { booknotes: [known, incoming, fromPeer] }));

    expect(view.addAnnotation.mock.calls.map(([note]) => note.id)).toEqual(['incoming']);
  });

  test('folds in the notes of every backend', async () => {
    const result = await merge(
      source('webdav', { booknotes: [makeNote('from-webdav', 2)] }),
      source('gdrive', { booknotes: [makeNote('from-gdrive', 3)] }),
    );

    expect(ids(result)).toEqual(['from-gdrive', 'from-webdav', 'local']);
    expect(deps.setConfig).toHaveBeenCalledTimes(1);
    expect(deps.persistConfig).toHaveBeenCalledTimes(1);
  });

  test('ignores a remote note without an anchor, which the store would drop anyway', async () => {
    const result = await merge(source('gdrive', { booknotes: [makeNote('bad', 2, { cfi: '' })] }));

    expect(result).toBe(stored);
    expect(deps.setConfig).not.toHaveBeenCalled();
  });

  // Closing keeps the book's config in memory for an instant reopen, so the
  // config being there does not mean the book is open.
  test.each([
    ['its view state is cleared', () => useReaderStore.getState().clearViewState(BOOK_KEY)],
    ['another book replaced it', () => useReaderStore.getState().setBookKeys(['h2-view2'])],
  ])('only merges into the pushed config when the book closed: %s', async (_name, close) => {
    const opened = stored!;
    const request = Promise.withResolvers<RemoteBookConfig>();
    const pending = merge({ kind: 'gdrive', engine: { readBookConfig: () => request.promise } });
    close();
    request.resolve(remote({ booknotes: [fromPeer] }));

    expect(ids(await pending)).toEqual(['from-peer', 'local']);
    expect(stored).toBe(opened);
    expect(deps.setConfig).not.toHaveBeenCalled();
    expect(deps.persistConfig).not.toHaveBeenCalled();
    expect(view.addAnnotation).not.toHaveBeenCalled();
  });

  test('still merges the notes when the closed book is gone from memory', async () => {
    const request = Promise.withResolvers<RemoteBookConfig>();
    const pending = merge({ kind: 'gdrive', engine: { readBookConfig: () => request.promise } });
    useReaderStore.getState().clearViewState(BOOK_KEY);
    stored = null;
    request.resolve(remote({ booknotes: [fromPeer] }));

    expect(ids(await pending)).toEqual(['from-peer', 'local']);
  });
});
