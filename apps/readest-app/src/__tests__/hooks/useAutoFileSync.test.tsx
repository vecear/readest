// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';

const routing = vi.hoisted(() => ({
  backends: [] as string[],
  isMain: true,
  isDesktopApp: true,
}));

const runFileLibrarySyncPass = vi.hoisted(() => vi.fn(async (): Promise<unknown> => null));
const flushPendingLibrarySave = vi.hoisted(() => vi.fn(async () => {}));

vi.mock('@/context/EnvContext', () => ({
  useEnv: () => ({ envConfig: {}, appService: { isDesktopApp: routing.isDesktopApp } }),
}));
vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (text: string) => text,
}));
vi.mock('@/hooks/useQuotaStats', () => ({
  useQuotaStats: () => ({ userProfilePlan: 'free' }),
}));
vi.mock('@/services/sync/cloudSyncProvider', () => ({
  getActiveFileSyncBackends: () => routing.backends,
}));
vi.mock('@/services/sync/file/runLibrarySync', () => ({
  runFileLibrarySyncPass,
}));
vi.mock('@/store/bookDataStore', () => ({
  flushPendingLibrarySave,
}));
vi.mock('@/utils/window', () => ({
  isMainAppWindow: () => routing.isMain,
}));

const { useAutoFileSync } = await import('@/hooks/useAutoFileSync');
const { resetQueuedFileLibrarySync } = await import('@/services/sync/file/autoSync');
const { useLibraryStore } = await import('@/store/libraryStore');
const { useSettingsStore } = await import('@/store/settingsStore');
const { useFileSyncStore } = await import('@/store/fileSyncStore');

const setSettings = (patch: Record<string, unknown>) =>
  useSettingsStore.setState({ settings: { ...patch } as never });

const setVisibility = (state: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  routing.backends = ['gdrive'];
  routing.isMain = true;
  routing.isDesktopApp = true;
  resetQueuedFileLibrarySync();
  useFileSyncStore.setState({ activeKind: null, byKind: {} });
  useLibraryStore.setState({ library: [], libraryLoaded: true });
  setSettings({});
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('useAutoFileSync', () => {
  it('syncs at launch by default (old settings without the new fields)', () => {
    renderHook(() => useAutoFileSync());
    expect(runFileLibrarySyncPass).toHaveBeenCalledTimes(1);
  });

  it('does not sync at launch when sync on launch is off', async () => {
    setSettings({ fileSyncOnLaunch: false, fileSyncIntervalMin: 5 });
    renderHook(() => useAutoFileSync());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4 * 60_000);
    });
    expect(runFileLibrarySyncPass).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(runFileLibrarySyncPass).toHaveBeenCalledTimes(1);
  });

  it('waits for the library to load before the launch sync', () => {
    useLibraryStore.setState({ library: [], libraryLoaded: false });
    renderHook(() => useAutoFileSync());
    expect(runFileLibrarySyncPass).not.toHaveBeenCalled();
    act(() => {
      useLibraryStore.setState({ library: [], libraryLoaded: true });
    });
    expect(runFileLibrarySyncPass).toHaveBeenCalledTimes(1);
  });

  it('does nothing without an active file-sync backend', async () => {
    routing.backends = [];
    setSettings({ fileSyncIntervalMin: 1 });
    renderHook(() => useAutoFileSync());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10 * 60_000);
    });
    setVisibility('hidden');
    expect(runFileLibrarySyncPass).not.toHaveBeenCalled();
    expect(flushPendingLibrarySave).not.toHaveBeenCalled();
  });

  it('does nothing in a window other than the main one', async () => {
    routing.isMain = false;
    setSettings({ fileSyncIntervalMin: 1 });
    renderHook(() => useAutoFileSync());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10 * 60_000);
    });
    expect(runFileLibrarySyncPass).not.toHaveBeenCalled();
  });

  it('picks up an interval change from settings', async () => {
    setSettings({ fileSyncOnLaunch: false, fileSyncIntervalMin: 0 });
    renderHook(() => useAutoFileSync());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60_000);
    });
    expect(runFileLibrarySyncPass).not.toHaveBeenCalled();

    act(() => setSettings({ fileSyncOnLaunch: false, fileSyncIntervalMin: 2 }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2 * 60_000);
    });
    expect(runFileLibrarySyncPass).toHaveBeenCalledTimes(1);
  });

  it('flushes the library save on hidden and syncs on return after 30 s', async () => {
    renderHook(() => useAutoFileSync());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(runFileLibrarySyncPass).toHaveBeenCalledTimes(1);

    act(() => setVisibility('hidden'));
    expect(flushPendingLibrarySave).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(31_000);
    });
    act(() => setVisibility('visible'));
    expect(runFileLibrarySyncPass).toHaveBeenCalledTimes(2);
  });

  it('syncs on desktop window focus after the gap', async () => {
    renderHook(() => useAutoFileSync());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(31_000);
    });
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(runFileLibrarySyncPass).toHaveBeenCalledTimes(2);
  });

  it('runs the launch sync after a busy pass ends instead of dropping it', async () => {
    useFileSyncStore.getState().beginSync('gdrive', 'Syncing…');
    renderHook(() => useAutoFileSync());
    expect(runFileLibrarySyncPass).not.toHaveBeenCalled();
    await act(async () => {
      useFileSyncStore.getState().endSync('gdrive');
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(runFileLibrarySyncPass).toHaveBeenCalledTimes(1);
  });
});
