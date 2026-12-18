import type { ViewSettings } from '@/types/book';
import type { EnvConfigType } from '@/services/environment';
import { useBookDataStore } from '@/store/bookDataStore';
import { useReaderStore } from '@/store/readerStore';
import { useSettingsStore } from '@/store/settingsStore';
import {
  PROFILE_LAYOUT_KEYS,
  ProfileLayout,
  getAppliedProfileLayout,
  getBookLayoutKind,
  pickProfileLayout,
  readDisplayProfile,
  resolveProfileLayout,
  setAppliedProfileLayout,
  withRememberedLayout,
} from '@/utils/displayProfile';

/**
 * Remember a layout choice the reader just made for the current display
 * profile and the book's kind, on this device (FORK_DISPLAY_PROFILES). Every
 * entry point that changes one of the remembered fields calls this before its
 * own global or per-book write, so that write saves the slot along with it.
 */
export const rememberProfileLayout = async (
  envConfig: EnvConfigType,
  bookKey: string,
  layout: ProfileLayout,
): Promise<void> => {
  const profile = readDisplayProfile();
  if (!profile) return;
  const bookData = useBookDataStore.getState().booksData[bookKey.split('-')[0]!];
  if (!bookData) return;
  const picked = pickProfileLayout(layout);
  if (Object.keys(picked).length === 0) return;
  const { settings, setSettings, saveSettings } = useSettingsStore.getState();
  const nextSettings = {
    ...settings,
    displayProfileLayouts: withRememberedLayout(
      settings.displayProfileLayouts,
      profile,
      getBookLayoutKind(bookData.isFixedLayout),
      picked,
    ),
  };
  setSettings(nextSettings);
  await saveSettings(envConfig, nextSettings);
};

/**
 * Put the current display profile's layout into an open book's view
 * settings once the screen has moved to another profile (folded, unfolded,
 * turned). Neither remembered nor saved to the global or per-book settings.
 * Returns the new view settings for the caller to hand to the renderer, or
 * null when nothing changed.
 */
export const applyProfileLayout = (bookKey: string): ViewSettings | null => {
  const profile = readDisplayProfile();
  const applied = getAppliedProfileLayout(bookKey);
  if (!profile || !applied || applied.profile === profile) return null;
  const { getViewSettings, setViewSettings } = useReaderStore.getState();
  const viewSettings = getViewSettings(bookKey);
  const bookData = useBookDataStore.getState().booksData[bookKey.split('-')[0]!];
  if (!viewSettings || !bookData) return null;

  const layout = resolveProfileLayout(
    useSettingsStore.getState().settings.displayProfileLayouts,
    profile,
    getBookLayoutKind(bookData.isFixedLayout),
  );
  const base = bookData.config?.viewSettings;
  const next: ViewSettings = { ...viewSettings };
  const fields = next as unknown as Record<string, unknown>;
  for (const key of PROFILE_LAYOUT_KEYS) {
    // A field the old profile set and the new one does not goes back to the book's own.
    const value =
      layout[key] !== undefined
        ? layout[key]
        : applied.layout[key] !== undefined
          ? base?.[key]
          : viewSettings[key];
    if (value !== undefined) fields[key] = value;
  }
  // Recorded first: the view-settings write keeps these values out of the book config.
  setAppliedProfileLayout(bookKey, profile, layout);
  if (PROFILE_LAYOUT_KEYS.every((key) => next[key] === viewSettings[key])) return null;
  setViewSettings(bookKey, next);
  return next;
};
