import type { EnvConfigType } from '@/services/environment';
import type { SystemSettings } from '@/types/settings';
import type { ThemeMode } from '@/styles/themes';
import { useSettingsStore } from '@/store/settingsStore';
import { useThemeStore } from '@/store/themeStore';
import {
  getDefaultShortcuts,
  isShortcutCustomized,
  loadShortcuts,
  saveShortcuts,
  type ShortcutAction,
} from '@/helpers/shortcuts';
import { isValidThemeMode } from '@/utils/ambientLight';
import { mergeRestoredSettings, sanitizeSettingsForBackup } from '@/services/backupService';
import type { FileSyncProvider } from './provider';
import type { SyncStrategy } from './engine';
import { ancestorsOf, buildSettingsPath } from './layout';
import { canonicalJson } from './canonicalJson';

/**
 * App settings over file sync (`Readest/settings.json`), for this fork, where
 * the Readest account (and with it the settings replica) is turned off.
 *
 * The whole file is one last-writer-wins value: the side whose syncable
 * settings changed last wins, compared by `updatedAt`. What syncs is the
 * settings backup's snapshot (`sanitizeSettingsForBackup`, which already
 * drops device paths, device ids, sync cursors and credentials) minus
 * {@link FILE_SYNC_SETTINGS_EXCLUDED_PATHS}, with any credential-like key
 * swept out as well. Applying a remote file reuses the backup restore merge
 * (`mergeRestoredSettings`), so every excluded value keeps this device's copy.
 *
 * The theme and the custom shortcuts live in localStorage rather than in the
 * settings, so they travel beside them as {@link LocalPrefs} and take part in
 * the same last-writer-wins value.
 */

/**
 * Preferences kept in localStorage that sync with the settings. The library
 * pair is null while the library follows the reader's theme. `shortcuts`
 * holds only the customized bindings, as `customShortcuts` stores them.
 */
export interface LocalPrefs {
  themeMode: ThemeMode;
  themeColor: string;
  libraryThemeMode: ThemeMode | null;
  libraryThemeColor: string | null;
  shortcuts: Record<string, string[]>;
}

export interface RemoteSettingsFile {
  schemaVersion: 1;
  /** When the syncable settings last changed on the device that wrote this. */
  updatedAt: number;
  settings: Partial<SystemSettings>;
  /** Absent in files written before these preferences synced. */
  local?: LocalPrefs;
}

/**
 * Dot-paths that never travel, on top of the backup blacklist and the backup's
 * credential list.
 */
export const FILE_SYNC_SETTINGS_EXCLUDED_PATHS = [
  // Sync and integration setup: each device connects its own backends and
  // accounts, and their slices hold logins and per-device state.
  'readestCloud',
  'webdav',
  'googleDrive',
  's3',
  'onedrive',
  'icloud',
  'syncCategories',
  'keepLogin',
  'kosync',
  'bookorbit',
  'grimmory',
  'readwise',
  'hardcover',
  'pagebound',
  'notion',
  'obsidian',
  // App lock: a PIN set on one device must not lock another.
  'pinCodeEnabled',
  'pinCodeHash',
  'pinCodeSalt',
  'biometricUnlockEnabled',
  // Device and window state.
  'alwaysOnTop',
  'savedBookCoverForLockScreen',
  'webSources',
  'coverSearchEngines',
  'autoCheckUpdates',
  'updateChannel',
  // Page-turn gestures differ by device: phones default to swipe only and a
  // desktop ignores both, so a desktop's values must not reach a phone.
  'globalViewSettings.disableClick',
  'globalViewSettings.disableSwipe',
  // Whether settings apply to all books or to the open one by default. Each
  // device migrates this fork default itself and no UI changes the global
  // value; a device on an older version would push its `true` back.
  'globalViewSettings.isGlobal',
  // Page layouts remembered per display profile belong to this device's screens.
  'displayProfileLayouts',
  // Texture selections point at image files that only this device holds.
  'libraryBackgroundTextureId',
  'globalViewSettings.backgroundTextureId',
  // Collections kept by their own stores (and files): writing them under a
  // store that already loaded them would be overwritten on its next save.
  // Custom fonts sync through fonts.json.
  'customFonts',
  'customTextures',
  'customDictionaries',
  'opdsCatalogs',
  'absServers',
  'customTranslators',
  'translationPrompts',
  'customTTSServices',
] as const;

