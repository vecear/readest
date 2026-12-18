// @vitest-environment happy-dom
// Readest CCL: opening a book lays the display profile's layout over the
// global and per-book settings, and that layout stays out of the book config.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import type { BookConfig, ViewSettings } from '@/types/book';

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
vi.mock('@/services/environment', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/environment')>()),
  getInitializedAppService: () => ({ isMobileApp: mockIsMobileApp }),
}));
vi.mock('@/utils/misc', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/misc')>()),
  uniqueId: vi.fn(() => 'uid'),
}));
vi.mock('@/services/nav', () => ({
  updateToc: vi.fn(),
  isBookNavCacheCurrent: () => false,
  computeBookNav: vi.fn(async () => ({})),
  hydrateBookNav: vi.fn(),
}));
vi.mock('@/utils/book', () => ({
  formatTitle: vi.fn((t: string) => t),
  getMetadataHash: vi.fn(() => 'hash'),
  getPrimaryLanguage: vi.fn(() => 'en'),
}));
vi.mock('@/utils/path', () => ({ getBaseFilename: vi.fn((n: string) => n) }));
vi.mock('@/libs/document', () => ({ DocumentLoader: vi.fn() }));
vi.mock('@/services/opds/pseStream', () => ({
  isPseStreamFileName: () => false,
  openPseStreamBook: vi.fn(),
  parsePseStreamFileName: vi.fn(),
}));
vi.mock('@/services/rss/feedBookUrl', () => ({ isFeedBookUrl: () => false }));
vi.mock('@/services/rss/feedReader', () => ({ openFeedBookDoc: vi.fn() }));

let mockIsMobileApp = true;

import { useReaderStore } from '@/store/readerStore';
import { useBookDataStore } from '@/store/bookDataStore';
import { useLibraryStore } from '@/store/libraryStore';
import { useSettingsStore } from '@/store/settingsStore';
import { DocumentLoader } from '@/libs/document';
import { clearAppliedProfileLayout } from '@/utils/displayProfile';

const GLOBAL = {
  scrolled: false,
  animated: true,
  spreadMode: 'auto',
  maxColumnCount: 2,
  zoomLevel: 100,
} as ViewSettings;

const open = async (format: 'PDF' | 'EPUB', bookViewSettings: Partial<ViewSettings>) => {
  const book = { hash: 'b', format, title: 'Book' };
  vi.mocked(DocumentLoader).mockImplementation(function () {
    const bookDoc = {
      metadata: { title: 'Book' },
      rendition: { layout: format === 'PDF' ? 'pre-paginated' : 'reflowable' },
      sections: [{ id: 'a' }],
    };
    return { open: async () => ({ book: bookDoc, format }) };
  } as never);
  vi.mocked(useLibraryStore.getState().getBookByHash).mockReturnValue(book as never);
  const config = {
    viewSettings: { ...GLOBAL, ...bookViewSettings },
    updatedAt: 0,
  } as unknown as BookConfig;
  const appService = {
    loadBookContent: async () => ({ file: new File([], 'b') }),
    resolveNativeBookFilePath: async () => '/books/b',
    loadBookConfig: async () => config,
    loadBookNav: async () => null,
    saveBookNav: async () => {},
  };
  await useReaderStore
    .getState()
    .initViewState({ getAppService: async () => appService } as never, 'b', 'b-1', true);
  return useReaderStore.getState().getViewSettings('b-1')!;
};

const storedConfigViewSettings = () =>
  (useBookDataStore.getState().booksData as Record<string, { config: BookConfig }>)['b']!.config
    .viewSettings!;

describe('opening a book under a display profile', () => {
  beforeEach(() => {
    mockIsMobileApp = true;
    vi.stubGlobal('innerWidth', 412);
    vi.stubGlobal('innerHeight', 915);
    useBookDataStore.setState({ booksData: {} });
    useSettingsStore.setState({ settings: { globalViewSettings: GLOBAL } as never });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    clearAppliedProfileLayout('b-1');
  });

  test('the profile layout wins over the book and global settings, for its fields only', async () => {
    const viewSettings = await open('PDF', { scrolled: false, spreadMode: 'auto', zoomLevel: 140 });
    // compact / fixed default
    expect(viewSettings.scrolled).toBe(true);
    expect(viewSettings.spreadMode).toBe('none');
    // fields the profile does not set keep the book's and the global values
    expect(viewSettings.animated).toBe(true);
    expect(viewSettings.zoomLevel).toBe(140);
  });

  test('a remembered slot overrides the default', async () => {
    useSettingsStore.setState({
      settings: {
        globalViewSettings: GLOBAL,
        displayProfileLayouts: { compact: { fixed: { scrolled: false } } },
      } as never,
    });
    const viewSettings = await open('PDF', {});
    expect(viewSettings.scrolled).toBe(false);
    expect(viewSettings.spreadMode).toBe('none');
  });

  test('a reflowable book with nothing remembered keeps its own settings', async () => {
    const viewSettings = await open('EPUB', { scrolled: false, maxColumnCount: 1 });
    expect(viewSettings.scrolled).toBe(false);
    expect(viewSettings.maxColumnCount).toBe(1);
  });

  test('the desktop profile applies on a desktop app', async () => {
    mockIsMobileApp = false;
    vi.stubGlobal('innerWidth', 412);
    const viewSettings = await open('PDF', { scrolled: true, spreadMode: 'none', animated: true });
    expect(viewSettings.scrolled).toBe(false);
    expect(viewSettings.spreadMode).toBe('auto');
    expect(viewSettings.animated).toBe(false);
  });

  test('the profile layout does not reach the book config', async () => {
    const viewSettings = await open('PDF', { scrolled: false, spreadMode: 'none' });
    expect(viewSettings.scrolled).toBe(true);
    expect(storedConfigViewSettings().scrolled).toBe(false);

    // Any later view-settings write keeps the config's own values for them...
    useReaderStore.getState().setViewSettings('b-1', { ...viewSettings, zoomLevel: 150 });
    expect(storedConfigViewSettings().scrolled).toBe(false);
    expect(storedConfigViewSettings().spreadMode).toBe('none');
    expect(storedConfigViewSettings().zoomLevel).toBe(150);

    // ...but a value the reader changed goes in as before.
    useReaderStore.getState().setViewSettings('b-1', { ...viewSettings, spreadMode: 'auto' });
    expect(storedConfigViewSettings().spreadMode).toBe('auto');
  });
});
