// @vitest-environment happy-dom
import { bookDataStoreHooks } from '@/__tests__/helpers/book-data-store-mock';
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import HeaderBar from '@/app/reader/components/HeaderBar';

// Personal fork switch, read through a getter so each test picks the layout.
const h = vi.hoisted(() => ({ flag: true }));
vi.mock('@/utils/fork', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/fork')>()),
  get FORK_HEADER_TITLE_IN_FLOW() {
    return h.flag;
  },
}));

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
vi.mock('@/store/sidebarStore', () => ({
  useSidebarStore: () => ({ isSideBarVisible: false, getIsSideBarVisible: () => false }),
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

const appService = { isMobile: false, hasWindowBar: false };

const renderTitle = () => {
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
  return container.querySelector('.header-title') as HTMLElement;
};

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', MockResizeObserver);
  h.flag = true;
  appService.hasWindowBar = false;
  useEnvMock.mockReturnValue({ envConfig: {}, appService });
  setViewport(1440, 900);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  useEnvMock.mockReset();
});

describe('HeaderBar: title between the tool groups (fork)', () => {
  it('lays the title out between the tool groups where there are no window buttons', () => {
    const title = renderTitle();
    expect(title.className).not.toContain('absolute');
    expect(title.className).toContain('min-w-0');
    expect(title.firstElementChild!.className).not.toContain('max-w-[50%]');
    expect(title.firstElementChild!.className).toContain('min-w-0');
    expect(title.firstElementChild!.className).toContain('line-clamp-1');
    // Without it a title with no break opportunity is cut off with no ellipsis.
    expect(title.firstElementChild!.className).toContain('break-all');
  });

  it('keeps the overlaid title with the flag off, as upstream', () => {
    h.flag = false;
    const title = renderTitle();
    expect(title.className).toContain('absolute');
    expect(title.firstElementChild!.className).toContain('max-w-[50%]');
    expect(title.firstElementChild!.className).not.toContain('break-all');
  });

  it('changes nothing where window buttons are shown', () => {
    appService.hasWindowBar = true;
    const title = renderTitle();
    expect(title.className).not.toContain('absolute');
    expect(title.className).not.toContain('min-w-0');
    expect(title.firstElementChild!.className).not.toContain('break-all');
  });
});
