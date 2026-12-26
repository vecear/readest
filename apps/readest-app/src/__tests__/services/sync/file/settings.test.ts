// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

/**
 * App settings over file sync (`Readest/settings.json`), the fork's stand-in
 * for the settings replica while the Readest account is off. One
 * last-writer-wins file: whichever side changed its syncable settings last
 * wins; device paths, sync setup and credentials never leave or enter.
 */

vi.mock('@/utils/settingsSync', () => ({ broadcastGlobalSettings: vi.fn(async () => {}) }));

import type { EnvConfigType } from '@/services/environment';
import type { FileSyncProvider } from '@/services/sync/file/provider';
import {
  __resetFileSettingsSyncForTests,
  noteLocalSettings,
  readLocalPrefs,
  syncSettingsFile,
  toSyncableSettings,
  type RemoteSettingsFile,
} from '@/services/sync/file/settings';
import { useSettingsStore } from '@/store/settingsStore';
import { useThemeStore } from '@/store/themeStore';
import { getDefaultShortcuts, loadShortcuts, saveShortcuts } from '@/helpers/shortcuts';
import { canonicalJson } from '@/services/sync/file/canonicalJson';
import type { SystemSettings } from '@/types/settings';

const PATH = '/Readest/settings.json';

const memoryProvider = () => {
  const files = new Map<string, string>();
  const writes: string[] = [];
  const reads: string[] = [];
  const provider = {
    rootPath: '/',
    readText: async (p: string) => {
      reads.push(p);
      return files.get(p) ?? null;
    },
    writeText: async (p: string, body: string) => {
      writes.push(p);
      files.set(p, body);
    },
    ensureDir: async () => {},
  } as unknown as FileSyncProvider;
  const remote = () => JSON.parse(files.get(PATH)!) as RemoteSettingsFile;
  const setRemote = (updatedAt: number, settings: Record<string, unknown>) =>
    files.set(PATH, JSON.stringify({ schemaVersion: 1, updatedAt, settings }));
  return { provider, files, writes, reads, remote, setRemote };
};

const appService = { saveSettings: vi.fn(async () => {}) };
const envConfig = { getAppService: async () => appService } as unknown as EnvConfigType;

const SECRETS = [
  'kosync-secret',
  'dav-secret',
  's3-secret',
  'router-key',
  'translator-key',
  'tts-key',
  'pin-hash',
];

const deviceSettings = (): SystemSettings =>
  ({
    version: 1,
    migrationVersion: 20261201,
    localBooksDir: '/device/books',
    customRootDir: '/device/root',
    keepLogin: true,
    alwaysOnTop: true,
    lastOpenBooks: ['book-a'],
    libraryColumns: 4,
    libraryViewMode: 'grid',
    pinCodeEnabled: true,
    pinCodeHash: 'pin-hash',
    pinCodeSalt: 'pin-salt',
    replicaDeviceId: 'replica-device',
    lastSyncedAtBooks: 123,
    globalViewSettings: { defaultFontSize: 16, backgroundTextureId: 'paper' },
    globalReadSettings: { highlightStyle: 'highlight' },
    aiSettings: { model: 'gpt', openrouterApiKey: 'router-key' },
    kosync: { enabled: true, serverUrl: 'https://kosync', password: 'kosync-secret' },
    webdav: { enabled: true, serverUrl: 'https://dav', password: 'dav-secret' },
    googleDrive: { enabled: true, deviceId: 'drive-device', syncBooks: true },
    s3: { enabled: false, secretAccessKey: 's3-secret' },
    readestCloud: { enabled: true },
    customTranslators: [{ id: 't1', name: 'Mine', apiKey: 'translator-key' }],
    customTTSServices: [{ id: 's1', name: 'Speech', apiKey: 'tts-key' }],
    customFonts: [{ id: 'f1', name: 'Font' }],
  }) as unknown as SystemSettings;

const setLocal = (settings: SystemSettings) => useSettingsStore.setState({ settings });
const local = () => useSettingsStore.getState().settings;

