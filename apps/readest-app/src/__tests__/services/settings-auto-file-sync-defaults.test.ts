// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/utils/bridge', () => ({
  getSecureItem: vi.fn(),
  setSecureItem: vi.fn(),
}));

import { SETTINGS_FILENAME } from '@/services/constants';
import { loadSettings, type Context } from '@/services/settingsService';
import type { FileSystem } from '@/types/system';

const makeCtx = (stored: Record<string, unknown>, isMobile: boolean): Context => {
  const files = new Map([[SETTINGS_FILENAME, JSON.stringify({ version: 1, ...stored })]]);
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
  return {
    fs,
    isMobile,
    isDesktopApp: !isMobile,
    isEink: false,
    isAppDataSandbox: false,
    isIOSApp: false,
  };
};

describe('automatic file sync settings', () => {
  it.each([
    false,
    true,
  ])('fills in the defaults for a settings file written before them (mobile: %s)', async (isMobile) => {
    const settings = await loadSettings(makeCtx({ replicaDeviceId: 'r' }, isMobile));
    expect(settings.fileSyncOnLaunch).toBe(true);
    expect(settings.fileSyncIntervalMin).toBe(5);
  });

  it('keeps saved values, including 0 for an interval turned off', async () => {
    const settings = await loadSettings(
      makeCtx({ fileSyncOnLaunch: false, fileSyncIntervalMin: 0 }, false),
    );
    expect(settings.fileSyncOnLaunch).toBe(false);
    expect(settings.fileSyncIntervalMin).toBe(0);
  });
});
