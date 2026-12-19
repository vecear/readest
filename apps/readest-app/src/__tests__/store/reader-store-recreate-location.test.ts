// @vitest-environment node
// Readest CCL (FORK_KEEP_POSITION_ON_RECREATE): rebuilding the viewer reopens
// at the position on screen, not at the one last written to disk.
import { beforeEach, describe, expect, test, vi } from 'vitest';

import type { BookData } from '@/store/bookDataStore';

vi.mock('@/store/bookDataStore', async () => {
  const { create } = await import('zustand');
  return { useBookDataStore: create(() => ({ booksData: {} })) };
});
vi.mock('@/store/settingsStore', () => {
  const { create } = require('zustand');
  return { useSettingsStore: create(() => ({ settings: {} })) };
});
vi.mock('@/store/libraryStore', () => {
  const { create } = require('zustand');
  return { useLibraryStore: create(() => ({ library: [], getBookByHash: vi.fn() })) };
});
vi.mock('@/utils/misc', () => ({ uniqueId: vi.fn(() => 'uid') }));
vi.mock('@/services/nav', () => ({ updateToc: vi.fn() }));
vi.mock('@/utils/book', () => ({
  formatTitle: vi.fn((t: string) => t),
  getMetadataHash: vi.fn(() => 'hash'),
  getPrimaryLanguage: vi.fn(() => 'zh'),
}));
vi.mock('@/utils/path', () => ({ getBaseFilename: vi.fn((n: string) => n) }));
vi.mock('@/services/constants', () => ({ SUPPORTED_LANGNAMES: {} }));
vi.mock('@/libs/document', () => ({ DocumentLoader: vi.fn() }));
vi.mock('@/services/opds/pseStream', () => ({
  isPseStreamFileName: () => false,
  openPseStreamBook: vi.fn(),
  parsePseStreamFileName: vi.fn(),
}));
vi.mock('@/services/rss/feedBookUrl', () => ({ isFeedBookUrl: () => false }));
vi.mock('@/services/rss/feedReader', () => ({ openFeedBookDoc: vi.fn() }));

import { useReaderStore } from '@/store/readerStore';
import { useBookDataStore } from '@/store/bookDataStore';
import { useLibraryStore } from '@/store/libraryStore';
import { DocumentLoader } from '@/libs/document';

const book = { hash: 'b', format: 'MOBI', title: 'Vertical' };
// What is on disk: the position written before the latest page turns.
const SAVED = 'epubcfi(/6/28!/4/2/1:0)';
const ON_SCREEN = 'epubcfi(/6/28!/4/40/1:12)';

const envConfig = {
  getAppService: async () => ({
    loadBookContent: async () => ({ file: new File([], 'vertical.mobi') }),
    resolveNativeBookFilePath: async () => null,
    loadBookConfig: async () => ({ viewSettings: {}, location: SAVED, updatedAt: 0 }),
  }),
} as never;

type LoadedBookData = BookData & { config: NonNullable<BookData['config']> };
const bookData = () =>
  (useBookDataStore.getState().booksData as Record<string, LoadedBookData>)['b']!;

const openAndRead = async () => {
  vi.mocked(DocumentLoader).mockImplementation(function () {
    const bookDoc = { metadata: { title: 'Vertical' }, sections: [], toc: [] };
    return { open: async () => ({ book: bookDoc, format: 'MOBI' }) };
  } as never);
  vi.mocked(useLibraryStore.getState().getBookByHash).mockReturnValue(book as never);
  await useReaderStore.getState().initViewState(envConfig, 'b', 'b-1');
  expect(bookData().config.location).toBe(SAVED);
  // Page turns commit the new position to the in-memory config only.
  useBookDataStore.setState({
    booksData: { b: { ...bookData(), config: { ...bookData().config, location: ON_SCREEN } } },
  });
};

// The reload lands when bookData is replaced by a fresh object.
const recreate = async () => {
  const before = bookData();
  useReaderStore.getState().recreateViewer(envConfig, 'b-1');
  await vi.waitFor(() => expect(bookData()).not.toBe(before));
};

describe('recreateViewer keeps the position on screen', () => {
  beforeEach(() => {
    useBookDataStore.setState({ booksData: {} });
    useReaderStore.setState({ viewStates: {} });
  });

  test('reopens at the in-memory position, not the saved one', async () => {
    await openAndRead();
    await recreate();
    expect(bookData().config.location).toBe(ON_SCREEN);
  });

  // A rebuild lands on the page holding the position, which starts a little
  // earlier in another layout. Rebuilding again from there (switching back and
  // forth between writing modes) must not creep back a page each time.
  test('a rebuild that has not been read past reopens at the earlier rebuild position', async () => {
    await openAndRead();
    await recreate();
    const landed = 'epubcfi(/6/28!/4,/30/1:0,/40/1:200)';
    useBookDataStore.setState({
      booksData: { b: { ...bookData(), config: { ...bookData().config, location: landed } } },
    });
    await recreate();
    expect(bookData().config.location).toBe(ON_SCREEN);
  });

  test('a rebuild after reading on reopens at the new position', async () => {
    await openAndRead();
    await recreate();
    const readOn = 'epubcfi(/6/28!/4,/60/1:0,/70/1:200)';
    useBookDataStore.setState({
      booksData: { b: { ...bookData(), config: { ...bookData().config, location: readOn } } },
    });
    await recreate();
    expect(bookData().config.location).toBe(readOn);
  });

  test('a deep-link preview reopens at the saved position', async () => {
    await openAndRead();
    useReaderStore.getState().setPreviewMode('b-1', true);
    await recreate();
    expect(bookData().config.location).toBe(SAVED);
  });
});
