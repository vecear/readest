import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const runFileLibrarySyncPass = vi.hoisted(() => vi.fn(async (): Promise<unknown> => null));

vi.mock('@/services/sync/file/runLibrarySync', () => ({
  runFileLibrarySyncPass,
}));

const {
  createAutoFileSyncScheduler,
  requestFileLibrarySync,
  resetQueuedFileLibrarySync,
  FOREGROUND_SYNC_MIN_GAP_MS,
} = await import('@/services/sync/file/autoSync');
const { useFileSyncStore } = await import('@/store/fileSyncStore');

const MIN = 60_000;

const setup = () => {
  let hidden = false;
  const runSync = vi.fn(async () => {});
  const flushLocal = vi.fn(async () => {});
  const scheduler = createAutoFileSyncScheduler({
    runSync,
    flushLocal,
    isHidden: () => hidden,
  });
  return {
    scheduler,
    runSync,
    flushLocal,
    setHidden: (value: boolean) => {
      hidden = value;
    },
  };
};

/** Let the scheduler's pass promise settle. */
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-11T00:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('createAutoFileSyncScheduler', () => {
  it('syncs immediately at launch when sync on launch is on', () => {
    const { scheduler, runSync } = setup();
    scheduler.update({ enabled: true, onLaunch: true, intervalMin: 0 });
    expect(runSync).toHaveBeenCalledTimes(1);
  });

  it('does not sync at launch when sync on launch is off', async () => {
    const { scheduler, runSync } = setup();
    scheduler.update({ enabled: true, onLaunch: false, intervalMin: 5 });
    await vi.advanceTimersByTimeAsync(4 * MIN);
    expect(runSync).not.toHaveBeenCalled();
  });

  it('waits until enabled before the launch sync, and runs it once', () => {
    const { scheduler, runSync } = setup();
    scheduler.update({ enabled: false, onLaunch: true, intervalMin: 5 });
    expect(runSync).not.toHaveBeenCalled();
    scheduler.update({ enabled: true, onLaunch: true, intervalMin: 5 });
    scheduler.update({ enabled: true, onLaunch: true, intervalMin: 10 });
    expect(runSync).toHaveBeenCalledTimes(1);
  });

  it('syncs on every interval tick', async () => {
    const { scheduler, runSync } = setup();
    scheduler.update({ enabled: true, onLaunch: false, intervalMin: 5 });
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(runSync).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(runSync).toHaveBeenCalledTimes(2);
  });

  it('runs no timer when the interval is 0', async () => {
    const { scheduler, runSync } = setup();
    scheduler.update({ enabled: true, onLaunch: false, intervalMin: 0 });
    await vi.advanceTimersByTimeAsync(120 * MIN);
    expect(runSync).not.toHaveBeenCalled();
  });

  it('applies a changed interval right away', async () => {
    const { scheduler, runSync } = setup();
    scheduler.update({ enabled: true, onLaunch: false, intervalMin: 30 });
    await vi.advanceTimersByTimeAsync(2 * MIN);
    scheduler.update({ enabled: true, onLaunch: false, intervalMin: 1 });
    await vi.advanceTimersByTimeAsync(1 * MIN);
    expect(runSync).toHaveBeenCalledTimes(1);
    scheduler.update({ enabled: true, onLaunch: false, intervalMin: 0 });
    await vi.advanceTimersByTimeAsync(60 * MIN);
    expect(runSync).toHaveBeenCalledTimes(1);
  });

  it('skips a tick while the page is hidden', async () => {
    const { scheduler, runSync, setHidden } = setup();
    scheduler.update({ enabled: true, onLaunch: false, intervalMin: 1 });
    setHidden(true);
    await vi.advanceTimersByTimeAsync(3 * MIN);
    expect(runSync).not.toHaveBeenCalled();
    setHidden(false);
    await vi.advanceTimersByTimeAsync(1 * MIN);
    expect(runSync).toHaveBeenCalledTimes(1);
  });

  it('syncs on return to the app only after the 30-second gap', async () => {
    const { scheduler, runSync } = setup();
    scheduler.update({ enabled: true, onLaunch: true, intervalMin: 0 });
    await settle();
    expect(runSync).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(FOREGROUND_SYNC_MIN_GAP_MS - 1_000);
    scheduler.onForeground();
    expect(runSync).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(2_000);
    scheduler.onForeground();
    expect(runSync).toHaveBeenCalledTimes(2);
  });

  it('counts the foreground gap from launch when sync on launch is off', async () => {
    const { scheduler, runSync } = setup();
    scheduler.update({ enabled: true, onLaunch: false, intervalMin: 5 });
    scheduler.onForeground();
    expect(runSync).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(FOREGROUND_SYNC_MIN_GAP_MS + 1_000);
    scheduler.onForeground();
    expect(runSync).toHaveBeenCalledTimes(1);
  });

  it('does not sync on return when both launch sync and the timer are off', async () => {
    const { scheduler, runSync } = setup();
    scheduler.update({ enabled: true, onLaunch: false, intervalMin: 0 });
    await vi.advanceTimersByTimeAsync(10 * MIN);
    scheduler.onForeground();
    expect(runSync).not.toHaveBeenCalled();
  });

  it('does not start a second pass while one is running', () => {
    const { scheduler, runSync } = setup();
    runSync.mockImplementation(() => new Promise(() => {}));
    scheduler.update({ enabled: true, onLaunch: true, intervalMin: 0 });
    vi.advanceTimersByTime(FOREGROUND_SYNC_MIN_GAP_MS * 2);
    scheduler.onForeground();
    expect(runSync).toHaveBeenCalledTimes(1);
  });

  it('flushes the throttled library save when the page goes hidden', () => {
    const { scheduler, flushLocal } = setup();
    scheduler.update({ enabled: true, onLaunch: false, intervalMin: 5 });
    scheduler.onBackground();
    expect(flushLocal).toHaveBeenCalledTimes(1);
  });

  it('does nothing while disabled (no backend, library not loaded, not the main window)', async () => {
    const { scheduler, runSync, flushLocal } = setup();
    scheduler.update({ enabled: false, onLaunch: true, intervalMin: 1 });
    await vi.advanceTimersByTimeAsync(10 * MIN);
    scheduler.onForeground();
    scheduler.onBackground();
    expect(runSync).not.toHaveBeenCalled();
    expect(flushLocal).not.toHaveBeenCalled();
  });

  it('logs a failed pass instead of swallowing it, and keeps scheduling', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { scheduler, runSync } = setup();
    runSync.mockRejectedValueOnce(new Error('AUTH_FAILED'));
    scheduler.update({ enabled: true, onLaunch: true, intervalMin: 1 });
    await settle();
    expect(warn).toHaveBeenCalledWith('[cloudSync] auto file sync failed', expect.any(Error));
    await vi.advanceTimersByTimeAsync(1 * MIN);
    expect(runSync).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  it('stops the timer on dispose and resumes on the next update without a second launch sync', async () => {
    const { scheduler, runSync } = setup();
    scheduler.update({ enabled: true, onLaunch: true, intervalMin: 1 });
    await settle();
    scheduler.dispose();
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(runSync).toHaveBeenCalledTimes(1);
    scheduler.update({ enabled: true, onLaunch: true, intervalMin: 1 });
    expect(runSync).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1 * MIN);
    expect(runSync).toHaveBeenCalledTimes(2);
  });
});

