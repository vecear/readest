// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ flag: true, layout: 'pre-paginated' }));
vi.mock('@/utils/fork', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/fork')>()),
  get FORK_PAGE_VIEW_PANEL() {
    return h.flag;
  },
}));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));
vi.mock('@/context/EnvContext', () => ({
  useEnv: () => ({ envConfig: {}, appService: { isAndroidApp: false } }),
}));
vi.mock('@/hooks/useDuoPose', () => ({ useDuoPose: () => 'none' }));
vi.mock('@/helpers/settings', () => ({ saveViewSettings: vi.fn() }));
vi.mock('@/app/reader/utils/fixedLayoutView', () => ({}));
vi.mock('@/app/reader/components/footerbar/ColorPanel', () => ({ ColorPanel: () => null }));
vi.mock('@/app/reader/components/footerbar/NavigationPanel', () => ({
  NavigationPanel: () => null,
}));
vi.mock('@/app/reader/components/footerbar/NavigationBar', () => ({ NavigationBar: () => null }));
vi.mock('@/store/readerStore', () => {
  const viewSettings = { zoomLevel: 100, contrast: 100 };
  const state = {
    viewStates: { k: { viewSettings } },
    getView: () => null,
    getViewSettings: () => viewSettings,
    setViewSettings: () => {},
    setHoveredBookKey: () => {},
  };
  return {
    useReaderStore: (sel?: (s: typeof state) => unknown) => (sel ? sel(state) : state),
  };
});
vi.mock('@/store/bookDataStore', () => {
  const state = { getBookData: () => ({ bookDoc: { rendition: { layout: h.layout } } }) };
  return { useBookDataStore: (sel: (s: typeof state) => unknown) => sel(state) };
});

import MobileFooterBar from '@/app/reader/components/footerbar/MobileFooterBar';
import type { NavigationHandlers } from '@/app/reader/components/footerbar/types';

/** Which of the two panels the footer mounts, with the shared tab left on 'font'. */
const mounted = (layout: string) => {
  h.layout = layout;
  const { container } = render(
    <MobileFooterBar
      bookKey='k'
      gridInsets={{ top: 0, right: 0, bottom: 0, left: 0 }}
      actionTab='font'
      progressValid
      progressFraction={0}
      navigationHandlers={{} as NavigationHandlers}
      forceMobileLayout
      onSetActionTab={() => {}}
      onSpeakText={() => {}}
    />,
  );
  return {
    pageView: !!container.querySelector('.footerbar-pageview-mobile'),
    font: !!container.querySelector('.footerbar-font-mobile'),
  };
};

beforeEach(() => {
  h.flag = true;
});
afterEach(cleanup);

describe('MobileFooterBar fourth panel', () => {
  it('mounts Page View, and not Font & Layout, for a pre-paginated book', () => {
    expect(mounted('pre-paginated')).toEqual({ pageView: true, font: false });
  });

  it('mounts Font & Layout, and not Page View, for a reflowable book', () => {
    expect(mounted('reflowable')).toEqual({ pageView: false, font: true });
  });

  it('mounts Font & Layout for every book with the flag off', () => {
    h.flag = false;
    expect(mounted('pre-paginated')).toEqual({ pageView: false, font: true });
  });
});
