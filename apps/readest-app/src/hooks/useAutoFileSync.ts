import { useEffect, useRef, useState } from 'react';
import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import { useQuotaStats } from '@/hooks/useQuotaStats';
import { useSettingsStore } from '@/store/settingsStore';
import { useLibraryStore } from '@/store/libraryStore';
import { flushPendingLibrarySave } from '@/store/bookDataStore';
import { getActiveFileSyncBackends } from '@/services/sync/cloudSyncProvider';
import {
  createAutoFileSyncScheduler,
  DEFAULT_FILE_SYNC_INTERVAL_MIN,
  DEFAULT_FILE_SYNC_ON_LAUNCH,
  requestFileLibrarySync,
  type AutoFileSyncScheduler,
} from '@/services/sync/file/autoSync';
import { isMainAppWindow } from '@/utils/window';

/**
 * App-wide automatic file sync (sync on launch, every N minutes, and on return
 * to the app). Mounted once at the app root, so it keeps running while a book
 * is open on Android, where the library screen and its `useLibraryFileSync`
 * are unmounted. Only the main window runs it: a desktop reader window shares
 * the same library and would only repeat the main window's passes.
 *
 * The passes are silent: progress shows in the sync rows, errors go to the
 * log and the per-backend error state, as with the library auto-sync. Open
 * books keep their own 5-second push in `useFileSync`; this never sends them
 * `push-file-sync`, which would forget which notes were already pushed.
 */
export const useAutoFileSync = () => {
  const _ = useTranslation();
  const { envConfig, appService } = useEnv();
  const settings = useSettingsStore((s) => s.settings);
  const onLaunch = useSettingsStore(
    (s) => s.settings?.fileSyncOnLaunch ?? DEFAULT_FILE_SYNC_ON_LAUNCH,
  );
  const intervalMin = useSettingsStore(
    (s) => s.settings?.fileSyncIntervalMin ?? DEFAULT_FILE_SYNC_INTERVAL_MIN,
  );
  const libraryLoaded = useLibraryStore((s) => s.libraryLoaded);
  const { userProfilePlan } = useQuotaStats();
  const [isMainWindow] = useState(isMainAppWindow);
  const isDesktopApp = !!appService?.isDesktopApp;

  const hasBackends = getActiveFileSyncBackends(settings, userProfilePlan ?? 'free').length > 0;
  const enabled = isMainWindow && hasBackends && libraryLoaded;

  // Latest values for the long-lived listeners, which are installed once.
  const passRef = useRef<() => Promise<unknown> | null>(() => null);
  passRef.current = () => requestFileLibrarySync(envConfig, _);
  const isDesktopRef = useRef(isDesktopApp);
  isDesktopRef.current = isDesktopApp;

  const [scheduler] = useState<AutoFileSyncScheduler>(() =>
    createAutoFileSyncScheduler({
      runSync: () => passRef.current(),
      flushLocal: flushPendingLibrarySave,
      isHidden: () => document.visibilityState === 'hidden',
    }),
  );

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') scheduler.onBackground();
      else scheduler.onForeground();
    };
    // Desktop windows stay visible while behind another app; focus is the
    // signal that the user came back.
    const onFocus = () => {
      if (isDesktopRef.current) scheduler.onForeground();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onFocus);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onFocus);
    };
  }, [scheduler]);

  useEffect(() => () => scheduler.dispose(), [scheduler]);

  useEffect(() => {
    scheduler.update({ enabled, onLaunch, intervalMin });
  }, [scheduler, enabled, onLaunch, intervalMin]);
};
