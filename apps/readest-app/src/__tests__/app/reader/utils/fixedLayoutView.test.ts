import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EnvConfigType } from '@/services/environment';
import type { ViewSettings } from '@/types/book';
import type { FoliateView } from '@/types/view';

vi.mock('@/helpers/settings', () => ({ saveViewSettings: vi.fn() }));
vi.mock('@/helpers/displayProfile', () => ({ rememberProfileLayout: vi.fn() }));
vi.mock('@/utils/rendererFlow', () => ({ setRendererFlow: vi.fn() }));
vi.mock('@/utils/style', () => ({ getStyles: vi.fn(() => 'styles') }));
vi.mock('@/app/reader/hooks/useCapturedTurn', () => ({ applyPageTurnAttributes: vi.fn() }));
vi.mock('@/hooks/useDuoPose', () => ({
  getCurrentRendererLayout: () => ({ spreadMode: 'auto', maxInlineSize: 720, columnGapPx: 0 }),
}));

import { applyPageTurnAttributes } from '@/app/reader/hooks/useCapturedTurn';
import {
  applyContrast,
  applyLockHorizontalPan,
  applyScrolledDirection,
  applyScrolledMode,
  applySpreadMode,
  applyZoomLevel,
  applyZoomMode,
  type FixedLayoutViewContext,
} from '@/app/reader/utils/fixedLayoutView';
import { rememberProfileLayout } from '@/helpers/displayProfile';
import { saveViewSettings } from '@/helpers/settings';
import { setRendererFlow } from '@/utils/rendererFlow';
import { getScrollGapAttr } from '@/utils/webtoon';

const envConfig = {} as EnvConfigType;
const renderer = { setAttribute: vi.fn(), toggleAttribute: vi.fn(), setStyles: vi.fn() };
const view = { renderer } as unknown as FoliateView;

