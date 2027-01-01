// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/utils/bridge', () => ({
  getSecureItem: vi.fn(),
  setSecureItem: vi.fn(),
}));

// Each test picks the switch; the modules are re-imported to read it.
const fork = vi.hoisted(() => ({ webSearch: true }));
vi.mock('@/utils/fork', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/fork')>()),
  get FORK_WEB_SEARCH_TOOL() {
    return fork.webSearch;
  },
}));

import type { Context } from '@/services/settingsService';
import type { SystemSettings } from '@/types/settings';
import type { FileSystem } from '@/types/system';

// The default toolbar before Web Search, as version 2 installs saved it.
const V2_TOOLBAR = [
  'copy',
  'highlight',
  'annotate',
  'search',
  'dictionary',
  'translate',
  'tts',
  'proofread',
];
const V3_TOOLBAR = V2_TOOLBAR.toSpliced(4, 0, 'websearch');

const importService = async (webSearch: boolean) => {
  fork.webSearch = webSearch;
  vi.resetModules();
  return import('@/services/settingsService');
};

const makeSettings = (
  globalViewSettings: Record<string, unknown>,
  forkDefaultsVersion?: number,
): SystemSettings => ({ forkDefaultsVersion, globalViewSettings }) as unknown as SystemSettings;

beforeEach(() => {
  localStorage.clear();
});

describe('migrateForkDefaults: web search step (version 3)', () => {
  it('puts Web Search after Search without touching the saved array', async () => {
    const { migrateForkDefaults } = await importService(true);
    const items = [...V2_TOOLBAR];
    const view = { annotationToolbarItems: items, isGlobal: true, disableClick: false };
    const settings = makeSettings(view, 2);
    expect(migrateForkDefaults(settings, true)).toBe(true);
    expect(settings.globalViewSettings).toEqual({
      annotationToolbarItems: V3_TOOLBAR,
      // Version 1 and 2 steps do not run again.
      isGlobal: true,
      disableClick: false,
    });
    expect(settings.forkDefaultsVersion).toBe(3);
    expect(items).toEqual(V2_TOOLBAR);
    expect(view.annotationToolbarItems).toBe(items);
  });

  it.each([
    [
      'at the end without Search',
      ['copy', 'separator', 'tts'],
      ['copy', 'separator', 'tts', 'websearch'],
    ],
    ['at the end of an empty toolbar', [], ['websearch']],
    ['nowhere when it is there already', ['websearch', 'search'], ['websearch', 'search']],
  ])('goes %s', async (_name, before, after) => {
    const { migrateForkDefaults } = await importService(true);
    const settings = makeSettings({ annotationToolbarItems: before }, 2);
    migrateForkDefaults(settings, false);
    expect(settings.globalViewSettings.annotationToolbarItems).toEqual(after);
    expect(settings.forkDefaultsVersion).toBe(3);
  });

  it('leaves an unset toolbar unset: it follows the default', async () => {
    const { migrateForkDefaults } = await importService(true);
    const settings = makeSettings({ isGlobal: false }, 2);
    expect(migrateForkDefaults(settings, false)).toBe(true);
    expect(settings.globalViewSettings).toEqual({ isGlobal: false });
    expect(settings.forkDefaultsVersion).toBe(3);
  });

  it('runs only once: a tool removed afterwards stays removed', async () => {
    const { migrateForkDefaults } = await importService(true);
    const settings = makeSettings({ annotationToolbarItems: [...V2_TOOLBAR] }, 2);
    migrateForkDefaults(settings, true);
    expect(migrateForkDefaults(settings, true)).toBe(false);
    expect(settings.globalViewSettings.annotationToolbarItems).toEqual(V3_TOOLBAR);

    const removed = makeSettings({ annotationToolbarItems: [...V2_TOOLBAR] }, 3);
    expect(migrateForkDefaults(removed, true)).toBe(false);
    expect(removed.globalViewSettings.annotationToolbarItems).toEqual(V2_TOOLBAR);
  });

  it('a mobile install from before any fork default gets all three steps', async () => {
    const { migrateForkDefaults } = await importService(true);
    const settings = makeSettings({
      annotationToolbarItems: [...V2_TOOLBAR],
      isGlobal: true,
      disableClick: false,
      disableSwipe: true,
    });
    expect(migrateForkDefaults(settings, true)).toBe(true);
    expect(settings.globalViewSettings).toEqual({
      annotationToolbarItems: V3_TOOLBAR,
      isGlobal: false,
      disableClick: true,
      disableSwipe: false,
    });
    expect(settings.forkDefaultsVersion).toBe(3);
  });

  it('switch off: only the version moves', async () => {
    const { migrateForkDefaults } = await importService(false);
    const settings = makeSettings({ annotationToolbarItems: [...V2_TOOLBAR] }, 2);
    expect(migrateForkDefaults(settings, true)).toBe(true);
    expect(settings.globalViewSettings.annotationToolbarItems).toEqual(V2_TOOLBAR);
    expect(settings.forkDefaultsVersion).toBe(3);
  });
});

it('loadSettings adds Web Search to an existing install and writes it back', async () => {
  const { loadSettings } = await importService(true);
  let file = JSON.stringify({
    version: 1,
    kosync: { deviceId: 'k' },
    bookorbit: { deviceId: 'b' },
    replicaDeviceId: 'r',
    forkDefaultsVersion: 2,
    globalViewSettings: { annotationToolbarItems: V2_TOOLBAR },
  });
  const fs = {
    readFile: async (path: string) => {
      if (path !== 'settings.json') throw new Error(`ENOENT: ${path}`);
      return file;
    },
    writeFile: async (path: string, _base: unknown, content: string) => {
      if (path === 'settings.json') file = content;
    },
    getPrefix: async () => 'Books',
  } as unknown as FileSystem;
  const ctx: Context = {
    fs,
    isMobile: true,
    isDesktopApp: false,
    isEink: false,
    isAppDataSandbox: false,
    isIOSApp: false,
  };
  const settings = await loadSettings(ctx);
  for (const s of [settings, JSON.parse(file) as SystemSettings]) {
    expect(s.globalViewSettings.annotationToolbarItems).toEqual(V3_TOOLBAR);
    expect(s.forkDefaultsVersion).toBe(3);
  }
});
