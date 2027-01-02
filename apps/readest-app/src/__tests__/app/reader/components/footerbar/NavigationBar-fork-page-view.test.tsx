// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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
vi.mock('@/store/readerStore', () => ({
  useReaderStore: () => ({ getViewState: () => null }),
}));
vi.mock('@/store/bookDataStore', () => {
  const state = { getBookData: () => ({ bookDoc: { rendition: { layout: h.layout } } }) };
  return { useBookDataStore: (sel: (s: typeof state) => unknown) => sel(state) };
});

import { NavigationBar } from '@/app/reader/components/footerbar/NavigationBar';

const onSetActionTab = vi.fn();

const renderBar = ({ layout, actionTab = '' }: { layout: string; actionTab?: string }) => {
  h.layout = layout;
  return render(
    <NavigationBar
      bookKey='k'
      actionTab={actionTab}
      gridInsets={{ top: 0, right: 0, bottom: 0, left: 0 }}
      forceMobileLayout
      onSetActionTab={onSetActionTab}
    />,
  );
};

beforeEach(() => {
  h.flag = true;
  onSetActionTab.mockReset();
});
afterEach(cleanup);

describe('NavigationBar fourth button', () => {
  it('offers Page View instead of Font & Layout on a pre-paginated book', () => {
    renderBar({ layout: 'pre-paginated' });
    expect(screen.queryByRole('button', { name: 'Font & Layout' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Page View' }));
    expect(onSetActionTab).toHaveBeenCalledWith('pageview');
  });

  it('marks Page View while its panel is open', () => {
    const icon = () => screen.getByRole('button', { name: 'Page View' }).querySelector('svg')!;
    renderBar({ layout: 'pre-paginated', actionTab: 'pageview' });
    expect(icon().getAttribute('class')).toContain('text-blue-500');
    cleanup();
    renderBar({ layout: 'pre-paginated', actionTab: 'color' });
    expect(icon().getAttribute('class') ?? '').not.toContain('text-blue-500');
  });

  it('keeps Font & Layout on a reflowable book, and everywhere with the flag off', () => {
    renderBar({ layout: 'reflowable' });
    expect(screen.getByRole('button', { name: 'Font & Layout' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Page View' })).toBeNull();
    cleanup();
    h.flag = false;
    renderBar({ layout: 'pre-paginated' });
    expect(screen.getByRole('button', { name: 'Font & Layout' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Page View' })).toBeNull();
  });
});