// Any key named like a credential is dropped wherever it sits, so a setting
// added later cannot carry a secret out by accident. Exact names, plus a few
// suffixes; `maxOutputTokens` and the like are not credentials.
const SECRET_KEY =
  /^(password|passwd|secret|token|apiKey|apiToken|accessToken|refreshToken|idToken|accessKeyId|secretAccessKey|clientSecret|userkey|oauth|customHeaders)$|(ApiKey|Password|Secret|AccessToken|RefreshToken)$/i;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const deletePath = (obj: Record<string, unknown>, path: string): void => {
  const parts = path.split('.');
  let cur: Record<string, unknown> = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const next = cur[parts[i]!];
    if (!isPlainObject(next)) return;
    cur = next;
  }
  delete cur[parts[parts.length - 1]!];
};

const sweepSecrets = (value: unknown): void => {
  if (Array.isArray(value)) {
    for (const item of value) sweepSecrets(item);
    return;
  }
  if (!isPlainObject(value)) return;
  for (const key of Object.keys(value)) {
    if (SECRET_KEY.test(key)) delete value[key];
    else sweepSecrets(value[key]);
  }
};

/** The part of `settings` that syncs. Input is not mutated. */
export const toSyncableSettings = (
  settings: Partial<SystemSettings> | null | undefined,
): Partial<SystemSettings> => {
  if (!isPlainObject(settings)) return {};
  const out = sanitizeSettingsForBackup(settings as SystemSettings) as unknown as Record<
    string,
    unknown
  >;
  for (const path of FILE_SYNC_SETTINGS_EXCLUDED_PATHS) deletePath(out, path);
  sweepSecrets(out);
  return out as Partial<SystemSettings>;
};

const hashSettings = (settings: Partial<SystemSettings>): string => canonicalJson(settings);

const hashAll = (settings: Partial<SystemSettings>, prefs: LocalPrefs): string =>
  canonicalJson({ settings, local: prefs });

// --- Theme and shortcuts ------------------------------------------------------

/** This device's theme (from the running theme store) and custom shortcuts. */
export const readLocalPrefs = (): LocalPrefs => {
  const theme = useThemeStore.getState();
  const all = loadShortcuts();
  const shortcuts: Record<string, string[]> = {};
  for (const action of Object.keys(all) as ShortcutAction[]) {
    if (isShortcutCustomized(all, action)) shortcuts[action] = [...all[action].keys];
  }
  return {
    themeMode: theme.readerThemeMode,
    themeColor: theme.readerThemeColor,
    libraryThemeMode: theme.libraryThemeMode,
    libraryThemeColor: theme.libraryThemeColor,
    shortcuts,
  };
};

const MAX_THEME_COLOR_LENGTH = 200;

const isThemeColor = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= MAX_THEME_COLOR_LENGTH;

// Ambient mode needs a light sensor the receiving device may lack (it would
// fall back to auto and push that back), so it stays on the device using it.
const isSyncedThemeMode = (value: unknown): value is ThemeMode =>
  typeof value === 'string' && isValidThemeMode(value) && value !== 'ambient';

const parseShortcuts = (value: unknown): Record<string, string[]> | null => {
  if (!isPlainObject(value)) return null;
  const known = getDefaultShortcuts();
  const out: Record<string, string[]> = {};
  for (const [action, keys] of Object.entries(value)) {
    if (!Array.isArray(keys) || !keys.every((k) => typeof k === 'string')) return null;
    // Actions this version does not know are skipped, not fatal.
    if (action in known) out[action] = [...keys];
  }
  return out;
};