describe('requestFileLibrarySync', () => {
  const env = {} as never;
  const _ = ((s: string) => s) as never;

  beforeEach(() => {
    runFileLibrarySyncPass.mockClear();
    resetQueuedFileLibrarySync();
    useFileSyncStore.setState({ activeKind: null, byKind: {} });
  });

  it('runs the pass right away when the lock is free', () => {
    const result = requestFileLibrarySync(env, _);
    expect(result).not.toBeNull();
    expect(runFileLibrarySyncPass).toHaveBeenCalledTimes(1);
  });

  it('queues ONE follow-up pass while another holds the lock, and runs it on release', async () => {
    useFileSyncStore.getState().beginSync('gdrive', 'Syncing…');

    expect(requestFileLibrarySync(env, _)).toBeNull();
    expect(requestFileLibrarySync(env, _)).toBeNull();
    expect(runFileLibrarySyncPass).not.toHaveBeenCalled();

    useFileSyncStore.getState().endSync('gdrive');
    await settle();
    expect(runFileLibrarySyncPass).toHaveBeenCalledTimes(1);

    // Nothing else is queued: later lock cycles run no extra pass.
    useFileSyncStore.getState().beginSync('gdrive', 'Syncing…');
    useFileSyncStore.getState().endSync('gdrive');
    await settle();
    expect(runFileLibrarySyncPass).toHaveBeenCalledTimes(1);
  });

  it('waits again when the lock is retaken before the follow-up starts', async () => {
    useFileSyncStore.getState().beginSync('gdrive', 'Syncing…');
    requestFileLibrarySync(env, _);

    useFileSyncStore.getState().endSync('gdrive');
    useFileSyncStore.getState().beginSync('webdav', 'Syncing…');
    await settle();
    expect(runFileLibrarySyncPass).not.toHaveBeenCalled();

    useFileSyncStore.getState().endSync('webdav');
    await settle();
    expect(runFileLibrarySyncPass).toHaveBeenCalledTimes(1);
  });

  it('logs a rejected pass instead of throwing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    runFileLibrarySyncPass.mockRejectedValueOnce(new Error('boom'));
    await expect(requestFileLibrarySync(env, _)).resolves.toBeNull();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
