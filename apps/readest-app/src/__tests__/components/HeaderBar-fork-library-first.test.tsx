// @vitest-environment happy-dom
import { bookDataStoreHooks } from '@/__tests__/helpers/book-data-store-mock';
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import HeaderBar from '@/app/reader/components/HeaderBar';

// Personal fork switch, read through a getter so each test picks the order.
// `undefined` leaves the value the fork ships with.
const fork = vi.hoisted(() => ({ libraryFirst: undefined as boolean | undefined }));
vi.mock('@/utils/fork', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/fork')>();
  return {
    ...actual,
    get FORK_HEADER_LIBRARY_FIRST() {
      return fork.libraryFirst ?? actual.FORK_HEADER_LIBRARY_FIRST;
    },
  };
});

class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (key: string) => key,
}));

const useEnvMock = vi.fn();
vi.mock('@/context/EnvContext', () => ({
  useEnv: () => useEnvMock(),
}));

vi.mock('@/store/settingsStore', () => ({
  useSettingsStore: () => ({
    settings: { globalReadSettings: { highlightStyle: 'highlight', highlightStyles: {} } },
  }),
}));
vi.mock('@/store/themeStore', () => ({
  useThemeStore: () => ({
    isDarkMode: false,
    systemUIVisible: true,
    statusBarHeight: 0,
    isIPhoneDuo: false,
  }),
}));
let isSideBarVisible = false;
vi.mock('@/store/sidebarStore', () => ({
  useSidebarStore: () => ({ isSideBarVisible, getIsSideBarVisible: () => isSideBarVisible }),
}));
vi.mock('@/store/readerStore', () => ({
  useReaderStore: () => ({
    bookKeys: ['book-1'],
    hoveredBookKey: 'book-1',
    getView: () => null,
    getViewSettings: () => ({ enableAnnotationQuickActions: false }),
    setHoveredBookKey: vi.fn(),
  }),
}));
vi.mock('@/store/bookDataStore', () => ({
  ...bookDataStoreHooks(() => ({ getBookData: () => null, getConfig: () => null })),
}));
vi.mock('@/store/trafficLightStore', () => ({
  useTrafficLightStore: () => ({
    trafficLightInFullscreen: false,
    setTrafficLightVisibility: vi.fn(),
  }),
}));
vi.mock('@/hooks/useTrafficLight', () => ({
  useTrafficLight: () => ({ isTrafficLightVisible: false }),
}));
vi.mock('@/hooks/useResponsiveSize', () => ({ useResponsiveSize: (n: number) => n }));
vi.mock('@/app/reader/hooks/useSpatialNavigation', () => ({ useSpatialNavigation: () => {} }));
vi.mock('@/utils/insets', () => ({
  getHeaderTriggerHeight: () => 0,
  getHorizontalInsetStyle: () => ({}),
}));
vi.mock('@/helpers/settings', () => ({ saveViewSettings: vi.fn() }));

vi.mock('@/app/reader/components/SidebarToggler', () => ({
  default: () => <button type='button'>sidebar-toggler</button>,
}));
vi.mock('@/app/reader/components/BookmarkToggler', () => ({
  default: () => <button type='button'>bookmark-toggler</button>,
}));
vi.mock('@/app/reader/components/NotebookToggler', () => ({ default: () => null }));
vi.mock('@/app/reader/components/TranslationToggler', () => ({ default: () => null }));
vi.mock('@/app/reader/components/ViewMenu', () => ({ default: () => null }));
vi.mock('@/app/reader/components/SyncInfoDialog', () => ({ default: () => null }));
vi.mock('@/components/WindowButtons', () => ({ default: () => null }));
vi.mock('@/components/Dropdown', () => ({ default: () => null }));
vi.mock('@/components/ModalPortal', () => ({ default: () => null }));

const setViewport = (width: number, height: number) => {
  Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: height, configurable: true });
};

const insets = { top: 0, right: 0, bottom: 0, left: 0 };

/** Titles (or stub text) of the leading buttons of the header's start group. */
const leadingButtons = (count: number) => {
  const { container } = render(
    <HeaderBar
      bookKey='book-1'
      bookTitle='Book'
      isTopLeft={false}
      isHoveredAnim={false}
      gridInsets={insets}
      screenInsets={insets}
      onCloseBook={vi.fn()}
      onGoToLibrary={vi.fn()}
    />,
  );
  return [...container.querySelectorAll('.header-tools-start button')]
    .slice(0, count)
    .map((el) => el.getAttribute('title') ?? el.textContent);
};

const desktop = () => {
  useEnvMock.mockReturnValue({ envConfig: {}, appService: { isMobile: false } });
  setViewport(1440, 900);
};

const tablet = () => {
  useEnvMock.mockReturnValue({ envConfig: {}, appService: { isMobile: true } });
  setViewport(834, 1194);
};

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', MockResizeObserver);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  useEnvMock.mockReset();
  fork.libraryFirst = undefined;
  isSideBarVisible = false;
});

describe('HeaderBar: Go to Library before the sidebar toggle (fork)', () => {
  it('puts Go to Library first on desktop, as the fork ships', () => {
    desktop();
    expect(leadingButtons(3)).toEqual(['Go to Library', 'sidebar-toggler', 'bookmark-toggler']);
  });

  it('puts Go to Library first on a tablet-sized screen too', () => {
    tablet();
    expect(leadingButtons(3)).toEqual(['Go to Library', 'sidebar-toggler', 'bookmark-toggler']);
  });

  it('keeps the upstream order with the switch off', () => {
    fork.libraryFirst = false;
    desktop();
    expect(leadingButtons(3)).toEqual(['sidebar-toggler', 'Go to Library', 'bookmark-toggler']);
  });

  it('renders Go to Library once, with no toggle, while the sidebar is open', () => {
    isSideBarVisible = true;
    desktop();
    expect(leadingButtons(2)).toEqual(['Go to Library', 'bookmark-toggler']);
  });
});
