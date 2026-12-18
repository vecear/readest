// @vitest-environment happy-dom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));
const platform = vi.hoisted(() => ({
  isMobile: false,
  isMobileApp: false,
  isWindowsApp: false,
  hasOrientationLock: false,
}));
const view = vi.hoisted(() => ({ disableClick: true, disableSwipe: false }));

vi.mock('@/context/EnvContext', () => ({
  useEnv: () => ({ envConfig: {}, appService: { ...platform } }),
}));
vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (s: string) => s,
}));
vi.mock('@/store/readerStore', () => ({
  useReaderStore: () => ({
    getView: () => null,
    getViews: () => [],
    getViewSettings: () => ({
      scrolled: false,
      noContinuousScroll: false,
      screenOrientation: 'auto',
      ...view,
    }),
    recreateViewer: vi.fn(),
  }),
}));
vi.mock('@/store/bookDataStore', () => ({
  useBookDataStore: () => ({
    getBookData: () => ({ isFixedLayout: true, book: { format: 'PDF' } }),
  }),
}));
vi.mock('@/store/settingsStore', () => ({
  useSettingsStore: () => ({ settings: { globalViewSettings: {} } }),
}));
vi.mock('@/hooks/useResetSettings', () => ({
  useResetViewSettings: () => vi.fn(),
}));
vi.mock('@/hooks/useEinkMode', () => ({
  useEinkMode: () => ({ applyEinkMode: vi.fn() }),
}));
vi.mock('@/helpers/settings', () => ({
  saveViewSettings: vi.fn(),
  saveSysSettings: vi.fn(),
}));
vi.mock('@/services/environment', () => ({
  isTauriAppPlatform: () => false,
}));
vi.mock('@/utils/share', () => ({ canShareText: () => true }));
vi.mock('@/services/dictionaries/systemDictionary', () => ({
  isSystemDictionarySupported: () => false,
}));
vi.mock('@/utils/telemetry', () => ({
  optInTelemetry: vi.fn(),
  optOutTelemetry: vi.fn(),
}));
vi.mock('@/components/settings/PageTurnerSettings', () => ({ default: () => null }));
vi.mock('@/utils/style', () => ({ getStyles: () => '' }));
vi.mock('@/hooks/useDuoPose', () => ({
  getCurrentRendererLayout: () => ({ spreadMode: 'auto' }),
}));
vi.mock('@/utils/config', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/config')>()),
  getMaxInlineSize: () => 720,
}));
vi.mock('@/app/reader/hooks/useCapturedTurn', () => ({
  applyPageTurnAttributes: vi.fn(),
}));

import ControlPanel from '@/components/settings/ControlPanel';

const switchFor = (label: string) =>
  screen.getByText(label).closest('label')?.querySelector('input') as
    | HTMLInputElement
    | null
    | undefined;

afterEach(() => {
  cleanup();
  platform.isMobile = false;
  platform.isMobileApp = false;
  view.disableClick = true;
  view.disableSwipe = false;
});

describe('Pagination gestures in Settings (Readest CCL)', () => {
  it('desktop hides the click and swipe page-turn switches', () => {
    render(<ControlPanel bookKey='test' onRegisterReset={() => {}} />);
    expect(screen.queryByText('Click to Paginate')).toBeNull();
    expect(screen.queryByText('Swipe to Paginate')).toBeNull();
    expect(screen.queryByText('Click Both Sides')).toBeNull();
    expect(screen.queryByText('Swap Click Sides')).toBeNull();
    // Unrelated pagination rows stay.
    expect(screen.getByText('Disable Double Click')).toBeTruthy();
    expect(screen.getByText('Show Page Navigation Buttons')).toBeTruthy();
  });

  it('mobile shows both switches with the new defaults: tap off, swipe on', () => {
    platform.isMobile = true;
    platform.isMobileApp = true;
    render(<ControlPanel bookKey='test' onRegisterReset={() => {}} />);
    expect(switchFor('Tap to Paginate')?.checked).toBe(false);
    expect(switchFor('Swipe to Paginate')?.checked).toBe(true);
    expect(screen.getByText('Tap Both Sides')).toBeTruthy();
    expect(screen.getByText('Swap Tap Sides')).toBeTruthy();
  });
});
