import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ViewSettings } from '@/types/book';
import type { SystemSettings } from '@/types/settings';
import type { FileSystem } from '@/types/system';
import { DEFAULT_SYSTEM_SETTINGS } from '@/services/constants';
import { getDefaultViewSettings } from '@/services/settingsService';
import { useSettingsStore } from '@/store/settingsStore';
import ControlPanel from '@/components/settings/ControlPanel';
import { rememberProfileLayout } from '@/helpers/displayProfile';

const storageKey = 'control-panel-update-reset';
const defaultViewSettings = getDefaultViewSettings({
  fs: {} as FileSystem,
  isMobile: false,
  isEink: false,
  isAppDataSandbox: false,
});
const appService = {
  isMobileApp: false,
  hasUpdater: true,
  supportsViewTransitionGroup: true,
  getDefaultViewSettings: () => defaultViewSettings,
  saveSettings: async (settings: SystemSettings) => {
    localStorage.setItem(storageKey, JSON.stringify(settings));
  },
};

// The cases below change the settings of all books, the upstream default scope.
vi.mock('@/utils/fork', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/fork')>()),
  FORK_SETTINGS_PER_BOOK_DEFAULT: false,
}));
vi.mock('@/context/EnvContext', () => ({
  useEnv: () => ({ envConfig: { getAppService: async () => appService }, appService }),
}));
vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (s: string) => s,
}));

const readerState = {
  bookKeys: [] as string[],
  getView: () => null,
  getViews: () => [],
  getViewSettings: (): ViewSettings | undefined => undefined,
  getViewState: () => undefined,
  setViewSettings: vi.fn(),
  recreateViewer: vi.fn(),
};
vi.mock('@/store/readerStore', () => ({
  useReaderStore: Object.assign(() => readerState, { getState: () => readerState }),
}));
const bookState = {
  getBookData: () => undefined,
  getConfig: () => undefined,
  saveConfig: vi.fn(),
};
vi.mock('@/store/bookDataStore', () => ({
  useBookDataStore: Object.assign(() => bookState, { getState: () => bookState }),
}));
vi.mock('@/hooks/useEinkMode', () => ({
  useEinkMode: () => ({ applyEinkMode: vi.fn() }),
}));
const platform = vi.hoisted(() => ({ tauri: false }));
vi.mock('@/services/environment', () => ({
  isTauriAppPlatform: () => platform.tauri,
  getInitializedAppService: () => null,
}));
vi.mock('@/utils/share', () => ({ canShareText: () => true }));
// Readest CCL: display profile layouts are covered by ControlPanelScrolledMode.
vi.mock('@/helpers/displayProfile', () => ({ rememberProfileLayout: vi.fn() }));
vi.mock('@/utils/telemetry', () => ({ optInTelemetry: vi.fn(), optOutTelemetry: vi.fn() }));
vi.mock('@/components/settings/PageTurnerSettings', () => ({ default: () => null }));
vi.mock('@/utils/style', () => ({ getStyles: () => '', applyTranslationStyle: vi.fn() }));
vi.mock('@/hooks/useDuoPose', () => ({
  getCurrentRendererLayout: () => ({ spreadMode: 'auto' }),
}));
vi.mock('@/app/reader/hooks/useCapturedTurn', () => ({ applyPageTurnAttributes: vi.fn() }));

const autoCheckSwitch = () =>
  screen.getByRole<HTMLInputElement>('checkbox', { name: /^Check Updates on Start/ });
const nightlySwitch = () =>
  screen.getByRole<HTMLInputElement>('checkbox', { name: /^Nightly Builds/ });
const savedSettings = (): SystemSettings => JSON.parse(localStorage.getItem(storageKey)!);

beforeEach(() => {
  appService.hasUpdater = true;
  platform.tauri = false;
  useSettingsStore.setState({
    settings: {
      ...DEFAULT_SYSTEM_SETTINGS,
      globalViewSettings: { ...defaultViewSettings },
      autoCheckUpdates: false,
      updateChannel: 'nightly',
      telemetryEnabled: false,
      gamepadEnabled: false,
    } as SystemSettings,
  });
});

afterEach(() => {
  cleanup();
  localStorage.removeItem(storageKey);
});

describe('Behavior update settings reset', () => {
  it('restores the update defaults in the controls and persisted settings', async () => {
    const registerReset = vi.fn<(reset: () => void) => void>();
    const panel = render(<ControlPanel bookKey='' onRegisterReset={registerReset} />);
    expect(autoCheckSwitch().checked).toBe(false);
    expect(nightlySwitch().checked).toBe(true);

    await act(async () => registerReset.mock.calls[0]![0]());

    expect.soft(autoCheckSwitch().checked).toBe(true);
    expect.soft(nightlySwitch().checked).toBe(false);
    expect.soft(savedSettings()).toMatchObject({
      autoCheckUpdates: true,
      updateChannel: 'stable',
      telemetryEnabled: false,
      gamepadEnabled: false,
    });

    panel.unmount();
    useSettingsStore.setState({ settings: savedSettings() });
    render(<ControlPanel bookKey='' onRegisterReset={() => {}} />);
    expect(autoCheckSwitch().checked).toBe(true);
    expect(nightlySwitch().checked).toBe(false);
  });

  it('resets preferences changed after the reset callback was registered', async () => {
    useSettingsStore.getState().setSettings({
      ...useSettingsStore.getState().settings,
      autoCheckUpdates: true,
      updateChannel: 'stable',
    });
    const registerReset = vi.fn<(reset: () => void) => void>();
    render(<ControlPanel bookKey='' onRegisterReset={registerReset} />);

    await act(async () => {
      fireEvent.click(autoCheckSwitch());
      fireEvent.click(nightlySwitch());
    });
    expect(autoCheckSwitch().checked).toBe(false);
    expect(nightlySwitch().checked).toBe(true);

    await act(async () => registerReset.mock.calls[0]![0]());
    await act(async () => registerReset.mock.calls[0]![0]());

    expect(autoCheckSwitch().checked).toBe(true);
    expect(nightlySwitch().checked).toBe(false);
    expect(savedSettings()).toMatchObject({ autoCheckUpdates: true, updateChannel: 'stable' });
  });

  it('leaves update preferences alone when the app has no updater', async () => {
    appService.hasUpdater = false;
    const registerReset = vi.fn<(reset: () => void) => void>();
    render(<ControlPanel bookKey='' onRegisterReset={registerReset} />);
    expect(screen.queryByRole('checkbox', { name: /^Nightly Builds/ })).toBeNull();

    await act(async () => registerReset.mock.calls[0]![0]());

    expect(savedSettings()).toMatchObject({ autoCheckUpdates: false, updateChannel: 'nightly' });
  });
});