/**
 * The remote preferences to take, field by field: a missing or invalid field
 * keeps this device's value, so an old file or bad data changes nothing.
 */
const resolveRemotePrefs = (remote: unknown, current: LocalPrefs): LocalPrefs => {
  if (!isPlainObject(remote)) return current;
  const pick = <T>(key: keyof LocalPrefs, valid: (v: unknown) => v is T, fallback: T): T =>
    key in remote && valid(remote[key]) ? (remote[key] as T) : fallback;
  const isNullable =
    <T>(valid: (v: unknown) => v is T) =>
    (v: unknown): v is T | null =>
      v === null || valid(v);
  return {
    themeMode: pick('themeMode', isSyncedThemeMode, current.themeMode),
    themeColor: pick('themeColor', isThemeColor, current.themeColor),
    libraryThemeMode: pick(
      'libraryThemeMode',
      isNullable(isSyncedThemeMode),
      current.libraryThemeMode,
    ),
    libraryThemeColor: pick(
      'libraryThemeColor',
      isNullable(isThemeColor),
      current.libraryThemeColor,
    ),
    shortcuts: parseShortcuts(remote['shortcuts']) ?? current.shortcuts,
  };
};

/** Apply `prefs` through the theme store and shortcut helpers, so they show now. */
const applyLocalPrefs = (prefs: LocalPrefs): void => {
  const current = readLocalPrefs();
  try {
    const theme = useThemeStore.getState();
    // Only what differs is set: each setter repaints, and a reader change
    // re-runs the open book's styles.
    let was: LocalPrefs = current;
    // The store has no setter that clears one library field: a reset drops
    // both (and resets the reader pair), and the values below put back the rest.
    if (
      (prefs.libraryThemeMode === null && current.libraryThemeMode !== null) ||
      (prefs.libraryThemeColor === null && current.libraryThemeColor !== null)
    ) {
      theme.resetThemeScopes();
      was = readLocalPrefs();
    }
    if (prefs.themeMode !== was.themeMode) theme.setScopedThemeMode('reader', prefs.themeMode);
    if (prefs.themeColor !== was.themeColor) theme.setScopedThemeColor('reader', prefs.themeColor);
    if (prefs.libraryThemeMode !== null && prefs.libraryThemeMode !== was.libraryThemeMode) {
      theme.setScopedThemeMode('library', prefs.libraryThemeMode);
    }
    if (prefs.libraryThemeColor !== null && prefs.libraryThemeColor !== was.libraryThemeColor) {
      theme.setScopedThemeColor('library', prefs.libraryThemeColor);
    }
  } catch (e) {
    console.warn('[fileSync] could not apply the synced theme', e);
  }
  if (canonicalJson(prefs.shortcuts) !== canonicalJson(current.shortcuts)) {
    try {
      const shortcuts = getDefaultShortcuts();
      for (const [action, keys] of Object.entries(prefs.shortcuts)) {
        shortcuts[action as ShortcutAction].keys = [...keys];
      }
      // Saving dispatches `shortcutUpdate`, which every shortcut listener reloads on.
      saveShortcuts(shortcuts);
    } catch (e) {
      console.warn('[fileSync] could not apply the synced shortcuts', e);
    }
  }
};

// --- When the local settings last changed ----------------------------------

const LOCAL_STATE_KEY = 'readest-fork-file-sync-settings';
/**
 * State recorded since the hash covers {@link LocalPrefs} too (2) and no longer
 * covers `globalViewSettings.isGlobal` (3).
 */
const LOCAL_STATE_VERSION = 3;

interface LocalSettingsState {
  /** canonicalJson of the syncable settings and local prefs as last seen here. */
  hash: string;
  /** When they last changed here (0: unknown, older than any real change). */
  changedAt: number;
  /** Absent in state recorded when the hash covered the settings alone. */
  version?: number;
}

