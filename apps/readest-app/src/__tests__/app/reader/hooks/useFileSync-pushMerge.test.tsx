// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useSyncExternalStore } from 'react';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { Book, BookConfig, BookNote } from '@/types/book';
import { buildRemotePayload, type RemoteBookConfig } from '@/services/sync/file/wire';
import { PUSH_MERGE_READ_TIMEOUT_MS } from '@/app/reader/hooks/pushMergeNotes';

/**
 * Two devices, one remote file. A push replaces the whole remote config, so it
 * has to fold in the notes another device wrote since this one last pulled.
 */

const h = vi.hoisted(() => {
  const book = { hash: 'h1', title: 'Book', format: 'PDF' } as Book;
  const state = {
    config: {} as BookConfig,
    remote: null as RemoteBookConfig | null,
    settings: {} as Record<string, unknown>,
    windowActiveChanged: (_isActive: boolean) => {},
  };
  const settingsListeners = new Set<() => void>();
  const data = {
    getConfig: () => state.config,
    setConfig: vi.fn((_key: string, partial: Partial<BookConfig>) => {
      state.config = { ...state.config, ...partial };
    }),
    getBookData: () => ({ book }),
    saveConfig: vi.fn(async () => {}),
  };
  const settingsStore = () => ({
    settings: state.settings,
    setSettings: (next: Record<string, unknown>) => {
      state.settings = next;
      settingsListeners.forEach((listener) => listener());
    },
    saveSettings: async () => {},
  });
  return {
    book,
    state,
    data,
    settingsStore,
    subscribeSettings: (listener: () => void) => {
      settingsListeners.add(listener);
      return () => settingsListeners.delete(listener);
    },
    env: {
      appService: {
        saveBookConfig: vi.fn(async (_book: Book, _config: BookConfig, _settings: unknown) => {}),
      },
      envConfig: {},
    },
    translate: (s: string) => s,
    readBookConfig: vi.fn(),
    pushBookConfig: vi.fn(),
  };
});

vi.mock('@/context/EnvContext', () => ({ useEnv: () => h.env }));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => h.translate }));
vi.mock('@/hooks/useQuotaStats', () => ({ useQuotaStats: () => ({ userProfilePlan: 'pro' }) }));
vi.mock('@/store/bookDataStore', () => ({
  useBookDataStore: (selector: (s: typeof h.data) => unknown) => selector(h.data),
}));
vi.mock('@/store/readerStore', () => {
  const state = {
    bookKeys: ['h1-view1'],
    getViewsById: () => [],
    getView: () => null,
    getViewState: () => ({ previewMode: false }),
    getViewSettings: () => null,
  };
  return {
    useReaderStore: Object.assign((selector: (s: typeof state) => unknown) => selector(state), {
      getState: () => state,
    }),
  };
});
vi.mock('@/store/readerProgressStore', () => ({
  useBookProgress: () => ({ location: 'here' }),
}));
// Reactive like the real store: the lastSyncedAt a push stamps re-renders the
// reader, which is when the hook notices the notes changed.
vi.mock('@/store/settingsStore', () => ({
  useSettingsStore: Object.assign(
    () => {
      useSyncExternalStore(h.subscribeSettings, () => h.state.settings);
      return h.settingsStore();
    },
    { getState: h.settingsStore },
  ),
}));
vi.mock('@/services/sync/file/providerRegistry', () => ({
  createFileSyncProvider: vi.fn(async () => ({})),
}));
vi.mock('@/services/sync/file/appLocalStore', () => ({ createAppLocalStore: () => ({}) }));
vi.mock('@/services/sync/file/runLibrarySync', () => ({ canBackendRun: () => true }));
vi.mock('@/services/sync/file/engine', () => ({
  FileSyncEngine: class {
    pushBookConfig = h.pushBookConfig;
    readBookConfig = h.readBookConfig;
    pushBookFile = async () => ({ uploaded: false });
    pushBookCover = async () => ({ uploaded: false });
  },
}));
vi.mock('@/app/reader/hooks/useWindowActiveChanged', () => ({
  useWindowActiveChanged: (callback: (isActive: boolean) => void) => {
    h.state.windowActiveChanged = callback;
  },
}));

