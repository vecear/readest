// @vitest-environment happy-dom
import { describe, expect, test, vi } from 'vitest';

import type { Book, BookConfig, BookNote } from '@/types/book';
import { FileSyncEngine } from '@/services/sync/file/engine';
import type { FileSyncProvider } from '@/services/sync/file/provider';
import type { LocalStore } from '@/services/sync/file/localStore';
import { buildRemotePayload, type RemoteLibraryIndex } from '@/services/sync/file/wire';

/**
 * The library sync writes the whole merged config back to disk. The reader can
 * save a note while the remote read is in flight, so the local side of the
 * merge has to be loaded after that read, not before it.
 */

const makeBook = (overrides: Partial<Book> = {}): Book => ({
  hash: 'h1',
  format: 'PDF',
  title: 'Book',
  sourceTitle: 'Book',
  author: 'A',
  createdAt: 1,
  updatedAt: 1,
  ...overrides,
});

const makeNote = (id: string, at: number): BookNote => ({
  id,
  type: 'textbox',
  cfi: `epubcfi(/6/${at * 2})`,
  note: id,
  createdAt: at,
  updatedAt: at,
});

const original = makeNote('original', 1);
const fromPeer = makeNote('from-peer', 2);
const savedMeanwhile = makeNote('saved-meanwhile', 3);

const ids = (config: { booknotes?: BookNote[] }) =>
  (config.booknotes ?? []).map((note) => note.id).sort();

const setup = (localBook: Book, remoteBook: Book) => {
  let onDisk: BookConfig = { updatedAt: 1, location: 'here', booknotes: [original] };
  const request = Promise.withResolvers<string | null>();
  const requested = Promise.withResolvers<void>();
  const writes: { path: string; body: string }[] = [];
  const index: RemoteLibraryIndex = { schemaVersion: 1, books: [remoteBook], updatedAt: 1 };
  const provider: FileSyncProvider = {
    rootPath: '/',
    readText: async (path) => {
      if (path.endsWith('/library.json')) return JSON.stringify(index);
      if (!path.endsWith('/config.json')) return null;
      requested.resolve();
      return request.promise;
    },
    readBinary: async () => null,
    head: async () => null,
    list: async () => [],
    writeText: async (path, body) => {
      writes.push({ path, body });
    },
    writeBinary: async () => {},
    ensureDir: async () => {},
    deleteDir: async () => {},
  };
  const saveBookConfig = vi.fn(async (_book: Book, config: BookConfig) => {
    onDisk = config;
  });
  const store: LocalStore = {
    loadConfig: async () => onDisk,
    saveBookConfig,
    loadBookFile: async () => null,
    resolveLocalBookPath: async () => null,
    saveBookFile: async () => {},
    prepareLocalBookPath: async () => '/local/dst',
    loadBookCover: async () => null,
    saveBookCover: async () => {},
    addBookToLibrary: async () => {},
    updateBookMetadata: async () => {},
    deleteBookLocally: async () => {},
    markBooksUploaded: async () => {},
  };
  const run = async () => {
    const sync = new FileSyncEngine(provider, store).syncLibrary([localBook], {
      strategy: 'silent',
      syncBooks: false,
      deviceId: 'this-device',
    });
    await requested.promise;
    // The reader saves a text box and a page turn while the request is out.
    onDisk = { updatedAt: 3, location: 'turned', booknotes: [original, savedMeanwhile] };
    request.resolve(
      JSON.stringify(
        buildRemotePayload(
          remoteBook,
          { updatedAt: 2, location: 'peer', booknotes: [original, fromPeer] },
          'peer',
        ),
      ),
    );
    return sync;
  };
  return { run, saveBookConfig, writes, disk: () => onDisk };
};

describe('library sync keeps what the reader saves during the remote read', () => {
  test('a config pulled for a remote-newer book', async () => {
    const { run, saveBookConfig, disk } = setup(makeBook(), makeBook({ updatedAt: 9 }));

    const result = await run();

    expect(saveBookConfig).toHaveBeenCalledTimes(1);
    expect(ids(disk())).toEqual(['from-peer', 'original', 'saved-meanwhile']);
    expect(disk().location).toBe('turned');
    expect(result.configsDownloaded).toBe(1);
  });

  test('a config pull-merged before the push of a locally newer book', async () => {
    const { run, saveBookConfig, writes, disk } = setup(makeBook({ updatedAt: 9 }), makeBook());

    const result = await run();

    const everything = ['from-peer', 'original', 'saved-meanwhile'];
    expect(saveBookConfig).toHaveBeenCalledTimes(1);
    expect(ids(disk())).toEqual(everything);
    const pushed = writes.filter(({ path }) => path.endsWith('/config.json'));
    expect(pushed).toHaveLength(1);
    expect(ids(JSON.parse(pushed[0]!.body))).toEqual(everything);
    expect(result.configsUploaded).toBe(1);
  });
});
