// @vitest-environment happy-dom
import { bookDataStoreHooks } from '@/__tests__/helpers/book-data-store-mock';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// These cases cover the official behavior: the personal fork turns the
// Readest account off (FORK_DISABLE_READEST_ACCOUNT), so switch it back on here.
vi.mock('@/utils/fork', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/fork')>()),
  FORK_DISABLE_READEST_ACCOUNT: false,
  // These cases cover the menu's own layout and zoom buttons, some in a phone-sized
  // window, where the flag moves those rows to the Page View panel; see
  // ViewMenu-fork-page-view.test.tsx.
  FORK_PAGE_VIEW_PANEL: false,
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

describe('ViewMenu fullscreen', () => {
  const requestFullscreen = vi.fn();

  const stubFullscreenApi = (enabled: boolean) => {
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: enabled });
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null });
    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      configurable: true,
      value: requestFullscreen,
    });
  };

  beforeEach(() => {
    vi.clearAllMocks();
    requestFullscreen.mockResolvedValue(undefined);
    stubFullscreenApi(true);
  });

  afterEach(() => {
    cleanup();
    mockAppService.appPlatform = 'web';
  });

  it('offers Fullscreen in a web browser and enters it on tap (#6892)', async () => {
    const closeMenu = vi.fn();
    render(<ViewMenu bookKey='book-1' setIsDropdownOpen={closeMenu} />);

    fireEvent.click(screen.getByRole('menuitem', { name: 'Fullscreen' }));

    await waitFor(() => expect(requestFullscreen).toHaveBeenCalledOnce());
    expect(closeMenu).toHaveBeenCalledWith(false);
  });

  it('hides Fullscreen in browsers without the Fullscreen API', () => {
    stubFullscreenApi(false);
    render(<ViewMenu bookKey='book-1' />);

    expect(screen.queryByRole('menuitem', { name: 'Fullscreen' })).toBeNull();
  });

  it('hides Fullscreen in native mobile webviews', () => {
    mockAppService.appPlatform = 'tauri';
    render(<ViewMenu bookKey='book-1' />);

    expect(screen.queryByRole('menuitem', { name: 'Fullscreen' })).toBeNull();
  });
});

describe('ViewMenu right-to-left pages toggle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSaveViewSettings.mockResolvedValue(undefined);
    mockView.book.dir = undefined;
    mockBookData.isFixedLayout = true;
    mockBookData.bookDoc.dir = undefined;
    mockBookData.bookDoc.rendition = { layout: 'pre-paginated' };
    currentViewSettings.writingMode = 'auto';
    currentViewSettings.vertical = false;
  });

  afterEach(() => {
    cleanup();
  });

  it('shows the toggle for fixed-layout books', () => {
    render(<ViewMenu bookKey='book-1' />);
    expect(screen.getByText('Right-to-Left Pages')).toBeTruthy();
  });

  it('hides the toggle for reflowable books', () => {
    mockBookData.isFixedLayout = false;
    mockBookData.bookDoc.rendition = { layout: 'reflowable' };

    render(<ViewMenu bookKey='book-1' />);
    expect(screen.queryByText('Right-to-Left Pages')).toBeNull();
  });

  it('switches an LTR book to RTL page order and recreates the viewer', async () => {
    render(<ViewMenu bookKey='book-1' />);

    fireEvent.click(screen.getByText('Right-to-Left Pages'));

    await waitFor(() => {
      expect(mockSaveViewSettings).toHaveBeenCalledWith(
        expect.anything(),
        'book-1',
        'writingMode',
        'horizontal-rl',
        true,
      );
      expect(mockView.book.dir).toBe('rtl');
      expect(mockRecreateViewer).toHaveBeenCalledWith(expect.anything(), 'book-1');
    });
  });

  it('switches a native RTL book back to LTR page order', async () => {
    mockBookData.bookDoc.dir = 'rtl';
    mockView.book.dir = 'rtl';

    render(<ViewMenu bookKey='book-1' />);

    fireEvent.click(screen.getByText('Right-to-Left Pages'));

    await waitFor(() => {
      expect(mockSaveViewSettings).toHaveBeenCalledWith(
        expect.anything(),
        'book-1',
        'writingMode',
        'horizontal-tb',
        true,
      );
      expect(mockView.book.dir).toBe('ltr');
      expect(mockRecreateViewer).toHaveBeenCalledWith(expect.anything(), 'book-1');
    });
  });
});