// Theme and shortcuts live in localStorage (and the theme store), outside the
// settings store. A "device" is that storage plus the settings store.
const DEVICE_KEYS = [
  'themeMode',
  'themeColor',
  'libraryThemeMode',
  'libraryThemeColor',
  'customShortcuts',
  'readest-fork-file-sync-settings',
];

interface Device {
  storage: Record<string, string | null>;
  settings: SystemSettings;
}

const resetThemeStore = () =>
  useThemeStore.setState({
    readerThemeMode: (localStorage.getItem('themeMode') ?? 'auto') as 'auto',
    readerThemeColor: localStorage.getItem('themeColor') ?? 'default',
    libraryThemeMode: (localStorage.getItem('libraryThemeMode') ?? null) as 'auto' | null,
    libraryThemeColor: localStorage.getItem('libraryThemeColor') ?? null,
  });

const leaveDevice = (): Device => ({
  storage: Object.fromEntries(DEVICE_KEYS.map((k) => [k, localStorage.getItem(k)])),
  settings: local(),
});

const enterDevice = (device: Device) => {
  for (const [k, v] of Object.entries(device.storage)) {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  }
  setLocal(device.settings);
  resetThemeStore();
};

const freshDevice = (): Device => ({
  storage: Object.fromEntries(DEVICE_KEYS.map((k) => [k, null])),
  settings: deviceSettings(),
});

const bindSearch = (key: string) => {
  const shortcuts = getDefaultShortcuts();
  shortcuts.onShowSearchBar.keys = [key];
  saveShortcuts(shortcuts);
};

beforeEach(() => {
  for (const k of DEVICE_KEYS) localStorage.removeItem(k);
  resetThemeStore();
  __resetFileSettingsSyncForTests();
  appService.saveSettings.mockClear();
  setLocal(deviceSettings());
});

afterEach(() => {
  vi.useRealTimers();
  __resetFileSettingsSyncForTests();
});

describe('toSyncableSettings', () => {
  test('keeps preferences and drops device, sync-setup and credential fields', () => {
    const synced = toSyncableSettings(deviceSettings()) as Record<string, unknown>;

    expect(synced['libraryColumns']).toBe(4);
    expect(synced['libraryViewMode']).toBe('grid');
    expect(synced['globalViewSettings']).toEqual({ defaultFontSize: 16 });
    expect(synced['globalReadSettings']).toEqual({ highlightStyle: 'highlight' });
    expect(synced['aiSettings']).toEqual({ model: 'gpt' });

    for (const key of [
      'version',
      'migrationVersion',
      'localBooksDir',
      'customRootDir',
      'keepLogin',
      'alwaysOnTop',
      'lastOpenBooks',
      'pinCodeEnabled',
      'pinCodeHash',
      'pinCodeSalt',
      'replicaDeviceId',
      'lastSyncedAtBooks',
      'kosync',
      'webdav',
      'googleDrive',
      's3',
      'readestCloud',
      'customTranslators',
      'customTTSServices',
      'customFonts',
    ]) {
      expect(synced, key).not.toHaveProperty(key);
    }
    const json = JSON.stringify(synced);
    for (const secret of SECRETS) expect(json).not.toContain(secret);
  });

  test('sweeps credential-named keys wherever they sit', () => {
    const synced = toSyncableSettings({
      globalViewSettings: { nested: { apiKey: 'x', accessToken: 'y', maxOutputTokens: 9 } },
    } as unknown as SystemSettings);
    expect(synced).toEqual({ globalViewSettings: { nested: { maxOutputTokens: 9 } } });
  });

  // A desktop keeps the stored gestures off-default (it ignores them), so its
  // file would turn tapping back on for a phone that pulls it.
  test('keeps the page-turn gestures on each device', () => {
    const synced = toSyncableSettings({
      globalViewSettings: { defaultFontSize: 16, disableClick: false, disableSwipe: true },
    } as unknown as SystemSettings);
    expect(synced).toEqual({ globalViewSettings: { defaultFontSize: 16 } });
  });

  // The fork's per-book default is migrated on each device; a device still on an
  // older version keeps `true` stored and would push it back.
  test('keeps the all-books / this-book default on each device', () => {
    const synced = toSyncableSettings({
      globalViewSettings: { defaultFontSize: 16, isGlobal: false },
    } as unknown as SystemSettings);
    expect(synced).toEqual({ globalViewSettings: { defaultFontSize: 16 } });
  });

  test('does not mutate its input', () => {
    const settings = deviceSettings();
    toSyncableSettings(settings);
    expect(settings).toEqual(deviceSettings());
  });
});