const ctx = (
  overrides: Partial<ViewSettings>,
  rest: Partial<FixedLayoutViewContext> = {},
): FixedLayoutViewContext => ({
  envConfig,
  bookKey: 'k',
  view,
  viewSettings: {
    zoomLevel: 100,
    contrast: 100,
    zoomMode: 'fit-page',
    spreadMode: 'auto',
    scrolled: false,
    webtoonMode: false,
    ...overrides,
  } as ViewSettings,
  isFixedLayout: true,
  isPrePaginated: true,
  setViewSettings: vi.fn(),
  ...rest,
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('fixedLayoutView', () => {
  it('zoom: saves and scales a pre-paginated book, and is a no-op when unchanged', () => {
    applyZoomLevel(ctx({ zoomLevel: 100 }), 110);
    expect(saveViewSettings).toHaveBeenCalledWith(envConfig, 'k', 'zoomLevel', 110, true, true);
    expect(renderer.setAttribute).toHaveBeenCalledWith('scale-factor', 110);
    vi.clearAllMocks();
    applyZoomLevel(ctx({ zoomLevel: 110 }), 110);
    expect(saveViewSettings).not.toHaveBeenCalled();
  });

  it('zoom: leaves the renderer alone for a book that is not pre-paginated', () => {
    applyZoomLevel(ctx({}, { isPrePaginated: false }), 110);
    expect(saveViewSettings).toHaveBeenCalledWith(envConfig, 'k', 'zoomLevel', 110, true, true);
    expect(renderer.setAttribute).not.toHaveBeenCalled();
  });

  it('contrast, zoom mode, spread, direction, lock: same writes as the menu made', () => {
    applyContrast(ctx({ contrast: 100 }), 120);
    expect(saveViewSettings).toHaveBeenCalledWith(envConfig, 'k', 'contrast', 120, true, true);
    applyZoomMode(ctx({ zoomMode: 'fit-page' }), 'fit-width');
    expect(renderer.setAttribute).toHaveBeenCalledWith('zoom', 'fit-width');
    expect(saveViewSettings).toHaveBeenCalledWith(
      envConfig,
      'k',
      'zoomMode',
      'fit-width',
      true,
      false,
    );
    applySpreadMode(ctx({ spreadMode: 'auto' }), 'none');
    expect(renderer.setAttribute).toHaveBeenCalledWith('spread', 'none');
    expect(rememberProfileLayout).toHaveBeenCalledWith(envConfig, 'k', { spreadMode: 'none' });
    expect(saveViewSettings).toHaveBeenCalledWith(
      envConfig,
      'k',
      'spreadMode',
      'none',
      true,
      false,
    );
    applyScrolledDirection(ctx({}), 'horizontal');
    expect(renderer.setAttribute).toHaveBeenCalledWith('scroll-direction', 'horizontal');
    expect(saveViewSettings).toHaveBeenCalledWith(
      envConfig,
      'k',
      'scrolledDirection',
      'horizontal',
      true,
      false,
    );
    applyLockHorizontalPan(ctx({}), true);
    expect(renderer.toggleAttribute).toHaveBeenCalledWith('lock-pan-x', true);
    expect(saveViewSettings).toHaveBeenCalledWith(
      envConfig,
      'k',
      'lockHorizontalPan',
      true,
      true,
      false,
    );
  });

  it('does nothing when the value is already in effect, unset ones included', () => {
    const c = ctx({});
    applyContrast(c, 100);
    applyZoomMode(c, 'fit-page');
    applySpreadMode(c, 'auto');
    applyScrolledMode(c, false);
    applyScrolledDirection(c, 'vertical');
    applyLockHorizontalPan(c, false);
    expect(saveViewSettings).not.toHaveBeenCalled();
    expect(rememberProfileLayout).not.toHaveBeenCalled();
    expect(c.setViewSettings).not.toHaveBeenCalled();
    expect(renderer.setAttribute).not.toHaveBeenCalled();
    expect(renderer.toggleAttribute).not.toHaveBeenCalled();
  });

  it('scrolled mode: switches the renderer flow and remembers the profile layout', () => {
    const c = ctx({ scrolled: false });
    applyScrolledMode(c, true);
    expect(c.viewSettings.scrolled).toBe(true);
    expect(rememberProfileLayout).toHaveBeenCalledWith(envConfig, 'k', { scrolled: true });
    expect(setRendererFlow).toHaveBeenCalledWith(renderer, 'scrolled', true, 'auto');
    expect(applyPageTurnAttributes).toHaveBeenCalled();
    expect(c.setViewSettings).toHaveBeenCalledWith('k', c.viewSettings);
  });

  it('leaving scrolled mode turns Webtoon Mode off with it', () => {
    const c = ctx({ scrolled: true, webtoonMode: true });
    applyScrolledMode(c, false);
    expect(setRendererFlow).toHaveBeenCalledWith(renderer, 'paginated', true, 'auto');
    expect(c.viewSettings.webtoonMode).toBe(false);
    expect(renderer.setAttribute).toHaveBeenCalledWith('scroll-gap', getScrollGapAttr(false));
    expect(saveViewSettings).toHaveBeenCalledWith(
      envConfig,
      'k',
      'webtoonMode',
      false,
      false,
      false,
    );
  });

  it.each([
    ['entering scrolled mode', { scrolled: false, webtoonMode: true }, true],
    ['leaving scrolled mode with Webtoon Mode off', { scrolled: true, webtoonMode: false }, false],
  ])('%s does not write Webtoon Mode', (_name, settings, scrolled) => {
    const c = ctx(settings);
    applyScrolledMode(c, scrolled);
    expect(c.viewSettings.scrolled).toBe(scrolled);
    expect(c.viewSettings.webtoonMode).toBe(settings.webtoonMode);
    expect(vi.mocked(saveViewSettings).mock.calls.map((call) => call[2])).not.toContain(
      'webtoonMode',
    );
    expect(renderer.setAttribute).not.toHaveBeenCalledWith('scroll-gap', expect.anything());
  });
});