describe('ViewMenu gapless scrolling (#7219)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    currentViewSettings.scrolled = true;
    currentViewSettings.scrolledDirection = 'horizontal';
    currentViewSettings.webtoonMode = false;
    currentViewSettings.zoomLevel = 100;
    mockBookData.isFixedLayout = true;
  });

  afterEach(() => {
    cleanup();
    currentViewSettings.scrolled = false;
    currentViewSettings.scrolledDirection = 'vertical';
    currentViewSettings.webtoonMode = false;
  });

  it('removes the page gap without changing horizontal scrolling', () => {
    render(<ViewMenu bookKey='book-1' />);

    fireEvent.click(screen.getByText('Webtoon Mode'));

    expect(mockView.renderer.setAttribute).toHaveBeenCalledWith('scroll-gap', '0');
    expect(currentViewSettings.scrolledDirection).toBe('horizontal');
    expect(currentViewSettings.webtoonMode).toBe(true);
  });

  it('keeps pages gapless when switching from vertical to horizontal scrolling', () => {
    currentViewSettings.scrolledDirection = 'vertical';
    currentViewSettings.webtoonMode = true;
    render(<ViewMenu bookKey='book-1' />);

    fireEvent.click(screen.getByTitle('Horizontal Scrolling'));

    expect(currentViewSettings.scrolledDirection).toBe('horizontal');
    expect(currentViewSettings.webtoonMode).toBe(true);
    expect(mockView.renderer.setAttribute).not.toHaveBeenCalledWith('scroll-gap', '4');
  });

  it('still enters vertical scrolling when enabled from paginated reading', () => {
    currentViewSettings.scrolled = false;
    render(<ViewMenu bookKey='book-1' />);

    fireEvent.click(screen.getByText('Webtoon Mode'));

    expect(currentViewSettings.scrolled).toBe(true);
    expect(currentViewSettings.scrolledDirection).toBe('vertical');
    expect(mockView.renderer.setAttribute).toHaveBeenCalledWith('scroll-gap', '0');
  });
});

// Menu rows and separators in document order: 'hr' for a separator, else the
// row's label (shortcut hints stripped).
const menuSequence = () =>
  Array.from(document.querySelectorAll('hr, [role="menuitem"], [role="none"]')).map((el) =>
    el.tagName === 'HR' ? 'hr' : (el.textContent ?? '').replace(/Shift\+\w$/, '').trim(),
  );

describe('ViewMenu layout', () => {
  beforeEach(() => {
    currentViewSettings.scrolled = false;
    currentViewSettings.scrolledDirection = 'vertical';
    currentViewSettings.spreadMode = 'auto';
    currentViewSettings.keepCoverSpread = true;
    mockBookData.isFixedLayout = true;
    mockBookData.book.format = 'PDF';
    mockBookData.bookDoc.rendition = { layout: 'pre-paginated' };
  });

  afterEach(() => {
    cleanup();
  });

  it('drops Paragraph and Speed Reading modes for fixed-layout books', () => {
    mockBookData.book.format = 'CBZ';
    render(<ViewMenu bookKey='book-1' />);
    expect(screen.queryByText('Paragraph Mode')).toBeNull();
    expect(screen.queryByText('Speed Reading Mode')).toBeNull();
  });

  it('keeps Speed Reading for a PDF, read in its pages (#8182)', () => {
    render(<ViewMenu bookKey='book-1' />);
    expect(screen.queryByText('Paragraph Mode')).toBeNull();
    expect(screen.getByText('Speed Reading Mode')).toBeTruthy();
  });

  it('keeps Paragraph and Speed Reading modes for reflowable books', () => {
    mockBookData.isFixedLayout = false;
    mockBookData.bookDoc.rendition = { layout: 'reflowable' };
    render(<ViewMenu bookKey='book-1' />);
    expect(screen.getByText('Paragraph Mode')).toBeTruthy();
    expect(screen.getByText('Speed Reading Mode')).toBeTruthy();
  });

  it.each([
    'Vertical Scrolling',
    'Horizontal Scrolling',
  ])('disables Separate Cover Page in %s mode (#7129)', (layout) => {
    render(<ViewMenu bookKey='book-1' />);

    fireEvent.click(screen.getByTitle(layout));

    const separateCoverButton = screen.getByText('Separate Cover Page').closest('button');
    expect(separateCoverButton?.disabled).toBe(true);
  });

  it('groups the image colour toggles after Auto Scroll and Webtoon Mode on its own above sync', () => {
    render(<ViewMenu bookKey='book-1' />);
    const seq = menuSequence();
    const autoScroll = seq.indexOf('Auto Scroll');
    expect(seq.slice(autoScroll, autoScroll + 6)).toEqual([
      'Auto Scroll',
      'Apply Theme Colors',
      'hr',
      'Webtoon Mode',
      'Speed Reading Mode',
      'hr',
    ]);
    expect(seq[autoScroll + 6]).toBe('Sign in to Sync');
  });
});