const readLocalState = (): LocalSettingsState | null => {
  try {
    const raw = localStorage.getItem(LOCAL_STATE_KEY);
    if (!raw) return null;
    const state = JSON.parse(raw) as Partial<LocalSettingsState>;
    return typeof state.hash === 'string' && typeof state.changedAt === 'number'
      ? { hash: state.hash, changedAt: state.changedAt, version: state.version }
      : null;
  } catch {
    return null;
  }
};

const writeLocalState = (state: LocalSettingsState): void => {
  try {
    localStorage.setItem(LOCAL_STATE_KEY, JSON.stringify(state));
  } catch {
    /* storage full or unavailable: the next pass sees the change again */
  }
};

/**
 * Whether `known`, recorded by an older version, holds other settings than
 * these. A change in what the hash covers is not an edit: stamping it as one
 * would push this device's settings over newer ones it has not pulled yet.
 */
const changedSinceOldState = (
  known: LocalSettingsState,
  snapshot: Partial<SystemSettings>,
  prefs: LocalPrefs,
): boolean => {
  // Up to version 2 the hash covered `isGlobal`, which was always true.
  const withIsGlobal = {
    ...snapshot,
    globalViewSettings: { ...snapshot.globalViewSettings, isGlobal: true },
  } as Partial<SystemSettings>;
  return ![snapshot, withIsGlobal].some(
    (s) => known.hash === (known.version === undefined ? hashSettings(s) : hashAll(s, prefs)),
  );
};

/**
 * Note the current syncable settings, stamping a change with the time it is
 * seen. Settings first seen on this device (no record yet) get time 0, so a
 * fresh install takes the synced settings rather than pushing its defaults.
 * The time only moves forward: settings applied from a device with a fast clock
 * can be stamped ahead of this one, and a later edit here must still win.
 */
export const noteLocalSettings = (
  settings: SystemSettings,
  now = Date.now(),
): LocalSettingsState & { snapshot: Partial<SystemSettings>; prefs: LocalPrefs } => {
  const snapshot = toSyncableSettings(settings);
  const prefs = readLocalPrefs();
  const hash = hashAll(snapshot, prefs);
  const known = readLocalState();
  const editedAt = known ? Math.max(now, known.changedAt + 1) : now;
  let state: LocalSettingsState;
  if (!known) state = { hash, changedAt: 0, version: LOCAL_STATE_VERSION };
  else if (known.version !== LOCAL_STATE_VERSION) {
    // The change time carries over unless the settings themselves changed.
    const changed = changedSinceOldState(known, snapshot, prefs);
    state = { hash, changedAt: changed ? editedAt : known.changedAt, version: LOCAL_STATE_VERSION };
  } else if (known.hash !== hash)
    state = { hash, changedAt: editedAt, version: LOCAL_STATE_VERSION };
  else state = known;
  if (state !== known) writeLocalState(state);
  return { ...state, snapshot, prefs };
};

const WATCH_DELAY_MS = 500;
let unwatchers: (() => void)[] = [];
let watchTimer: ReturnType<typeof setTimeout> | null = null;

const scheduleNote = (): void => {
  if (watchTimer) return;
  watchTimer = setTimeout(() => {
    watchTimer = null;
    const latest = useSettingsStore.getState().settings;
    if (latest?.version) noteLocalSettings(latest);
  }, WATCH_DELAY_MS);
};

/**
 * Stamp local settings, theme and shortcut changes as they happen, so the
 * last-writer-wins comparison uses when something was changed, not when a
 * sync pass noticed. Idempotent.
 */
