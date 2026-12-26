// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/utils/bridge', () => ({
  getSecureItem: vi.fn(),
  setSecureItem: vi.fn(),
}));

import { SETTINGS_FILENAME } from '@/services/constants';
import {
  FORK_DEFAULTS_VERSION,
  getDefaultViewSettings,
  loadSettings,
  migrateForkDefaults,
  type Context,
} from '@/services/settingsService';
import type { SystemSettings } from '@/types/settings';
import type { FileSystem } from '@/types/system';

const makeFs = (stored?: Record<string, unknown>) => {
  const files = new Map<string, string>();
  if (stored) files.set(SETTINGS_FILENAME, JSON.stringify({ version: 1, ...stored }));
  const fs = {
    readFile: async (path: string) => {
      const value = files.get(path);
      if (value === undefined) throw new Error(`ENOENT: ${path}`);
      return value;
    },
    writeFile: async (path: string, _base: unknown, content: string) => {
      files.set(path, content);
    },
    getPrefix: async () => 'Books',
  } as unknown as FileSystem;
  const persisted = () => JSON.parse(files.get(SETTINGS_FILENAME)!) as SystemSettings;
  return { fs, persisted };
};

const ctx = (fs: FileSystem, isMobile: boolean): Context => ({
  fs,
  isMobile,
  isDesktopApp: !isMobile,
  isEink: false,
  isAppDataSandbox: false,
  isIOSApp: false,
});

// A settings.json written by an install that predates this fork default: the
// official defaults, tap-to-turn on.
const legacyStored = () => ({
  kosync: { deviceId: 'k' },
  bookorbit: { deviceId: 'b' },
  replicaDeviceId: 'r',
  globalViewSettings: { disableClick: false, disableSwipe: false },
});

beforeEach(() => {
  localStorage.clear();
});

describe('fork page-turn defaults', () => {
  it('mobile defaults: tap-to-turn off, swipe-to-turn on', () => {
    const { fs } = makeFs();
    const defaults = getDefaultViewSettings(ctx(fs, true));
    expect(defaults.disableClick).toBe(true);
    expect(defaults.disableSwipe).toBe(false);
  });

  it('a fresh install starts at the current fork defaults version', async () => {
    const { fs } = makeFs();
    const settings = await loadSettings(ctx(fs, true));
    expect(settings.forkDefaultsVersion).toBe(FORK_DEFAULTS_VERSION);
    expect(settings.globalViewSettings.disableClick).toBe(true);
    expect(settings.globalViewSettings.disableSwipe).toBe(false);
  });
});

describe('migrateForkDefaults: page-turn step (version 1)', () => {
  it('applies the mobile defaults to settings saved before the fork default', () => {
    const settings = {
      globalViewSettings: { disableClick: false, disableSwipe: true },
    } as unknown as SystemSettings;
    expect(migrateForkDefaults(settings, true)).toBe(true);
    expect(settings.globalViewSettings.disableClick).toBe(true);
    expect(settings.globalViewSettings.disableSwipe).toBe(false);
    expect(settings.forkDefaultsVersion).toBe(FORK_DEFAULTS_VERSION);
  });

  it('runs only once: a later user choice is kept', () => {
    const settings = {
      forkDefaultsVersion: FORK_DEFAULTS_VERSION,
      globalViewSettings: { disableClick: false, disableSwipe: true },
    } as unknown as SystemSettings;
    expect(migrateForkDefaults(settings, true)).toBe(false);
    expect(settings.globalViewSettings.disableClick).toBe(false);
    expect(settings.globalViewSettings.disableSwipe).toBe(true);
  });

  it('does not run again when a version 1 install moves to a later version', () => {
    const settings = {
      forkDefaultsVersion: 1,
      globalViewSettings: { disableClick: false, disableSwipe: true },
    } as unknown as SystemSettings;
    expect(migrateForkDefaults(settings, true)).toBe(true);
    expect(settings.globalViewSettings.disableClick).toBe(false);
    expect(settings.globalViewSettings.disableSwipe).toBe(true);
    expect(settings.forkDefaultsVersion).toBe(FORK_DEFAULTS_VERSION);
  });

  it('desktop only records the version: its gestures are gated by platform', () => {
    const settings = {
      globalViewSettings: { disableClick: false, disableSwipe: false },
    } as unknown as SystemSettings;
    expect(migrateForkDefaults(settings, false)).toBe(true);
    expect(settings.globalViewSettings.disableClick).toBe(false);
    expect(settings.globalViewSettings.disableSwipe).toBe(false);
    expect(settings.forkDefaultsVersion).toBe(FORK_DEFAULTS_VERSION);
  });
});

describe('loadSettings fork page-turn migration', () => {
  it('migrates an existing mobile install and writes it back', async () => {
    const { fs, persisted } = makeFs(legacyStored());
    const settings = await loadSettings(ctx(fs, true));
    expect(settings.globalViewSettings.disableClick).toBe(true);
    expect(settings.globalViewSettings.disableSwipe).toBe(false);
    expect(persisted().forkDefaultsVersion).toBe(FORK_DEFAULTS_VERSION);
    expect(persisted().globalViewSettings.disableClick).toBe(true);
  });

  it('does not override a choice made after the migration', async () => {
    const { fs } = makeFs({
      ...legacyStored(),
      forkDefaultsVersion: FORK_DEFAULTS_VERSION,
      globalViewSettings: { disableClick: false, disableSwipe: true },
    });
    const settings = await loadSettings(ctx(fs, true));
    expect(settings.globalViewSettings.disableClick).toBe(false);
    expect(settings.globalViewSettings.disableSwipe).toBe(true);
  });

  it('leaves desktop view settings untouched', async () => {
    const { fs, persisted } = makeFs(legacyStored());
    const settings = await loadSettings(ctx(fs, false));
    expect(settings.globalViewSettings.disableClick).toBe(false);
    expect(settings.globalViewSettings.disableSwipe).toBe(false);
    expect(persisted().forkDefaultsVersion).toBe(FORK_DEFAULTS_VERSION);
  });
});
