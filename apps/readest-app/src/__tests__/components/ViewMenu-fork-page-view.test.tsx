// @vitest-environment happy-dom
import { bookDataStoreHooks } from '@/__tests__/helpers/book-data-store-mock';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ pageView: true }));

vi.mock('@/utils/fork', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/fork')>()),
  get FORK_PAGE_VIEW_PANEL() {
    return h.pageView;
  },
}));

import ViewMenu from '@/app/reader/components/ViewMenu';

const mockView = {
  book: { dir: undefined as string | undefined },
  renderer: {
    setAttribute: vi.fn(),
    getAttribute: vi.fn(() => null),
    setStyles: undefined,
  },
};

const mockBookData = {
  isFixedLayout: true,
  book: { format: 'PDF' },
  bookDoc: {
    dir: undefined as string | undefined,
    rendition: { layout: 'pre-paginated' },
    sections: [{ pageSpread: '' }],
  },
};

const currentViewSettings = {
  scrolled: false,
  scrolledDirection: 'vertical',
  webtoonMode: false,
  paragraphMode: { enabled: false },
  zoomLevel: 100,
  contrast: 100,
  zoomMode: 'fit-page',
  spreadMode: 'auto',
  keepCoverSpread: true,
  invertImgColorInDark: false,
  applyThemeToPDF: false,
  vertical: false,
  writingMode: 'auto',
};

const mockRecreateViewer = vi.fn();
const mockSaveViewSettings = vi.fn().mockResolvedValue(undefined);
const mockAppService = {
  appPlatform: 'web',
  isMobile: false,
  hasWindow: false,
  hasAmbientLightSensor: false,
  supportsCanvasContext2DFilter: true,
};

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock('@/context/EnvContext', () => ({
  useEnv: () => ({
    envConfig: {},
    appService: mockAppService,
  }),
}));
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: null }),
}));
vi.mock('@/store/themeStore', () => {
  const useThemeStore = () => ({
    themeMode: 'auto',
    isDarkMode: false,
    setThemeMode: vi.fn(),
  });
  useThemeStore.getState = () => ({ isIPhoneDuo: false, duoFold: null });
  return { useThemeStore };
});
vi.mock('@/store/readerStore', () => ({
  useReaderStore: () => ({
    getView: () => mockView,
    getViewSettings: () => currentViewSettings,
    getViewState: () => ({}),
    getProgress: () => null,
    setViewSettings: vi.fn(),
    recreateViewer: mockRecreateViewer,
  }),
}));
vi.mock('@/store/bookDataStore', () => ({
  ...bookDataStoreHooks(() => ({
    getConfig: () => ({}),
    getBookData: () => mockBookData,
  })),
}));
vi.mock('@/store/settingsStore', () => {
  const useSettingsStore = () => ({
    setSettingsDialogOpen: vi.fn(),
    setSettingsDialogBookKey: vi.fn(),
  });
  useSettingsStore.getState = () => ({ settings: { alwaysShowStatusBar: false } });
  return { useSettingsStore };
});
vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (key: string) => key,
}));
vi.mock('@/hooks/useResponsiveSize', () => ({
  useResponsiveSize: (n: number) => n,
}));
vi.mock('@/helpers/settings', () => ({
  saveViewSettings: (...args: unknown[]) => mockSaveViewSettings(...args),
}));
const mockRememberProfileLayout = vi.fn();
vi.mock('@/helpers/displayProfile', () => ({
  rememberProfileLayout: (...args: unknown[]) => mockRememberProfileLayout(...args),
}));
vi.mock('@/components/vocabulary/VocabularyDialog', () => ({
  setVocabularyDialogVisible: vi.fn(),
}));
vi.mock('@/services/constants', () => ({
  MAX_ZOOM_LEVEL: 200,
  MIN_ZOOM_LEVEL: 50,
  ZOOM_STEP: 10,
  MAX_CONTRAST: 200,
  MIN_CONTRAST: 50,
  CONTRAST_STEP: 10,
  MIGHT_BE_RTL_LANGS: ['zh', 'ja', 'ko'],
}));
vi.mock('@/utils/style', () => ({ getStyles: vi.fn() }));
const mockApplyWritingMode = vi.fn().mockResolvedValue(undefined);
vi.mock('@/app/reader/utils/writingMode', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/app/reader/utils/writingMode')>()),
  applyWritingMode: (...args: unknown[]) => mockApplyWritingMode(...args),
}));
vi.mock('@/utils/misc', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/misc')>()),
  isCJKEnv: () => false,
}));
vi.mock('@/utils/nav', () => ({ navigateToLogin: vi.fn() }));
vi.mock('@/app/reader/hooks/useCapturedTurn', () => ({ applyPageTurnAttributes: vi.fn() }));
vi.mock('@/utils/config', () => ({ getMaxInlineSize: () => 720 }));
vi.mock('@/utils/ambientLight', () => ({ nextThemeMode: (mode: string) => mode }));
vi.mock('@/utils/window', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/window')>()),
  tauriHandleToggleFullScreen: vi.fn(),
}));

const setViewport = (width: number, height: number) => {
  Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: height, configurable: true });
};

const renderMenu = () => render(<ViewMenu bookKey='book-1' />);

// Readest CCL (FORK_PAGE_VIEW_PANEL): the mobile footer's Page View panel holds
// these controls, so the menu does not repeat them there.
describe('ViewMenu rows the Page View panel took over', () => {
  // One button from each of the three icon rows, and both halves of the third.
  const moved = ['Zoom In', 'Increase Contrast', 'Single Page', 'Fit Width'];

  beforeEach(() => {
    vi.clearAllMocks();
    h.pageView = true;
    mockAppService.isMobile = false;
    setViewport(1024, 768);
  });

  afterEach(() => {
    cleanup();
  });

  it('leaves the four moved rows to the Page View panel under the mobile footer', () => {
    setViewport(475, 751);
    renderMenu();
    for (const title of moved) expect(screen.queryByTitle(title)).toBeNull();
    expect(screen.queryByText('Lock Horizontal Panning')).toBeNull();
    expect(screen.getByText('Separate Cover Page')).toBeTruthy();
    expect(screen.getByText('Right-to-Left Pages')).toBeTruthy();
  });

  it('hides them for a mobile app in landscape too', () => {
    setViewport(933, 704);
    mockAppService.isMobile = true;
    renderMenu();
    expect(screen.queryByTitle('Zoom In')).toBeNull();
  });

  it('keeps every row under the desktop footer, and with the flag off', () => {
    setViewport(1024, 768);
    renderMenu();
    for (const title of moved) expect(screen.getByTitle(title)).toBeTruthy();
    expect(screen.getByText('Lock Horizontal Panning')).toBeTruthy();
    cleanup();
    h.pageView = false;
    setViewport(475, 751);
    renderMenu();
    expect(screen.getByTitle('Zoom In')).toBeTruthy();
  });
});
