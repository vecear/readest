// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/utils/bridge', () => ({
  getSecureItem: vi.fn(),
  setSecureItem: vi.fn(),
}));

// Each describe picks the switch; the modules are re-imported to read it.
const fork = vi.hoisted(() => ({ perBook: true }));
vi.mock('@/utils/fork', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/fork')>()),
  get FORK_SETTINGS_PER_BOOK_DEFAULT() {
    return fork.perBook;
  },
}));

import type { Context } from '@/services/settingsService';
import type { SystemSettings } from '@/types/settings';
import type { FileSystem } from '@/types/system';

const SETTINGS_FILENAME = 'settings.json';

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

const stored = (globalViewSettings: Record<string, unknown>, forkDefaultsVersion?: number) => ({
  kosync: { deviceId: 'k' },
  bookorbit: { deviceId: 'b' },
  replicaDeviceId: 'r',
  globalViewSettings,
  ...(forkDefaultsVersion === undefined ? {} : { forkDefaultsVersion }),
});

const importService = async (perBook: boolean) => {
  fork.perBook = perBook;
  vi.resetModules();
  return import('@/services/settingsService');
};

beforeEach(() => {
  localStorage.clear();
});

describe('settings apply to this book by default (switch on)', () => {
  it('a fresh install starts per book, at fork defaults version 3', async () => {
    const { loadSettings } = await importService(true);
    for (const isMobile of [true, false]) {
      const { fs } = makeFs();
      const settings = await loadSettings(ctx(fs, isMobile));
      expect(settings.globalViewSettings.isGlobal).toBe(false);
      expect(settings.forkDefaultsVersion).toBe(3);
    }
  });

  it.each([
    ['mobile', true],
    ['desktop', false],
  ])('a version 1 %s install turns per book and keeps its page-turn choices', async (_n, isMobile) => {
    const { loadSettings } = await importService(true);
    // The opposite of the fork's page-turn defaults: chosen after version 1.
    const { fs, persisted } = makeFs(
      stored({ isGlobal: true, disableClick: false, disableSwipe: true }, 1),
    );
    const settings = await loadSettings(ctx(fs, isMobile));
    for (const s of [settings, persisted()]) {
      expect(s.globalViewSettings.isGlobal).toBe(false);
      expect(s.globalViewSettings.disableClick).toBe(false);
      expect(s.globalViewSettings.disableSwipe).toBe(true);
      expect(s.forkDefaultsVersion).toBe(3);
    }
  });

  it('a mobile install from before any fork default gets this step too', async () => {
    const { loadSettings } = await importService(true);
    const { fs, persisted } = makeFs(
      stored({ isGlobal: true, disableClick: false, disableSwipe: true }),
    );
    await loadSettings(ctx(fs, true));
    expect(persisted().globalViewSettings.isGlobal).toBe(false);
    expect(persisted().globalViewSettings.disableClick).toBe(true);
    expect(persisted().globalViewSettings.disableSwipe).toBe(false);
    expect(persisted().forkDefaultsVersion).toBe(3);
  });

  it('runs only once: a version 2 install is left alone', async () => {
    const { loadSettings } = await importService(true);
    const { fs, persisted } = makeFs(stored({ isGlobal: true }, 2));
    const settings = await loadSettings(ctx(fs, true));
    expect(settings.globalViewSettings.isGlobal).toBe(true);
    expect(persisted().globalViewSettings.isGlobal).toBe(true);
  });
});

describe('settings apply to all books by default (switch off, upstream)', () => {
  it('a fresh install applies settings to all books', async () => {
    const { loadSettings } = await importService(false);
    const { fs } = makeFs();
    const settings = await loadSettings(ctx(fs, true));
    expect(settings.globalViewSettings.isGlobal).toBe(true);
  });

  it('the version 2 step leaves isGlobal alone', async () => {
    const { migrateForkDefaults } = await importService(false);
    for (const isGlobal of [true, false]) {
      const settings = {
        forkDefaultsVersion: 1,
        globalViewSettings: { isGlobal },
      } as unknown as SystemSettings;
      migrateForkDefaults(settings, true);
      expect(settings.globalViewSettings.isGlobal).toBe(isGlobal);
    }
  });
});

describe("restoring a settings backup and this device's scope default", () => {
  const restore = async (perBook: boolean) => {
    fork.perBook = perBook;
    vi.resetModules();
    const { mergeRestoredSettings } = await import('@/services/backupService');
    const current = {
      forkDefaultsVersion: 2,
      globalViewSettings: { isGlobal: false, defaultFontSize: 16 },
    } as unknown as SystemSettings;
    // A backup made before the fork default: it still says "all books".
    const backup = {
      globalViewSettings: { isGlobal: true, defaultFontSize: 20 },
    } as unknown as Partial<SystemSettings>;
    return { current, backup, merged: mergeRestoredSettings(current, backup) };
  };

  it('switch on: the backup cannot turn the default back to all books', async () => {
    const { current, backup, merged } = await restore(true);
    expect(merged.globalViewSettings.isGlobal).toBe(false);
    // The rest of the backup is still restored.
    expect(merged.globalViewSettings.defaultFontSize).toBe(20);
    // Neither input is mutated.
    expect(current.globalViewSettings.isGlobal).toBe(false);
    expect(backup.globalViewSettings!.isGlobal).toBe(true);
  });

  it('switch off: the backup value is restored, as upstream', async () => {
    const { merged } = await restore(false);
    expect(merged.globalViewSettings.isGlobal).toBe(true);
  });
});
