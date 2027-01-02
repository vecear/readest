// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ViewSettings } from '@/types/book';

const h = vi.hoisted(() => ({
  pose: 'none',
  view: { id: 'view' },
  viewSettings: null as Record<string, unknown> | null,
  setViewSettings: vi.fn(),
  setHoveredBookKey: vi.fn(),
  setSettingsDialogBookKey: vi.fn(),
  setSettingsDialogOpen: vi.fn(),
  setRequestedPanel: vi.fn(),
}));
vi.mock('@/app/reader/utils/fixedLayoutView', () => ({
  applyZoomLevel: vi.fn(),
  applyContrast: vi.fn(),
  applyZoomMode: vi.fn(),
  applySpreadMode: vi.fn(),
  applyScrolledMode: vi.fn(),
  applyScrolledDirection: vi.fn(),
  applyLockHorizontalPan: vi.fn(),
}));
vi.mock('@/hooks/useDuoPose', () => ({ useDuoPose: () => h.pose }));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));
vi.mock('@/context/EnvContext', () => ({
  useEnv: () => ({ envConfig: {}, appService: { isAndroidApp: false } }),
}));
vi.mock('@/helpers/settings', () => ({ saveViewSettings: vi.fn() }));
vi.mock('@/store/readerStore', () => ({
  useReaderStore: (sel?: (s: unknown) => unknown) => {
    const state = {
      viewStates: { k: { viewSettings: h.viewSettings } },
      getView: () => h.view,
      getViewSettings: () => h.viewSettings,
      setViewSettings: h.setViewSettings,
      setHoveredBookKey: h.setHoveredBookKey,
    };
    return sel ? sel(state) : state;
  },
}));
vi.mock('@/store/bookDataStore', () => {
  const state = {
    getBookData: () => ({
      isFixedLayout: true,
      bookDoc: { rendition: { layout: 'pre-paginated' } },
    }),
  };
  return { useBookDataStore: (sel: (s: typeof state) => unknown) => sel(state) };
});
vi.mock('@/store/settingsStore', () => ({
  useSettingsStore: (sel?: (s: unknown) => unknown) => {
    const state = {
      setSettingsDialogBookKey: h.setSettingsDialogBookKey,
      setSettingsDialogOpen: h.setSettingsDialogOpen,
      setRequestedPanel: h.setRequestedPanel,
    };
    return sel ? sel(state) : state;
  },
}));

import { PageViewPanel } from '@/app/reader/components/footerbar/PageViewPanel';
import {
  applyContrast,
  applyLockHorizontalPan,
  applyScrolledDirection,
  applyScrolledMode,
  applySpreadMode,
  applyZoomLevel,
  applyZoomMode,
} from '@/app/reader/utils/fixedLayoutView';
import { saveViewSettings } from '@/helpers/settings';

const { setSettingsDialogBookKey, setSettingsDialogOpen } = h;

const defaults: Partial<ViewSettings> = {
  zoomLevel: 100,
  contrast: 100,
  zoomMode: 'fit-page',
  spreadMode: 'auto',
  scrolled: false,
  scrolledDirection: 'vertical',
  lockHorizontalPan: false,
  duoBookMode: true,
};

const panel = (actionTab: string) => (
  <PageViewPanel bookKey='k' actionTab={actionTab} bottomOffset='64px' forceMobileLayout />
);
const setSettings = (settings: Partial<ViewSettings> | null) => {
  h.viewSettings = settings && { ...defaults, ...settings };
};
const renderPanel = (settings: Partial<ViewSettings> | null, actionTab = 'pageview') => {
  setSettings(settings);
  return render(panel(actionTab));
};
const rerenderPanel = (
  rerender: ReturnType<typeof render>['rerender'],
  settings: Partial<ViewSettings> | null,
  actionTab = 'pageview',
) => {
  setSettings(settings);
  rerender(panel(actionTab));
};
const lockLabel = () => screen.getByLabelText('Lock Horizontal Panning').closest('label')!;
const pressed = (name: string) =>
  screen.getByRole('button', { name }).getAttribute('aria-pressed') === 'true';