describe('Behavior animation reset', () => {
  it.each([
    'slide',
    'curl',
  ] as const)('restores the push animation style from %s', async (style) => {
    useSettingsStore.setState({
      settings: {
        ...useSettingsStore.getState().settings,
        globalViewSettings: { ...defaultViewSettings, animated: true, pageTurnStyle: style },
      },
    });
    const registerReset = vi.fn<(reset: () => void) => void>();
    render(<ControlPanel bookKey='' onRegisterReset={registerReset} />);
    const styleSelect = () =>
      screen.getByRole<HTMLSelectElement>('combobox', { name: 'Animation Style' });
    expect(styleSelect().value).toBe(style);

    await act(async () => registerReset.mock.calls[0]![0]());

    expect(styleSelect().value).toBe('push');
    expect(savedSettings().globalViewSettings).toMatchObject({
      animated: false,
      pageTurnStyle: 'push',
    });
  });
});

describe('Animation style options', () => {
  const useStyle = (style: 'curl' | 'flip') =>
    useSettingsStore.setState({
      settings: {
        ...useSettingsStore.getState().settings,
        globalViewSettings: { ...defaultViewSettings, animated: true, pageTurnStyle: style },
      },
    });
  const styleSelect = () =>
    screen.getByRole<HTMLSelectElement>('combobox', { name: 'Animation Style' });
  const styleValues = () => Array.from(styleSelect().options, (option) => option.value);

  it('offers Page Flip in the apps', () => {
    platform.tauri = true;
    useStyle('flip');
    render(<ControlPanel bookKey='' onRegisterReset={() => {}} />);
    expect(styleValues()).toEqual(['push', 'slide', 'curl', 'flip']);
    expect(styleSelect().value).toBe('flip');
  });

  // Another device can sync Page Flip here; it turns as Page Curl, so the
  // select shows that rather than Push.
  it('shows a synced Page Flip as Page Curl on the web', () => {
    useStyle('flip');
    render(<ControlPanel bookKey='' onRegisterReset={() => {}} />);
    expect(styleValues()).toEqual(['push', 'slide', 'curl']);
    expect(styleSelect().value).toBe('curl');
  });
});

// Readest CCL: a display profile can turn the animation off in an open book's
// view settings alone; opening the panel must not make that the global value.
describe('Paging Animation and the global settings', () => {
  const globalAnimated = () => useSettingsStore.getState().settings.globalViewSettings.animated;
  const openPanel = async (bookAnimated: boolean, globalValue = true) => {
    const registerReset = vi.fn<(reset: () => void) => void>();
    const viewSettings = { ...defaultViewSettings, animated: bookAnimated };
    vi.spyOn(readerState, 'getViewSettings').mockReturnValue(viewSettings);
    readerState.bookKeys = ['book-1'];
    const { settings } = useSettingsStore.getState();
    useSettingsStore.setState({
      settings: {
        ...settings,
        globalViewSettings: { ...settings.globalViewSettings, animated: globalValue },
      },
    });
    await act(async () => {
      render(<ControlPanel bookKey='book-1' onRegisterReset={registerReset} />);
    });
    return () => act(async () => registerReset.mock.calls[0]![0]());
  };

  afterEach(() => {
    readerState.bookKeys = [];
    vi.restoreAllMocks();
  });

  it('keeps the global value when the panel opens on a book that differs', async () => {
    await openPanel(false);
    expect(globalAnimated()).toBe(true);
  });

  it('saves the global value when the reader toggles it', async () => {
    await openPanel(true);
    await act(async () => {
      fireEvent.click(screen.getByRole('checkbox', { name: 'Paging Animation' }));
    });
    expect(globalAnimated()).toBe(false);
  });

  const defaultAnimated = defaultViewSettings.animated;

  it('resets the global value when the book already holds the default', async () => {
    const reset = await openPanel(defaultAnimated, !defaultAnimated);
    expect(globalAnimated()).toBe(!defaultAnimated);
    await reset();
    expect(globalAnimated()).toBe(defaultAnimated);
  });

  it('remembers the default for the display profile when a reset changes the book', async () => {
    const reset = await openPanel(!defaultAnimated, !defaultAnimated);
    vi.mocked(rememberProfileLayout).mockClear();
    await reset();
    expect(globalAnimated()).toBe(defaultAnimated);
    expect(rememberProfileLayout).toHaveBeenCalledWith(expect.anything(), 'book-1', {
      animated: defaultAnimated,
    });
  });
});
