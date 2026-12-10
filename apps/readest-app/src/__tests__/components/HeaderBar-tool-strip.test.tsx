// @vitest-environment happy-dom
import { bookDataStoreHooks } from '@/__tests__/helpers/book-data-store-mock';
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import HeaderBar from '@/app/reader/components/HeaderBar';

// jsdom ships no ResizeObserver, and HeaderBar constructs one to track its own
// width. Same stub pattern as popup-resting-triangle.test.
class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (key: string, params?: Record<string, string>) =>
    key.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => params?.[name] ?? ''),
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
const setHoveredBookKey = vi.hoisted(() => vi.fn());
const enableAnnotationQuickActions = false;
let drawingEnabled = false;
vi.mock('@/store/readerStore', () => ({
  useReaderStore: (selector?: (state: unknown) => unknown) => {
    const state = {
      bookKeys: ['book-1'],
      hoveredBookKey: '',
      getView: () => null,
      getViewSettings: () => ({ enableAnnotationQuickActions }),
      setHoveredBookKey,
      viewStates: { 'book-1': { drawingEnabled } },
    };
    return selector ? selector(state) : state;
  },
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
  getHeaderTriggerHeight: () => 44,
  getHorizontalInsetStyle: () => ({}),
}));
vi.mock('@/helpers/settings', () => ({ saveViewSettings: vi.fn() }));

// Child toolbar buttons are stubbed to bare, identifiable markup: this test is
// about which of them the header decides to render, not how they look.
vi.mock('@/app/reader/components/SidebarToggler', () => ({
  default: () => <button type='button'>sidebar-toggler</button>,
}));
vi.mock('@/app/reader/components/BookmarkToggler', () => ({ default: () => null }));
vi.mock('@/app/reader/components/NotebookToggler', () => ({
  default: () => <button type='button'>notebook-toggler</button>,
}));
vi.mock('@/app/reader/components/TranslationToggler', () => ({
  default: () => <button type='button'>translation-toggler</button>,
}));
vi.mock('@/app/reader/components/ViewMenu', () => ({ default: () => null }));
vi.mock('@/app/reader/components/SyncInfoDialog', () => ({ default: () => null }));
vi.mock('@/components/WindowButtons', () => ({ default: () => null }));
vi.mock('@/components/Dropdown', () => ({
  default: ({ label }: { label: string }) => <div data-dropdown={label} />,
}));
vi.mock('@/components/ModalPortal', () => ({ default: () => null }));

const insets = { top: 0, right: 0, bottom: 0, left: 0 };

const renderHeader = () =>
  render(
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

const hoverStrip = (container: HTMLElement) =>
  container.querySelector('div[role="none"]') as HTMLElement;

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', MockResizeObserver);
  useEnvMock.mockReturnValue({ envConfig: {}, appService: { isMobile: false } });
  Object.defineProperty(window, 'innerWidth', { value: 1440, configurable: true });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  useEnvMock.mockReset();
  setHoveredBookKey.mockReset();
  drawingEnabled = false;
});

describe('HeaderBar hover strip with an annotation tool on', () => {
  it('takes the pointer in plain reading, so hovering the top edge shows the header', () => {
    const { container } = renderHeader();
    expect(hoverStrip(container).className).toContain('pointer-events-auto');
  });

  it('lets clicks through to the page while the text or drawing tool is on', () => {
    // The top margin is where notes often go: the strip must not eat a click
    // meant for a new text box or a stroke there.
    drawingEnabled = true;
    const { container } = renderHeader();
    expect(hoverStrip(container).className).toContain('pointer-events-none');
    expect(hoverStrip(container).className).not.toContain('pointer-events-auto');
  });
});