describe('syncSettingsFile', () => {
  test('a first pass writes this device settings without any secret', async () => {
    const { provider, remote } = memoryProvider();
    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pushed');

    const file = remote();
    expect(file.schemaVersion).toBe(1);
    // Settings first seen here have no known change time: older than any real change.
    expect(file.updatedAt).toBe(0);
    expect(file.settings).toEqual(toSyncableSettings(deviceSettings()));
    const raw = JSON.stringify(file);
    for (const secret of SECRETS) expect(raw).not.toContain(secret);
  });

  test('pushes a local change, stamped with when it happened', async () => {
    const { provider, setRemote, remote } = memoryProvider();
    noteLocalSettings(local(), 1_000);
    setRemote(1_000, toSyncableSettings(local()));

    setLocal({ ...local(), libraryColumns: 6 });
    noteLocalSettings(local(), 2_000);
    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pushed');
    expect(remote().updatedAt).toBe(2_000);
    expect((remote().settings as Record<string, unknown>)['libraryColumns']).toBe(6);
  });

  test('applies a newer remote file and keeps this device fields', async () => {
    const { provider, setRemote, writes } = memoryProvider();
    noteLocalSettings(local(), 1_000);
    setRemote(5_000, {
      ...toSyncableSettings(local()),
      libraryColumns: 8,
      globalViewSettings: { defaultFontSize: 20 },
    });

    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pulled');
    const settings = local() as unknown as Record<string, unknown>;
    expect(settings['libraryColumns']).toBe(8);
    expect(settings['globalViewSettings']).toEqual({
      defaultFontSize: 20,
      backgroundTextureId: 'paper',
    });
    // This device's own values survive.
    expect(settings['localBooksDir']).toBe('/device/books');
    expect(settings['customRootDir']).toBe('/device/root');
    expect(settings['pinCodeHash']).toBe('pin-hash');
    expect(settings['kosync']).toEqual(deviceSettings().kosync);
    expect(settings['googleDrive']).toEqual(deviceSettings().googleDrive);
    expect(settings['customTranslators']).toEqual(deviceSettings().customTranslators);
    expect(appService.saveSettings).toHaveBeenCalledWith(local());
    expect(writes).toEqual([]);
  });

  test('never takes excluded or credential values from the remote file', async () => {
    const { provider, setRemote } = memoryProvider();
    noteLocalSettings(local(), 1_000);
    setRemote(5_000, {
      libraryColumns: 2,
      customRootDir: '/evil',
      keepLogin: false,
      kosync: { password: 'stolen' },
      googleDrive: { enabled: false },
      readestCloud: { enabled: true },
      pinCodeHash: 'other-pin',
      aiSettings: { openrouterApiKey: 'injected' },
    });

    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pulled');
    const settings = local() as unknown as Record<string, unknown>;
    expect(settings['libraryColumns']).toBe(2);
    expect(settings['customRootDir']).toBe('/device/root');
    expect(settings['keepLogin']).toBe(true);
    expect(settings['kosync']).toEqual(deviceSettings().kosync);
    expect(settings['googleDrive']).toEqual(deviceSettings().googleDrive);
    expect(settings['pinCodeHash']).toBe('pin-hash');
    expect(settings['aiSettings']).toEqual({ model: 'gpt', openrouterApiKey: 'router-key' });
  });

  test('a remote file from an older version does not turn settings global again', async () => {
    const { provider, setRemote } = memoryProvider();
    const settings = deviceSettings();
    setLocal({
      ...settings,
      globalViewSettings: { ...settings.globalViewSettings, isGlobal: false },
    });
    noteLocalSettings(local(), 1_000);
    setRemote(5_000, { globalViewSettings: { defaultFontSize: 20, isGlobal: true } });

    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pulled');
    expect(local().globalViewSettings.defaultFontSize).toBe(20);
    expect(local().globalViewSettings.isGlobal).toBe(false);
  });

  // The hash recorded before the upgrade covered `isGlobal: true`. Its leaving
  // the synced set is not an edit: stamping it as one would push this device's
  // settings over a newer remote file it has not pulled yet.
  test('upgrading past the synced isGlobal is not a local change', async () => {
    const { provider, setRemote, writes } = memoryProvider();
    const snapshot = toSyncableSettings(local());
    localStorage.setItem(
      'readest-fork-file-sync-settings',
      JSON.stringify({
        hash: canonicalJson({
          settings: {
            ...snapshot,
            globalViewSettings: { ...snapshot.globalViewSettings, isGlobal: true },
          },
          local: readLocalPrefs(),
        }),
        changedAt: 1_000,
        version: 2,
      }),
    );
    setRemote(5_000, { ...snapshot, libraryColumns: 8 });

    expect(noteLocalSettings(local()).changedAt).toBe(1_000);
    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pulled');
    expect((local() as unknown as Record<string, unknown>)['libraryColumns']).toBe(8);
    expect(writes).toEqual([]);
  });

  test('an edit made before the upgrade was noted still counts as a change', () => {
    localStorage.setItem(
      'readest-fork-file-sync-settings',
      JSON.stringify({ hash: 'something else', changedAt: 1_000, version: 2 }),
    );
    expect(noteLocalSettings(local(), 9_000).changedAt).toBe(9_000);
  });

  test('a newer local change wins over an older remote file', async () => {
    const { provider, setRemote, remote } = memoryProvider();
    noteLocalSettings(local(), 1_000);
    setRemote(1_500, { ...toSyncableSettings(local()), libraryColumns: 8 });
    setLocal({ ...local(), libraryColumns: 5 });
    noteLocalSettings(local(), 3_000);

    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pushed');
    expect((local() as unknown as Record<string, unknown>)['libraryColumns']).toBe(5);
    expect(remote().updatedAt).toBe(3_000);
    expect((remote().settings as Record<string, unknown>)['libraryColumns']).toBe(5);
  });

  test('a fresh device takes the synced settings instead of pushing its defaults', async () => {
    const { provider, setRemote, writes } = memoryProvider();
    setRemote(1, { ...toSyncableSettings(local()), libraryColumns: 9 });

    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pulled');
    expect((local() as unknown as Record<string, unknown>)['libraryColumns']).toBe(9);
    expect(writes).toEqual([]);
  });

  test('leaves both sides alone when they changed at the same time', async () => {
    const { provider, setRemote, writes } = memoryProvider();
    noteLocalSettings(local());
    setLocal({ ...local(), libraryColumns: 5 });
    noteLocalSettings(local(), 1_000);
    setRemote(1_000, { ...toSyncableSettings(local()), libraryColumns: 8 });

    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('unchanged');
    expect((local() as unknown as Record<string, unknown>)['libraryColumns']).toBe(5);
    expect(writes).toEqual([]);
  });

  test('does not echo an applied file back, even after the watcher looks', async () => {
    vi.useFakeTimers();
    const { provider, setRemote, writes } = memoryProvider();
    noteLocalSettings(local(), 1_000);
    setRemote(5_000, { ...toSyncableSettings(local()), libraryColumns: 8 });

    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pulled');
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('unchanged');
    expect(writes).toEqual([]);
  });

  test('the watcher stamps a local edit with when it was made', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
    const { provider, setRemote, remote } = memoryProvider();
    noteLocalSettings(local(), 1_000);
    setRemote(1_000, toSyncableSettings(local()));
    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('unchanged');

    vi.setSystemTime(20_000);
    setLocal({ ...local(), libraryColumns: 7 });
    await vi.advanceTimersByTimeAsync(1_000);
    vi.setSystemTime(90_000);

    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pushed');
    // The watcher looked half a second after the edit, long before this pass.
    expect(remote().updatedAt).toBe(20_500);
  });

  // `saveSysSettings` mutates the stored object and sets the same reference.
  test('the watcher stamps an edit made in place with when it was made', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
    const { provider, setRemote, remote } = memoryProvider();
    noteLocalSettings(local(), 1_000);
    setRemote(1_000, toSyncableSettings(local()));
    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('unchanged');

    vi.setSystemTime(20_000);
    const { settings, setSettings } = useSettingsStore.getState();
    (settings as unknown as Record<string, unknown>)['libraryColumns'] = 7;
    setSettings(settings);
    expect(local()).toBe(settings);
    await vi.advanceTimersByTimeAsync(1_000);
    vi.setSystemTime(90_000);

    expect(noteLocalSettings(local()).changedAt).toBe(20_500);
    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pushed');
    expect(remote().updatedAt).toBe(20_500);
  });

  test('a local edit outranks settings applied from a device with a fast clock', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
    const { provider, setRemote, remote } = memoryProvider();
    noteLocalSettings(local(), 1_000);
    setRemote(50_000, { ...toSyncableSettings(local()), libraryColumns: 8 });
    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pulled');

    setLocal({ ...local(), libraryColumns: 5 });
    expect(noteLocalSettings(local(), 11_000).changedAt).toBeGreaterThan(50_000);

    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pushed');
    expect((local() as unknown as Record<string, unknown>)['libraryColumns']).toBe(5);
    expect((remote().settings as Record<string, unknown>)['libraryColumns']).toBe(5);
    expect(remote().updatedAt).toBeGreaterThan(50_000);
    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('unchanged');
  });

  test('an edit found over an old-format record also moves its time forward', () => {
    localStorage.setItem(
      'readest-fork-file-sync-settings',
      JSON.stringify({ hash: 'before the edit', changedAt: 50_000 }),
    );
    expect(noteLocalSettings(local(), 11_000).changedAt).toBeGreaterThan(50_000);
  });

  test('send never applies the remote file, receive never writes it', async () => {
    const pulled = memoryProvider();
    noteLocalSettings(local(), 1_000);
    pulled.setRemote(5_000, { ...toSyncableSettings(local()), libraryColumns: 8 });
    expect(await syncSettingsFile(envConfig, pulled.provider, 'send')).toBe('unchanged');
    expect((local() as unknown as Record<string, unknown>)['libraryColumns']).toBe(4);

    const pushed = memoryProvider();
    expect(await syncSettingsFile(envConfig, pushed.provider, 'receive')).toBe('unchanged');
    expect(pushed.writes).toEqual([]);
  });

  test('does nothing before the settings are loaded from disk', async () => {
    useSettingsStore.setState({ settings: {} as SystemSettings });
    const { provider, reads, writes } = memoryProvider();
    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('unchanged');
    expect(reads).toEqual([]);
    expect(writes).toEqual([]);
  });

  test('ignores a remote file it cannot read, and replaces it', async () => {
    const { provider, files, remote } = memoryProvider();
    files.set(PATH, 'not json');
    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pushed');
    expect(remote().schemaVersion).toBe(1);
  });
});