import { useFileSync } from '@/app/reader/hooks/useFileSync';

const makeNote = (id: string, at: number): BookNote => ({
  id,
  type: 'textbox',
  cfi: `epubcfi(/6/${at * 2})`,
  note: id,
  createdAt: at,
  updatedAt: at,
});
const local = makeNote('local', 1);
const fromPhone = makeNote('from-phone', 2);
const ids = (config: { booknotes?: BookNote[] } | null) =>
  (config?.booknotes ?? []).map(({ id }) => id).sort();

const phoneAdds = (note: BookNote) => {
  h.state.remote = buildRemotePayload(
    h.book,
    { updatedAt: 50, location: 'phone', booknotes: [...h.state.remote!.booknotes, note] },
    'phone',
  );
};

const useStrategy = (strategy: string, extra: Record<string, unknown> = {}) => {
  h.state.settings = {
    webdav: { enabled: true, serverUrl: 'https://dav', deviceId: 'desktop', strategy, ...extra },
  };
};

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  useStrategy('silent');
  h.state.config = { updatedAt: 5, location: 'here', booknotes: [local] };
  h.state.remote = buildRemotePayload(h.book, h.state.config, 'desktop');
  h.readBookConfig.mockImplementation(async () => h.state.remote);
  h.pushBookConfig.mockImplementation(async (book: Book, config: BookConfig, id: string) => {
    h.state.remote = buildRemotePayload(book, config, id);
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const openBook = async () => {
  const { result } = renderHook(() => useFileSync('h1-view1'));
  await waitFor(() => expect(h.data.saveConfig).toHaveBeenCalledTimes(1));
  h.data.setConfig.mockClear();
  return result;
};

// One act per step: React applies state updates when an act ends, so a single
// long one would run every timer before the hook saw the first re-render.
const elapse = async (seconds: number) => {
  for (let i = 0; i < seconds; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
  }
};

describe('useFileSync folds remote notes into a push', () => {
  test('a push keeps the text box another device added since the last pull', async () => {
    const result = await openBook();
    phoneAdds(fromPhone);

    await act(async () => result.current.pushNow());

    expect(ids(h.state.remote)).toEqual(['from-phone', 'local']);
    expect(ids(h.state.config)).toEqual(['from-phone', 'local']);
    // The reader is on this device: its position wins, and adopting a note is
    // not reading, so the position keeps the time it was really reached.
    expect(h.state.remote!.config).toMatchObject({ location: 'here', updatedAt: 5 });
    expect(h.state.config).toMatchObject({ location: 'here', updatedAt: 5 });
    expect(h.env.appService.saveBookConfig).toHaveBeenCalledTimes(1);
    expect(ids(h.env.appService.saveBookConfig.mock.calls[0]![1])).toEqual(['from-phone', 'local']);
    expect(h.data.saveConfig).toHaveBeenCalledTimes(1);
  });

  test('a push with nothing new on the remote writes nothing locally', async () => {
    const result = await openBook();

    await act(async () => result.current.pushNow());

    expect(h.pushBookConfig).toHaveBeenCalledTimes(1);
    expect(h.data.setConfig).not.toHaveBeenCalled();
    expect(h.env.appService.saveBookConfig).not.toHaveBeenCalled();
  });

  test('a failed read holds the push back until a later one can read', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const result = await openBook();
    phoneAdds(fromPhone);
    h.readBookConfig.mockRejectedValueOnce(new Error('rate limited'));

    await act(async () => result.current.pushNow());

    expect(h.pushBookConfig).not.toHaveBeenCalled();
    expect(ids(h.state.remote)).toEqual(['from-phone', 'local']);
    expect(warn).toHaveBeenCalledTimes(1);

    await act(async () => result.current.pushNow());

    expect(h.pushBookConfig).toHaveBeenCalledTimes(1);
    expect(ids(h.state.remote)).toEqual(['from-phone', 'local']);
  });

  test('only the backend that could not be read is held back', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    h.state.settings = {
      ...h.state.settings,
      s3: { enabled: true, endpoint: 'https://s3', deviceId: 'desktop', strategy: 'silent' },
    };
    const result = await openBook();
    phoneAdds(fromPhone);
    // Backends are read in order: the first fails, the second answers.
    h.readBookConfig.mockRejectedValueOnce(new Error('rate limited'));

    await act(async () => result.current.pushNow());

    expect(h.pushBookConfig).toHaveBeenCalledTimes(1);
    expect(ids(h.pushBookConfig.mock.calls[0]![1])).toEqual(['from-phone', 'local']);
  });

  test('a read that never answers does not hang or push', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const result = await openBook();
    vi.useFakeTimers();
    h.readBookConfig.mockReturnValueOnce(new Promise(() => {}));
    const pushed = result.current.pushNow();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(PUSH_MERGE_READ_TIMEOUT_MS);
    });

    await pushed;
    expect(h.pushBookConfig).not.toHaveBeenCalled();
  });

  test.each([
    ['the window loses focus', () => h.state.windowActiveChanged(false)],
    ['the book is closed', () => cleanup()],
  ])('a push held back is tried again when %s', async (_name, trigger) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.useFakeTimers();
    renderHook(() => useFileSync('h1-view1'));
    await elapse(3);
    expect(h.data.saveConfig).toHaveBeenCalledTimes(1);
    // The push the open book schedules cannot read, and nothing retries it.
    h.readBookConfig.mockRejectedValueOnce(new Error('rate limited'));
    await elapse(20);
    expect(h.pushBookConfig).not.toHaveBeenCalled();

    await act(async () => {
      trigger();
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(h.pushBookConfig).toHaveBeenCalledTimes(1);
  });

  test('saves with the settings in force when the read answers', async () => {
    const result = await openBook();
    phoneAdds(fromPhone);
    const request = Promise.withResolvers<RemoteBookConfig | null>();
    h.readBookConfig.mockReturnValueOnce(request.promise);
    const pushed = result.current.pushNow();
    const changed = { ...h.state.settings, globalViewSettings: { defaultFontSize: 30 } };
    h.state.settings = changed;
    request.resolve(h.state.remote);

    await act(async () => pushed);

    expect(h.env.appService.saveBookConfig.mock.calls[0]![2]).toBe(changed);
  });

  // Two pushes: the one that folds the note in, then one more because the
  // lastSyncedAt it stamps re-renders the hook, whose booknote fingerprint sees
  // the new note and schedules a push. That one finds nothing new and stops.
  test('adopting a note settles after one follow-up push', async () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useFileSync('h1-view1'));
    await elapse(20);
    h.pushBookConfig.mockClear();
    phoneAdds(fromPhone);

    await act(async () => result.current.pushNow());
    expect(h.pushBookConfig).toHaveBeenCalledTimes(1);
    await elapse(6);
    expect(h.pushBookConfig).toHaveBeenCalledTimes(2);
    await elapse(60);

    expect(h.pushBookConfig).toHaveBeenCalledTimes(2);
    expect(h.env.appService.saveBookConfig).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['send', {}, 1],
    ['silent', { syncNotes: false }, 1],
    ['receive', {}, 0],
  ])('strategy %s with %o does not read before the push', async (strategy, extra, pushes) => {
    useStrategy(strategy, extra);
    const { result } = renderHook(() => useFileSync('h1-view1'));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    h.readBookConfig.mockClear();
    h.pushBookConfig.mockClear();

    await act(async () => result.current.pushNow());

    expect(h.readBookConfig).not.toHaveBeenCalled();
    expect(h.pushBookConfig).toHaveBeenCalledTimes(pushes);
  });
});