export const watchLocalSettings = (): void => {
  if (unwatchers.length) return;
  unwatchers.push(
    // Not gated on a new `settings` reference: `saveSysSettings` edits the
    // object in place. The note compares hashes, so a non-change stamps nothing.
    useSettingsStore.subscribe((state) => {
      if (state.settings?.version) scheduleNote();
    }),
    useThemeStore.subscribe((state, prev) => {
      if (
        state.readerThemeMode !== prev.readerThemeMode ||
        state.readerThemeColor !== prev.readerThemeColor ||
        state.libraryThemeMode !== prev.libraryThemeMode ||
        state.libraryThemeColor !== prev.libraryThemeColor
      ) {
        scheduleNote();
      }
    }),
  );
  if (typeof window !== 'undefined') {
    window.addEventListener('shortcutUpdate', scheduleNote);
    unwatchers.push(() => window.removeEventListener('shortcutUpdate', scheduleNote));
  }
};

// --- The pass ---------------------------------------------------------------

const parseRemoteSettings = (raw: string | null): RemoteSettingsFile | null => {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<RemoteSettingsFile>;
    if (
      parsed?.schemaVersion !== 1 ||
      typeof parsed.updatedAt !== 'number' ||
      !isPlainObject(parsed.settings)
    ) {
      return null;
    }
    return parsed as RemoteSettingsFile;
  } catch {
    return null;
  }
};

export type SettingsSyncOutcome = 'pushed' | 'pulled' | 'unchanged';

/**
 * One backend's settings pass. The newer side wins as a whole; equal times
 * leave both sides alone. `send` never applies the remote file and `receive`
 * never writes it.
 */
export const syncSettingsFile = async (
  envConfig: EnvConfigType,
  provider: FileSyncProvider,
  strategy: SyncStrategy,
): Promise<SettingsSyncOutcome> => {
  const store = useSettingsStore.getState();
  // Never sync settings that are not loaded from disk yet: their defaults
  // would look like this device's choices.
  if (!store.settings?.version) return 'unchanged';
  watchLocalSettings();
  const local = noteLocalSettings(store.settings);

  const path = buildSettingsPath(provider.rootPath);
  const remote = parseRemoteSettings(await provider.readText(path));
  if (remote) {
    // Filtered again on the way in: an excluded or credential value in the
    // file never reaches this device.
    const incoming = toSyncableSettings(remote.settings);
    const incomingPrefs = resolveRemotePrefs(remote.local, local.prefs);
    if (hashAll(incoming, incomingPrefs) === local.hash) return 'unchanged';
    if (remote.updatedAt > local.changedAt) {
      if (strategy === 'send') return 'unchanged';
      const current = useSettingsStore.getState().settings;
      useSettingsStore.getState().setSettings(mergeRestoredSettings(current, incoming));
      applyLocalPrefs(incomingPrefs);
      // The store may merge further (bookshelves), so record what it holds,
      // and before the watcher's delayed look: the applied values are the
      // remote's, not a local edit to push back as newer.
      const applied = useSettingsStore.getState().settings;
      writeLocalState({
        hash: hashAll(toSyncableSettings(applied), readLocalPrefs()),
        changedAt: remote.updatedAt,
        version: LOCAL_STATE_VERSION,
      });
      await useSettingsStore.getState().saveSettings(envConfig, applied);
      return 'pulled';
    }
    if (remote.updatedAt === local.changedAt) return 'unchanged';
  }

  if (strategy === 'receive') return 'unchanged';
  const file: RemoteSettingsFile = {
    schemaVersion: 1,
    updatedAt: local.changedAt,
    settings: local.snapshot,
    local: local.prefs,
  };
  await provider.ensureDir(ancestorsOf(path));
  await provider.writeText(path, JSON.stringify(file), 'application/json');
  return 'pushed';
};

/** Test seam: drop the watcher and the stored change time. */
export const __resetFileSettingsSyncForTests = (): void => {
  for (const stop of unwatchers) stop();
  unwatchers = [];
  if (watchTimer) clearTimeout(watchTimer);
  watchTimer = null;
  try {
    localStorage.removeItem(LOCAL_STATE_KEY);
  } catch {
    /* ignore */
  }
};