describe('theme and shortcuts (kept in localStorage)', () => {
  const remoteLocal = (file: RemoteSettingsFile) =>
    (file as unknown as { local: Record<string, unknown> }).local;

  test('travel between two devices, both ways, and settle', async () => {
    const { provider, remote, writes } = memoryProvider();

    // Device A changes its theme color and one shortcut, then syncs.
    noteLocalSettings(local(), 1_000);
    useThemeStore.getState().setThemeColor('sepia');
    bindSearch('ctrl+k');
    noteLocalSettings(local(), 2_000);
    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pushed');
    expect(remote().updatedAt).toBe(2_000);
    expect(remoteLocal(remote())).toMatchObject({
      themeColor: 'sepia',
      shortcuts: { onShowSearchBar: ['ctrl+k'] },
    });
    const deviceA = leaveDevice();

    // Device B, never synced before, takes them and they take effect.
    enterDevice(freshDevice());
    const onUpdate = vi.fn();
    window.addEventListener('shortcutUpdate', onUpdate);
    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pulled');
    window.removeEventListener('shortcutUpdate', onUpdate);
    expect(useThemeStore.getState().readerThemeColor).toBe('sepia');
    expect(useThemeStore.getState().themeColor).toBe('sepia');
    expect(localStorage.getItem('themeColor')).toBe('sepia');
    expect(loadShortcuts().onShowSearchBar.keys).toEqual(['ctrl+k']);
    expect(onUpdate).toHaveBeenCalled();
    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('unchanged');

    // B switches to dark mode; A picks it up and keeps the shortcut.
    useThemeStore.getState().setThemeMode('dark');
    noteLocalSettings(local(), 3_000);
    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pushed');
    const deviceB = leaveDevice();

    enterDevice(deviceA);
    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pulled');
    expect(useThemeStore.getState().readerThemeMode).toBe('dark');
    expect(useThemeStore.getState().readerThemeColor).toBe('sepia');
    expect(localStorage.getItem('themeMode')).toBe('dark');
    expect(loadShortcuts().onShowSearchBar.keys).toEqual(['ctrl+k']);

    // Nothing changed since: neither side writes again.
    const writesBefore = writes.length;
    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('unchanged');
    enterDevice(deviceB);
    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('unchanged');
    expect(writes.length).toBe(writesBefore);
  });

  test('syncs the auto mode and a library override, and clears the override', async () => {
    const { provider, files } = memoryProvider();
    useThemeStore.getState().setScopedThemeMode('library', 'light');
    useThemeStore.getState().setScopedThemeMode('reader', 'dark');
    noteLocalSettings(local(), 1_000);
    files.set(
      PATH,
      JSON.stringify({
        schemaVersion: 1,
        updatedAt: 5_000,
        settings: toSyncableSettings(local()),
        local: {
          themeMode: 'auto',
          themeColor: 'default',
          libraryThemeMode: null,
          libraryThemeColor: null,
          shortcuts: {},
        },
      }),
    );

    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pulled');
    const theme = useThemeStore.getState();
    expect(theme.readerThemeMode).toBe('auto');
    expect(theme.libraryThemeMode).toBeNull();
    expect(localStorage.getItem('libraryThemeMode')).toBeNull();
  });

  test('an old-format remote file leaves this device theme and shortcuts alone', async () => {
    const { provider, setRemote, writes } = memoryProvider();
    useThemeStore.getState().setThemeColor('sepia');
    bindSearch('ctrl+k');
    noteLocalSettings(local(), 1_000);
    setRemote(5_000, { ...toSyncableSettings(local()), libraryColumns: 8 });

    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pulled');
    expect((local() as unknown as Record<string, unknown>)['libraryColumns']).toBe(8);
    expect(useThemeStore.getState().readerThemeColor).toBe('sepia');
    expect(loadShortcuts().onShowSearchBar.keys).toEqual(['ctrl+k']);
    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('unchanged');
    expect(writes).toEqual([]);
  });

  test('a change time recorded before theme sync existed is kept on upgrade', () => {
    useThemeStore.getState().setThemeColor('sepia');
    localStorage.setItem(
      'readest-fork-file-sync-settings',
      JSON.stringify({ hash: canonicalJson(toSyncableSettings(local())), changedAt: 1_000 }),
    );
    expect(noteLocalSettings(local(), 9_000).changedAt).toBe(1_000);
    // From then on a theme change counts as a local change.
    useThemeStore.getState().setThemeColor('gray');
    expect(noteLocalSettings(local(), 9_500).changedAt).toBe(9_500);
  });

  test('ignores bad remote values without failing the pass', async () => {
    const { provider, files } = memoryProvider();
    useThemeStore.getState().setThemeColor('sepia');
    bindSearch('ctrl+k');
    noteLocalSettings(local(), 1_000);
    files.set(
      PATH,
      JSON.stringify({
        schemaVersion: 1,
        updatedAt: 5_000,
        settings: { ...toSyncableSettings(local()), libraryColumns: 3 },
        local: {
          themeMode: 'neon',
          themeColor: 42,
          libraryThemeMode: 'dark',
          libraryThemeColor: { evil: true },
          shortcuts: { onShowSearchBar: 'ctrl+x' },
        },
      }),
    );

    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pulled');
    const theme = useThemeStore.getState();
    expect((local() as unknown as Record<string, unknown>)['libraryColumns']).toBe(3);
    expect(theme.readerThemeMode).toBe('auto');
    expect(theme.readerThemeColor).toBe('sepia');
    expect(theme.libraryThemeMode).toBe('dark');
    expect(theme.libraryThemeColor).toBeNull();
    expect(loadShortcuts().onShowSearchBar.keys).toEqual(['ctrl+k']);

    files.set(
      PATH,
      JSON.stringify({
        schemaVersion: 1,
        updatedAt: 6_000,
        settings: toSyncableSettings(local()),
        local: 'garbage',
      }),
    );
    expect(await syncSettingsFile(envConfig, provider, 'silent')).not.toBe('pushed');
    expect(useThemeStore.getState().readerThemeColor).toBe('sepia');
  });

  // Ambient mode follows a light sensor that other devices may lack, and a
  // device without one would fall back to auto and push that back.
  test('does not apply an ambient mode from another device', async () => {
    const { provider, files } = memoryProvider();
    useThemeStore.getState().setThemeMode('light');
    noteLocalSettings(local(), 1_000);
    files.set(
      PATH,
      JSON.stringify({
        schemaVersion: 1,
        updatedAt: 5_000,
        settings: toSyncableSettings(local()),
        local: { themeMode: 'ambient', themeColor: 'sepia' },
      }),
    );
    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pulled');
    expect(useThemeStore.getState().readerThemeMode).toBe('light');
    expect(useThemeStore.getState().readerThemeColor).toBe('sepia');
  });

  test('the watcher stamps a theme change with when it was made', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
    const { provider, remote } = memoryProvider();
    noteLocalSettings(local(), 1_000);
    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pushed');

    vi.setSystemTime(20_000);
    useThemeStore.getState().setThemeColor('sepia');
    await vi.advanceTimersByTimeAsync(1_000);
    vi.setSystemTime(30_000);
    bindSearch('ctrl+k');
    await vi.advanceTimersByTimeAsync(1_000);
    vi.setSystemTime(90_000);

    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pushed');
    expect(remote().updatedAt).toBe(30_500);
  });
});