beforeEach(() => {
  h.pose = 'none';
  vi.clearAllMocks();
});
afterEach(cleanup);

describe('PageViewPanel', () => {
  it('shows a fractional zoom as a whole percent', () => {
    renderPanel({ zoomLevel: 110.00000000000001 });
    expect(screen.getByRole('button', { name: 'Reset Zoom' }).textContent).toContain('110%');
  });

  it('steps zoom by 10 inside 50-500 and stops at the limits', () => {
    renderPanel({ zoomLevel: 100 });
    fireEvent.click(screen.getByRole('button', { name: 'Zoom In' }));
    expect(applyZoomLevel).toHaveBeenCalledWith(expect.anything(), 110);
    fireEvent.click(screen.getByRole('button', { name: 'Zoom Out' }));
    expect(applyZoomLevel).toHaveBeenCalledWith(expect.anything(), 90);
    fireEvent.click(screen.getByRole('button', { name: 'Reset Zoom' }));
    expect(applyZoomLevel).toHaveBeenCalledWith(expect.anything(), 100);
    cleanup();
    renderPanel({ zoomLevel: 495 });
    fireEvent.click(screen.getByRole('button', { name: 'Zoom In' }));
    expect(applyZoomLevel).toHaveBeenLastCalledWith(expect.anything(), 500);
    cleanup();
    renderPanel({ zoomLevel: 500 });
    expect((screen.getByRole('button', { name: 'Zoom In' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    cleanup();
    renderPanel({ zoomLevel: 50 });
    expect((screen.getByRole('button', { name: 'Zoom Out' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('hands over the live settings and view of the book', () => {
    renderPanel({});
    fireEvent.click(screen.getByRole('button', { name: 'Zoom In' }));
    const ctx = vi.mocked(applyZoomLevel).mock.calls[0]![0];
    expect(ctx).toMatchObject({ bookKey: 'k', isFixedLayout: true, isPrePaginated: true });
    expect(ctx.viewSettings).toBe(h.viewSettings);
    expect(ctx.view).toBe(h.view);
  });

  it('steps contrast by 10 inside 50-300', () => {
    renderPanel({ contrast: 300 });
    expect(
      (screen.getByRole('button', { name: 'Increase Contrast' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Contrast' }));
    expect(applyContrast).toHaveBeenCalledWith(expect.anything(), 290);
    expect(screen.getByRole('button', { name: 'Reset Contrast' }).textContent).toContain('300%');
    fireEvent.click(screen.getByRole('button', { name: 'Reset Contrast' }));
    expect(applyContrast).toHaveBeenLastCalledWith(expect.anything(), 100);
    cleanup();
    renderPanel({ contrast: 50 });
    expect(
      (screen.getByRole('button', { name: 'Decrease Contrast' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Increase Contrast' }));
    expect(applyContrast).toHaveBeenLastCalledWith(expect.anything(), 60);
  });

  it('picks one of four arrangements', () => {
    renderPanel({ scrolled: true, scrolledDirection: 'vertical', spreadMode: 'none' });
    expect(
      screen.getByRole('button', { name: 'Vertical Scrolling' }).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(screen.getByRole('button', { name: 'Single Page' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Auto Spread' }));
    expect(applySpreadMode).toHaveBeenCalledWith(expect.anything(), 'auto');
    expect(applyScrolledMode).toHaveBeenCalledWith(expect.anything(), false);
    fireEvent.click(screen.getByRole('button', { name: 'Horizontal Scrolling' }));
    expect(applyScrolledDirection).toHaveBeenCalledWith(expect.anything(), 'horizontal');
    expect(applyScrolledMode).toHaveBeenCalledWith(expect.anything(), true);
  });

  it('leaves scrolled flow before the spread is written, and turns sideways before entering it', () => {
    renderPanel({ scrolled: true, scrolledDirection: 'vertical', spreadMode: 'none' });
    fireEvent.click(screen.getByRole('button', { name: 'Auto Spread' }));
    expect(applyScrolledMode).toHaveBeenLastCalledWith(expect.anything(), false);
    expect(vi.mocked(applyScrolledMode).mock.invocationCallOrder[0]!).toBeLessThan(
      vi.mocked(applySpreadMode).mock.invocationCallOrder[0]!,
    );
    vi.clearAllMocks();
    fireEvent.click(screen.getByRole('button', { name: 'Horizontal Scrolling' }));
    expect(applyScrolledMode).toHaveBeenLastCalledWith(expect.anything(), true);
    expect(vi.mocked(applyScrolledDirection).mock.invocationCallOrder[0]!).toBeLessThan(
      vi.mocked(applyScrolledMode).mock.invocationCallOrder[0]!,
    );
  });

  it('shows the spread while paged', () => {
    renderPanel({ scrolled: false, spreadMode: 'none' });
    expect(pressed('Single Page')).toBe(true);
    expect(pressed('Auto Spread')).toBe(false);
    expect(pressed('Vertical Scrolling')).toBe(false);
    expect(pressed('Horizontal Scrolling')).toBe(false);
  });

  it('lets book mode decide the spread on the inner landscape display of a Duo', () => {
    h.pose = 'inner-landscape';
    renderPanel({ spreadMode: 'auto', duoBookMode: false });
    expect(pressed('Single Page')).toBe(true);
    expect(pressed('Auto Spread')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Auto Spread' }));
    expect(saveViewSettings).toHaveBeenCalledWith(
      expect.anything(),
      'k',
      'duoBookMode',
      true,
      false,
      false,
    );
    expect(applySpreadMode).not.toHaveBeenCalled();
    expect(applyScrolledMode).toHaveBeenCalledWith(expect.anything(), false);
  });

  it('fit and lock call through; lock is off limits while scrolling sideways', () => {
    renderPanel({ zoomMode: 'fit-page', lockHorizontalPan: false });
    expect(pressed('Fit Page')).toBe(true);
    expect(pressed('Fit Width')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Fit Width' }));
    expect(applyZoomMode).toHaveBeenCalledWith(expect.anything(), 'fit-width');
    fireEvent.click(screen.getByLabelText('Lock Horizontal Panning'));
    expect(applyLockHorizontalPan).toHaveBeenCalledWith(expect.anything(), true);
    cleanup();
    renderPanel({ scrolled: true, scrolledDirection: 'horizontal' });
    expect((screen.getByLabelText('Lock Horizontal Panning') as HTMLInputElement).disabled).toBe(
      true,
    );
    expect(lockLabel().className).not.toContain('cursor-pointer');
    expect(lockLabel().className).toContain('opacity-40');
    cleanup();
    renderPanel({ scrolled: false, scrolledDirection: 'horizontal' });
    expect((screen.getByLabelText('Lock Horizontal Panning') as HTMLInputElement).disabled).toBe(
      false,
    );
    expect(lockLabel().className).toContain('cursor-pointer');
    expect(lockLabel().className).not.toContain('opacity-40');
  });

  it('renders nothing while the book has no view settings yet', () => {
    const { container } = renderPanel(null);
    expect(container.firstChild).toBeNull();
  });

  it('is the panel the TTS mini player looks for, shown only on its own tab', () => {
    const { container, rerender } = renderPanel({}, 'pageview');
    const root = container.querySelector('.footerbar-pageview-mobile')!;
    expect(root.className).toContain('translate-y-0');
    rerenderPanel(rerender, {}, 'font');
    expect(container.querySelector('.footerbar-pageview-mobile')!.className).toContain(
      'translate-y-full',
    );
  });

  it('More Settings opens the settings dialog for this book', () => {
    renderPanel({});
    fireEvent.click(screen.getByRole('button', { name: 'More Settings' }));
    expect(setSettingsDialogBookKey).toHaveBeenCalledWith('k');
    expect(setSettingsDialogOpen).toHaveBeenCalledWith(true);
    expect(h.setHoveredBookKey).toHaveBeenCalledWith('');
    expect(h.setRequestedPanel).not.toHaveBeenCalled();
  });
});
