import type { EnvConfigType } from '@/services/environment';
import type { ViewSettings } from '@/types/book';
import type { FoliateView } from '@/types/view';
import { applyPageTurnAttributes } from '@/app/reader/hooks/useCapturedTurn';
import { rememberProfileLayout } from '@/helpers/displayProfile';
import { saveViewSettings } from '@/helpers/settings';
import { getCurrentRendererLayout } from '@/hooks/useDuoPose';
import { FORK_DISPLAY_PROFILES } from '@/utils/fork';
import { setRendererFlow } from '@/utils/rendererFlow';
import { getStyles } from '@/utils/style';
import { getScrollGapAttr } from '@/utils/webtoon';

/**
 * How a view setting reaches the open book, shared by every control that edits
 * one. Each function does nothing when the value is already in effect.
 */
export interface FixedLayoutViewContext {
  envConfig: EnvConfigType;
  bookKey: string;
  view: FoliateView | null;
  /** The live object the store holds; these functions mutate it, as ViewMenu did. */
  viewSettings: ViewSettings;
  isFixedLayout: boolean;
  isPrePaginated: boolean;
  setViewSettings: (key: string, viewSettings: ViewSettings) => void;
}

export const applyZoomLevel = (ctx: FixedLayoutViewContext, zoomLevel: number): void => {
  const { envConfig, bookKey, view, viewSettings, isPrePaginated } = ctx;
  if (zoomLevel === viewSettings.zoomLevel) return;
  saveViewSettings(envConfig, bookKey, 'zoomLevel', zoomLevel, true, true);
  if (isPrePaginated) {
    view?.renderer.setAttribute('scale-factor', zoomLevel);
  }
};

export const applyContrast = (ctx: FixedLayoutViewContext, contrast: number): void => {
  const { envConfig, bookKey, viewSettings } = ctx;
  if (contrast === viewSettings.contrast) return;
  saveViewSettings(envConfig, bookKey, 'contrast', contrast, true, true);
};

export const applyZoomMode = (
  ctx: FixedLayoutViewContext,
  zoomMode: ViewSettings['zoomMode'],
): void => {
  const { envConfig, bookKey, view, viewSettings, setViewSettings } = ctx;
  if (zoomMode === viewSettings.zoomMode) return;
  viewSettings.zoomMode = zoomMode;
  view?.renderer.setAttribute('zoom', zoomMode);
  setViewSettings(bookKey, viewSettings);
  saveViewSettings(envConfig, bookKey, 'zoomMode', zoomMode, true, false);
};

export const applySpreadMode = (
  ctx: FixedLayoutViewContext,
  spreadMode: ViewSettings['spreadMode'],
): void => {
  const { envConfig, bookKey, view, viewSettings, setViewSettings } = ctx;
  if (spreadMode === viewSettings.spreadMode) return;
  if (FORK_DISPLAY_PROFILES) void rememberProfileLayout(envConfig, bookKey, { spreadMode });
  viewSettings.spreadMode = spreadMode;
  view?.renderer.setAttribute('spread', spreadMode);
  setViewSettings(bookKey, viewSettings);
  saveViewSettings(envConfig, bookKey, 'spreadMode', spreadMode, true, false);
};

export const applyScrolledMode = (ctx: FixedLayoutViewContext, scrolled: boolean): void => {
  const { envConfig, bookKey, view, viewSettings, isFixedLayout, setViewSettings } = ctx;
  if (scrolled === viewSettings.scrolled) return;
  if (FORK_DISPLAY_PROFILES) void rememberProfileLayout(envConfig, bookKey, { scrolled });
  viewSettings.scrolled = scrolled;
  if (view)
    setRendererFlow(
      view.renderer,
      scrolled ? 'scrolled' : 'paginated',
      isFixedLayout,
      getCurrentRendererLayout(viewSettings).spreadMode,
    );
  view?.renderer.setAttribute(
    'max-inline-size',
    `${getCurrentRendererLayout(viewSettings).maxInlineSize}px`,
  );
  view?.renderer.setStyles?.(getStyles(viewSettings));
  // `scrolled` decides which engine owns a swipe: leaving it stale keeps the
  // paginator's `turn-style` / cleared `no-swipe` from scroll flow, so the
  // paginator animates the swipe itself while the touch interceptor — which
  // recomputes eligibility live — runs a captured turn over the top, and
  // three pages slide at once.
  if (view) applyPageTurnAttributes(view, viewSettings, isFixedLayout);
  setViewSettings(bookKey, viewSettings);
  // Webtoon Mode only exists in scrolled flow, so leaving one leaves both.
  if (!scrolled && viewSettings.webtoonMode) {
    viewSettings.webtoonMode = false;
    view?.renderer.setAttribute('scroll-gap', getScrollGapAttr(false));
    setViewSettings(bookKey, viewSettings);
    saveViewSettings(envConfig, bookKey, 'webtoonMode', false, false, false);
  }
};

export const applyScrolledDirection = (
  ctx: FixedLayoutViewContext,
  direction: ViewSettings['scrolledDirection'],
): void => {
  const { envConfig, bookKey, view, viewSettings, setViewSettings } = ctx;
  if (direction === (viewSettings.scrolledDirection ?? 'vertical')) return;
  viewSettings.scrolledDirection = direction;
  view?.renderer.setAttribute('scroll-direction', direction);
  setViewSettings(bookKey, viewSettings);
  saveViewSettings(envConfig, bookKey, 'scrolledDirection', direction, true, false);
};

export const applyLockHorizontalPan = (ctx: FixedLayoutViewContext, locked: boolean): void => {
  const { envConfig, bookKey, view, viewSettings, setViewSettings } = ctx;
  if (locked === (viewSettings.lockHorizontalPan ?? false)) return;
  viewSettings.lockHorizontalPan = locked;
  view?.renderer.toggleAttribute('lock-pan-x', locked);
  setViewSettings(bookKey, viewSettings);
  saveViewSettings(envConfig, bookKey, 'lockHorizontalPan', locked, true, false);
};