// Readest CCL: display profile layouts belong to the device's screens, so
// they neither leave this device nor get replaced or cleared by another's.
describe('display profile layouts stay on this device', () => {
  const layouts = { compact: { fixed: { scrolled: true, spreadMode: 'none' as const } } };

  test('are never written to the synced file', async () => {
    setLocal({ ...local(), displayProfileLayouts: layouts });
    expect(toSyncableSettings(local())).not.toHaveProperty('displayProfileLayouts');

    const { provider, remote } = memoryProvider();
    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pushed');
    expect(remote().settings).not.toHaveProperty('displayProfileLayouts');
  });

  test('survive a newer remote file that has its own or none', async () => {
    setLocal({ ...local(), displayProfileLayouts: layouts });
    const { provider, setRemote } = memoryProvider();
    noteLocalSettings(local(), 1_000);
    setRemote(5_000, {
      ...toSyncableSettings(local()),
      libraryColumns: 9,
      displayProfileLayouts: { desktop: { fixed: { scrolled: true } } },
    });

    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pulled');
    expect(local().libraryColumns).toBe(9);
    expect(local().displayProfileLayouts).toEqual(layouts);

    // A file without the field (every other device's) leaves it alone too.
    noteLocalSettings(local(), 6_000);
    setRemote(9_000, { ...toSyncableSettings(local()), libraryColumns: 3 });
    expect(await syncSettingsFile(envConfig, provider, 'silent')).toBe('pulled');
    expect(local().libraryColumns).toBe(3);
    expect(local().displayProfileLayouts).toEqual(layouts);
  });

  test('a change to them alone is not a settings change to push', () => {
    const before = noteLocalSettings(local(), 1_000);
    setLocal({ ...local(), displayProfileLayouts: layouts });
    const after = noteLocalSettings(local(), 2_000);
    expect(after.hash).toBe(before.hash);
    expect(after.changedAt).toBe(before.changedAt);
  });
});
