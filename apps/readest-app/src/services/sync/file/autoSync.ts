import type { EnvConfigType } from '@/services/environment';
import type { TranslationFunc } from '@/hooks/useTranslation';
import { useFileSyncStore } from '@/store/fileSyncStore';
import { runFileLibrarySyncPass } from './runLibrarySync';

/**
 * Automatic file-sync scheduling (fork feature): sync on launch, on a timer,
 * and on return to the foreground, so a device left open picks up what the
 * other device pushed without the user touching the library screen.
 */

export const DEFAULT_FILE_SYNC_ON_LAUNCH = true;
export const DEFAULT_FILE_SYNC_INTERVAL_MIN = 5;
/** Interval choices offered in Settings; 0 turns the timer off. */
export const FILE_SYNC_INTERVAL_OPTIONS_MIN = [0, 1, 2, 5, 10, 15, 30, 60] as const;
/** Returning to the app syncs only when the last automatic pass ended longer ago than this. */
export const FOREGROUND_SYNC_MIN_GAP_MS = 30_000;

type PassArgs = { envConfig: EnvConfigType; _: TranslationFunc };

let queuedPass: PassArgs | null = null;
let unsubscribeQueue: (() => void) | null = null;

const runQueuedPass = () => {
  unsubscribeQueue?.();
  unsubscribeQueue = null;
  const args = queuedPass;
  queuedPass = null;
  if (!args) return;
  // Another caller may have taken the lock between the release and now.
  void requestFileLibrarySync(args.envConfig, args._);
};

/**
 * Run a library sync pass now, or, when another pass holds the lock, run one
 * more pass right after it ends. `runFileLibrarySyncPass` drops a call that
 * finds the lock taken, which lost the changes that call was meant to carry.
 *
 * Any number of calls made while the lock is held collapse into ONE follow-up
 * pass (with the latest arguments). Returns the pass's promise, or null when
 * the call was queued.
 */
export const requestFileLibrarySync = (
  envConfig: EnvConfigType,
  _: TranslationFunc,
): Promise<unknown> | null => {
  // runFileLibrarySyncPass reaches beginSync without awaiting, so this check
  // and its lock attempt happen in the same tick: no other pass can slip in.
  if (useFileSyncStore.getState().activeKind === null) {
    return runFileLibrarySyncPass(envConfig, _).catch((e) => {
      console.warn('[cloudSync] library file sync pass failed', e);
      return null;
    });
  }
  queuedPass = { envConfig, _ };
  if (!unsubscribeQueue) {
    unsubscribeQueue = useFileSyncStore.subscribe((state) => {
      if (state.activeKind !== null) return;
      // Start outside the store's listener loop, so the follow-up pass taking
      // the lock does not interleave with other subscribers of this release.
      queueMicrotask(runQueuedPass);
    });
  }
  return null;
};

/** Test-only: forget a queued follow-up pass. */
export const resetQueuedFileLibrarySync = () => {
  unsubscribeQueue?.();
  unsubscribeQueue = null;
  queuedPass = null;
};

export interface AutoFileSyncConfig {
  /** A backend is active, the library is loaded, and this is the main window. */
  enabled: boolean;
  onLaunch: boolean;
  intervalMin: number;
}

export interface AutoFileSyncDeps {
  /** Run one pass; resolves when it ends (or was queued). */
  runSync: () => Promise<unknown> | null;
  /** Write any throttled local library save to disk now. */
  flushLocal: () => Promise<void>;
  isHidden: () => boolean;
  now?: () => number;
}

export interface AutoFileSyncScheduler {
  update: (config: AutoFileSyncConfig) => void;
  /** The page became visible or the window gained focus. */
  onForeground: () => void;
  /** The page became hidden. */
  onBackground: () => void;
  /** Stop the timer and go idle until the next {@link update}; launch never re-runs. */
  dispose: () => void;
}

/**
 * Decides WHEN to sync; {@link AutoFileSyncDeps.runSync} does the work. Kept
 * free of React so the timing rules can be tested with fake timers.
 */
export const createAutoFileSyncScheduler = (deps: AutoFileSyncDeps): AutoFileSyncScheduler => {
  const now = deps.now ?? Date.now;
  let config: AutoFileSyncConfig = { enabled: false, onLaunch: false, intervalMin: 0 };
  let launchHandled = false;
  let inFlight = false;
  let lastCompletedAt: number | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let timerMin = 0;

  const run = () => {
    if (inFlight) return;
    inFlight = true;
    let pending: Promise<unknown> | null;
    try {
      pending = deps.runSync();
    } catch (e) {
      console.warn('[cloudSync] auto file sync failed', e);
      pending = null;
    }
    void Promise.resolve(pending)
      .catch((e) => console.warn('[cloudSync] auto file sync failed', e))
      .finally(() => {
        inFlight = false;
        lastCompletedAt = now();
      });
  };

  const clearTimer = () => {
    if (timer !== null) clearInterval(timer);
    timer = null;
    timerMin = 0;
  };

  const tick = () => {
    if (!config.enabled || deps.isHidden()) return;
    run();
  };

  const syncTimer = () => {
    const wanted = config.enabled && config.intervalMin > 0 ? config.intervalMin : 0;
    if (wanted === timerMin) return;
    clearTimer();
    if (wanted > 0) {
      timer = setInterval(tick, wanted * 60_000);
      timerMin = wanted;
    }
  };

  return {
    update: (next) => {
      config = next;
      if (config.enabled && !launchHandled) {
        launchHandled = true;
        if (config.onLaunch) {
          run();
        } else {
          // Launch sync off: the window's first focus must not sync either, so
          // the foreground gap counts from now.
          lastCompletedAt = now();
        }
      }
      syncTimer();
    },
    onForeground: () => {
      if (!config.enabled) return;
      // Both switches off means the user syncs by hand.
      if (config.intervalMin <= 0 && !config.onLaunch) return;
      if (lastCompletedAt !== null && now() - lastCompletedAt <= FOREGROUND_SYNC_MIN_GAP_MS) return;
      run();
    },
    onBackground: () => {
      if (!config.enabled) return;
      deps.flushLocal().catch((e) => console.warn('[cloudSync] library flush failed', e));
    },
    dispose: () => {
      config = { ...config, enabled: false };
      clearTimer();
    },
  };
};