// #7575: in paginated mode Auto Scroll wipes each page in, down horizontal
// lines and across vertical ones. Fixed-layout books keep it scrolled-only.
describe('ViewMenu Auto Scroll in paginated mode (#7575)', () => {
  // A disabled MenuItem drops its menuitem role, so find it by its label.
  const autoScrollItem = () => screen.getByText('Auto Scroll').closest('button')!;

  beforeEach(() => {
    vi.clearAllMocks();
    currentViewSettings.scrolled = false;
    currentViewSettings.vertical = false;
    mockBookData.isFixedLayout = false;
    mockBookData.bookDoc.rendition = { layout: 'reflowable' };
  });

  afterEach(() => {
    cleanup();
    currentViewSettings.vertical = false;
    mockBookData.isFixedLayout = true;
    mockBookData.bookDoc.rendition = { layout: 'pre-paginated' };
  });

  it('offers Auto Scroll for a paginated horizontal book', () => {
    render(<ViewMenu bookKey='book-1' />);
    expect(autoScrollItem().disabled).toBe(false);
  });

  it('offers Auto Scroll for a paginated vertical book', () => {
    currentViewSettings.vertical = true;
    render(<ViewMenu bookKey='book-1' />);
    expect(autoScrollItem().disabled).toBe(false);
  });

  it('keeps Auto Scroll scrolled-only for fixed-layout books', () => {
    mockBookData.isFixedLayout = true;
    render(<ViewMenu bookKey='book-1' />);
    expect(autoScrollItem().disabled).toBe(true);
  });
});

// #8379: a resize changes a manual zoom's level while the glyphs keep their
// size. An open menu shows the new level and steps from it.
describe('ViewMenu zoom after a resize', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    currentViewSettings.zoomLevel = 150;
  });

  afterEach(() => {
    cleanup();
    currentViewSettings.zoomLevel = 100;
  });

  it('steps from the zoom level a resize left', () => {
    const { rerender } = render(<ViewMenu bookKey='book-1' />);
    expect(screen.getByTitle('Reset Zoom').textContent).toBe('150%');

    // The reader store re-renders the open menu with the held zoom.
    currentViewSettings.zoomLevel = 187.5;
    rerender(<ViewMenu bookKey='book-1' />);
    expect(screen.getByTitle('Reset Zoom').textContent).toBe('188%');

    fireEvent.click(screen.getByTitle('Zoom In'));
    expect(mockView.renderer.setAttribute).toHaveBeenCalledWith('scale-factor', 197.5);
  });
});

