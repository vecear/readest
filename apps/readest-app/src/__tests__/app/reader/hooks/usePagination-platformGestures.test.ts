// @vitest-environment happy-dom
import { bookDataStoreHooks } from '@/__tests__/helpers/book-data-store-mock';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';

const h = vi.hoisted(() => ({
  viewSettings: {} as Record<string, unknown>,
  isMobile: false,
  hoveredBookKey: null as string | null,
  setHoveredBookKey: vi.fn(),
}));

vi.mock('@/utils/bridge', () => ({
  interceptKeys: vi.fn(),
  getScreenBrightness: vi.fn(),
  setScreenBrightness: vi.fn(),
}));
vi.mock('@/services/environment', () => ({
  isTauriAppPlatform: () => false,
}));
vi.mock('@/context/EnvContext', () => ({
  useEnv: () => ({ appService: { isMobile: h.isMobile, isMobileApp: h.isMobile } }),
}));
vi.mock('@/store/readerStore', () => ({
  useReaderStore: Object.assign(
    () => ({
      getViewSettings: () => h.viewSettings,
      getViewState: () => ({ inited: true }),
      hoveredBookKey: h.hoveredBookKey,
      setHoveredBookKey: h.setHoveredBookKey,
    }),
    {
      getState: () => ({
        hoveredBookKey: h.hoveredBookKey,
        getViewSettings: () => h.viewSettings,
        setViewSettings: vi.fn(),
      }),
    },
  ),
}));
vi.mock('@/store/bookDataStore', () => ({
  ...bookDataStoreHooks(() => ({ getBookData: () => ({ isFixedLayout: true }) })),
}));
vi.mock('@/store/settingsStore', () => ({
  useSettingsStore: Object.assign(
    (selector?: (s: { settings: Record<string, unknown> }) => unknown) => {
      const state = { settings: {} };
      return selector ? selector(state) : state;
    },
    { getState: () => ({ settings: {} }) },
  ),
}));
vi.mock('@/store/sidebarStore', () => ({
  useSidebarStore: Object.assign(() => ({}), { getState: () => ({ sideBarBookKey: 'book-1' }) }),
}));

import { usePagination } from '@/app/reader/hooks/usePagination';
import {
  dispatchTouchInterceptors,
  type TouchDetail,
} from '@/app/reader/hooks/useTouchInterceptor';
import type { FoliateView } from '@/types/view';

const BOOK_KEY = 'book-1';

const setup = () => {
  const view = {
    renderer: { scrolled: false, getAttribute: () => null, setAttribute: vi.fn() },
    book: { dir: 'ltr' as const, rendition: { layout: 'pre-paginated' } },
    isOverflowX: () => false,
    isOverflowY: () => false,
    next: vi.fn(),
    prev: vi.fn(),
  };
  const container = document.createElement('div');
  container.getBoundingClientRect = () => ({ left: 0, width: 1000 }) as DOMRect;
  const { result } = renderHook(() =>
    usePagination(BOOK_KEY, { current: view as unknown as FoliateView }, { current: container }),
  );
  const click = async (clientX: number) => {
    await act(async () => {
      await result.current.handlePageFlip({
        type: 'click',
        clientX,
        clientY: 400,
      } as React.MouseEvent<HTMLDivElement, MouseEvent>);
    });
  };
  const tap = async (windowX: number) => {
    await act(async () => {
      await result.current.handlePageFlip(
        new MessageEvent('message', {
          data: { bookKey: BOOK_KEY, type: 'iframe-single-click', windowX, screenX: windowX },
        }),
      );
    });
  };
  const swipe = (deltaX: number) => {
    const start = { screenX: 500, screenY: 400 };
    const end = { screenX: 500 + deltaX, screenY: 400 };
    const detail = (phase: TouchDetail['phase'], deltaT: number): TouchDetail => ({
      phase,
      touch: phase === 'start' ? start : end,
      touchStart: start,
      deltaX: phase === 'start' ? 0 : deltaX,
      deltaY: 0,
      deltaT,
    });
    dispatchTouchInterceptors(BOOK_KEY, detail('start', 0));
    return dispatchTouchInterceptors(BOOK_KEY, detail('end', 100));
  };
  return { view, click, tap, swipe };
};

beforeEach(() => {
  // Settings as another platform may have left them: both gestures on.
  h.viewSettings = {
    scrolled: false,
    zoomLevel: 100,
    zoomMode: 'fit-page',
    disableClick: false,
    disableSwipe: false,
  };
  h.hoveredBookKey = null;
  h.setHoveredBookKey.mockClear();
});

afterEach(() => {
  cleanup();
});

describe('desktop: click and swipe never turn the page', () => {
  beforeEach(() => {
    h.isMobile = false;
  });

  test('a click on the side of the page does not turn it', async () => {
    const { view, tap } = setup();
    await tap(900);
    await tap(100);
    expect(view.next).not.toHaveBeenCalled();
    expect(view.prev).not.toHaveBeenCalled();
  });

  test('a click beside the page does not turn it', async () => {
    const { view, click } = setup();
    await click(900);
    expect(view.next).not.toHaveBeenCalled();
  });

  test('a click on the page still toggles the bars', async () => {
    const { tap } = setup();
    await tap(900);
    expect(h.setHoveredBookKey).toHaveBeenCalledWith(BOOK_KEY);
  });

  test('a touch swipe on a fixed-layout page does not turn it', () => {
    const { view, swipe } = setup();
    expect(swipe(-200)).toBe(false);
    expect(view.next).not.toHaveBeenCalled();
  });
});

describe('mobile: the settings decide', () => {
  beforeEach(() => {
    h.isMobile = true;
  });

  test('tap-to-turn on turns the page', async () => {
    const { view, tap } = setup();
    await tap(900);
    expect(view.next).toHaveBeenCalledOnce();
  });

  test('tap-to-turn off toggles the bars instead', async () => {
    h.viewSettings['disableClick'] = true;
    const { view, tap } = setup();
    await tap(900);
    expect(view.next).not.toHaveBeenCalled();
    expect(h.setHoveredBookKey).toHaveBeenCalledWith(BOOK_KEY);
  });

  test('swipe-to-turn on turns the page', () => {
    const { view, swipe } = setup();
    expect(swipe(-200)).toBe(true);
    expect(view.next).toHaveBeenCalledOnce();
  });
});
