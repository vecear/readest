// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EnvConfigType } from '@/services/environment';
import type { BookConfig, ViewSettings } from '@/types/book';
import type { SystemSettings } from '@/types/settings';
import { useBookDataStore } from '@/store/bookDataStore';
import { useReaderStore } from '@/store/readerStore';
import { useSettingsStore } from '@/store/settingsStore';
import { applyProfileLayout, rememberProfileLayout } from '@/helpers/displayProfile';
import {
  clearAppliedProfileLayout,
  getAppliedProfileLayout,
  setAppliedProfileLayout,
} from '@/utils/displayProfile';

vi.mock('@/services/environment', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/environment')>()),
  getInitializedAppService: () => ({ isMobileApp: true }),
}));

const appService = { saveSettings: vi.fn(async () => {}) };
const envConfig = { getAppService: async () => appService } as unknown as EnvConfigType;

const BASE = { scrolled: false, animated: true, spreadMode: 'auto', maxColumnCount: 2 };

const setViewport = (width: number, height: number) => {
  vi.stubGlobal('innerWidth', width);
  vi.stubGlobal('innerHeight', height);
};

const openBook = (id: string, isFixedLayout: boolean, viewSettings: Partial<ViewSettings>) => {
  const key = `${id}-1`;
  useBookDataStore.setState((state) => ({
    booksData: {
      ...state.booksData,
      [id]: {
        id,
        isFixedLayout,
        config: { viewSettings: { ...BASE }, updatedAt: 0 } as unknown as BookConfig,
      } as never,
    },
  }));
  useReaderStore.setState((state) => ({
    viewStates: {
      ...state.viewStates,
      [key]: { key, isPrimary: true, viewSettings: { ...BASE, ...viewSettings } } as never,
    },
  }));
  return key;
};

const settings = () => useSettingsStore.getState().settings;

beforeEach(() => {
  appService.saveSettings.mockClear();
  useSettingsStore.setState({
    settings: { version: 1, globalViewSettings: { ...BASE } } as unknown as SystemSettings,
  });
  useBookDataStore.setState({ booksData: {} });
  useReaderStore.setState({ viewStates: {} });
});

afterEach(() => {
  vi.unstubAllGlobals();
  for (const key of ['pdf-1', 'epub-1']) clearAppliedProfileLayout(key);
});

describe('rememberProfileLayout', () => {
  it('writes the current profile and book kind slot and saves the settings', async () => {
    setViewport(412, 915);
    const key = openBook('pdf', true, {});
    await rememberProfileLayout(envConfig, key, { scrolled: false });

    expect(settings().displayProfileLayouts).toEqual({ compact: { fixed: { scrolled: false } } });
    expect(appService.saveSettings).toHaveBeenCalledWith(settings());
  });

  it('leaves the other slots alone', async () => {
    useSettingsStore.setState({
      settings: {
        ...settings(),
        displayProfileLayouts: {
          compact: { fixed: { scrolled: true }, reflow: { maxColumnCount: 1 } },
          'expanded-landscape': { fixed: { animated: true } },
        },
      },
    });
    setViewport(1000, 800);
    const key = openBook('epub', false, {});
    await rememberProfileLayout(envConfig, key, { scrolled: true, zoomLevel: 3 } as never);

    expect(settings().displayProfileLayouts).toEqual({
      compact: { fixed: { scrolled: true }, reflow: { maxColumnCount: 1 } },
      'expanded-landscape': { fixed: { animated: true }, reflow: { scrolled: true } },
    });
  });

  it('does not touch the global or per-book view settings', async () => {
    setViewport(412, 915);
    const key = openBook('pdf', true, {});
    await rememberProfileLayout(envConfig, key, { spreadMode: 'none' });

    expect(settings().globalViewSettings).toEqual(BASE);
    expect(useBookDataStore.getState().booksData['pdf']!.config?.viewSettings).toEqual(BASE);
  });

  it('does nothing for an unknown book or an empty layout', async () => {
    setViewport(412, 915);
    await rememberProfileLayout(envConfig, 'none-1', { scrolled: true });
    await rememberProfileLayout(envConfig, openBook('pdf', true, {}), {});
    expect(settings().displayProfileLayouts).toBeUndefined();
    expect(appService.saveSettings).not.toHaveBeenCalled();
  });
});

describe('applyProfileLayout', () => {
  it('switches the open book to the new profile layout without remembering it', () => {
    setViewport(412, 915);
    const key = openBook('pdf', true, { scrolled: true, spreadMode: 'none' });
    setAppliedProfileLayout(key, 'compact', { scrolled: true, spreadMode: 'none' });

    // Unfold and hold it wide.
    setViewport(1000, 800);
    const next = applyProfileLayout(key);

    expect(next).toMatchObject({ scrolled: false, spreadMode: 'auto', animated: true });
    expect(useReaderStore.getState().getViewSettings(key)).toMatchObject({
      scrolled: false,
      spreadMode: 'auto',
      animated: true,
    });
    expect(getAppliedProfileLayout(key)?.profile).toBe('expanded-landscape');
    expect(settings().displayProfileLayouts).toBeUndefined();
    expect(appService.saveSettings).not.toHaveBeenCalled();
    expect(settings().globalViewSettings).toEqual(BASE);
  });

  it('keeps the profile layout out of the book config', () => {
    setViewport(412, 915);
    const key = openBook('pdf', true, { scrolled: true, spreadMode: 'none' });
    setAppliedProfileLayout(key, 'compact', { scrolled: true, spreadMode: 'none' });
    setViewport(800, 1000);
    useSettingsStore.setState({
      settings: {
        ...settings(),
        displayProfileLayouts: { 'expanded-portrait': { fixed: { animated: false } } },
      },
    });
    applyProfileLayout(key);

    expect(useReaderStore.getState().getViewSettings(key)?.animated).toBe(false);
    expect(useBookDataStore.getState().booksData['pdf']!.config?.viewSettings).toEqual(BASE);
  });

  it('puts back the book settings for a field the new profile does not set', () => {
    setViewport(412, 915);
    useSettingsStore.setState({
      settings: {
        ...settings(),
        displayProfileLayouts: { compact: { reflow: { scrolled: true, maxColumnCount: 1 } } },
      },
    });
    const key = openBook('epub', false, { scrolled: true, maxColumnCount: 1 });
    setAppliedProfileLayout(key, 'compact', { scrolled: true, maxColumnCount: 1 });

    setViewport(1000, 800);
    const next = applyProfileLayout(key);

    expect(next).toMatchObject({ scrolled: false, maxColumnCount: 2 });
  });

  it('does nothing while the profile stays the same', () => {
    setViewport(412, 915);
    const key = openBook('pdf', true, { scrolled: false });
    setAppliedProfileLayout(key, 'compact', { scrolled: true, spreadMode: 'none' });

    setViewport(420, 900);
    expect(applyProfileLayout(key)).toBeNull();
    expect(useReaderStore.getState().getViewSettings(key)?.scrolled).toBe(false);
  });

  it('does nothing for a book opened without a profile', () => {
    setViewport(1000, 800);
    const key = openBook('pdf', true, { scrolled: true });
    expect(applyProfileLayout(key)).toBeNull();
  });
});