// Readest CCL: the page layout picked here is remembered for the current
// display profile (FORK_DISPLAY_PROFILES), alongside the usual writes.
describe('ViewMenu display profile layouts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    currentViewSettings.scrolled = false;
    currentViewSettings.scrolledDirection = 'vertical';
    currentViewSettings.webtoonMode = false;
    currentViewSettings.spreadMode = 'auto';
    mockBookData.isFixedLayout = true;
    mockBookData.bookDoc.rendition = { layout: 'pre-paginated' };
    // The theme store mock reads as an iPhone Duo; a phone-sized window keeps
    // it out of the book pose, where Duo book mode owns the spread.
    vi.stubGlobal('innerWidth', 400);
    vi.stubGlobal('innerHeight', 700);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    currentViewSettings.scrolled = false;
    currentViewSettings.spreadMode = 'auto';
  });

  it('remembers nothing on open', () => {
    render(<ViewMenu bookKey='book-1' />);
    expect(mockRememberProfileLayout).not.toHaveBeenCalled();
  });

  it('remembers Single Page', () => {
    render(<ViewMenu bookKey='book-1' />);
    fireEvent.click(screen.getByTitle('Single Page'));
    expect(mockRememberProfileLayout).toHaveBeenCalledWith({}, 'book-1', { spreadMode: 'none' });
    expect(mockRememberProfileLayout).not.toHaveBeenCalledWith({}, 'book-1', {
      scrolled: expect.anything(),
    });
  });

  it('remembers Vertical Scrolling', () => {
    render(<ViewMenu bookKey='book-1' />);
    fireEvent.click(screen.getByTitle('Vertical Scrolling'));
    expect(mockRememberProfileLayout).toHaveBeenCalledWith({}, 'book-1', { scrolled: true });
  });

  it('remembers leaving scrolled mode for a spread', () => {
    currentViewSettings.scrolled = true;
    currentViewSettings.spreadMode = 'none';
    render(<ViewMenu bookKey='book-1' />);
    fireEvent.click(screen.getByTitle('Auto Spread'));
    expect(mockRememberProfileLayout).toHaveBeenCalledWith({}, 'book-1', { spreadMode: 'auto' });
    expect(mockRememberProfileLayout).toHaveBeenCalledWith({}, 'book-1', { scrolled: false });
  });
});

// Readest CCL (FORK_WRITING_MODE_TOGGLE): one tap between vertical and
// horizontal text, for the reflowable books the Layout panel offers Writing
// Mode for, through the same applyWritingMode the panel uses.
describe('ViewMenu vertical text toggle', () => {
  const bookDoc = mockBookData.bookDoc as typeof mockBookData.bookDoc & {
    metadata?: { language: string };
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockBookData.isFixedLayout = false;
    mockBookData.book.format = 'EPUB';
    bookDoc.rendition = { layout: 'reflowable' };
    bookDoc.metadata = { language: 'zh-TW' };
    currentViewSettings.writingMode = 'auto';
    currentViewSettings.vertical = true;
  });

  afterEach(() => {
    cleanup();
    mockBookData.isFixedLayout = true;
    mockBookData.book.format = 'PDF';
    bookDoc.rendition = { layout: 'pre-paginated' };
    delete bookDoc.metadata;
    currentViewSettings.vertical = false;
  });

  it('shows vertical text as checked and switches it to horizontal', () => {
    render(<ViewMenu bookKey='book-1' />);
    const item = screen.getByRole('menuitem', { name: /Vertical Text/ });
    expect(item.querySelector('svg')).toBeTruthy();
    fireEvent.click(item);
    expect(mockApplyWritingMode).toHaveBeenCalledWith({}, 'book-1', 'horizontal-tb');
  });

  it('switches horizontal text to vertical', () => {
    currentViewSettings.vertical = false;
    render(<ViewMenu bookKey='book-1' />);
    const item = screen.getByRole('menuitem', { name: /Vertical Text/ });
    expect(item.querySelector('svg')).toBeNull();
    fireEvent.click(item);
    expect(mockApplyWritingMode).toHaveBeenCalledWith({}, 'book-1', 'vertical-rl');
  });

  it('is not offered for fixed-layout books', () => {
    mockBookData.isFixedLayout = true;
    mockBookData.book.format = 'PDF';
    render(<ViewMenu bookKey='book-1' />);
    expect(screen.queryByText('Vertical Text')).toBeNull();
  });

  it('is not offered for a book in a horizontal-only language', () => {
    bookDoc.metadata = { language: 'en' };
    render(<ViewMenu bookKey='book-1' />);
    expect(screen.queryByText('Vertical Text')).toBeNull();
  });
});
