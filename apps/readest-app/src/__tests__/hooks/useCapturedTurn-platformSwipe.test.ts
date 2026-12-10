// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';

const platform = vi.hoisted(() => ({ isMobile: false, isMobileApp: false }));

vi.mock('@/services/environment', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/environment')>()),
  isTauriAppPlatform: () => true,
  getInitializedAppService: () => platform,
}));

import { applyPageTurnAttributes } from '@/app/reader/hooks/useCapturedTurn';
import { NATIVE_CAPTURED_TURN_ATTRIBUTE } from '@/app/reader/utils/turnGestureArena';
import type { FoliateView } from '@/types/view';
import type { ViewSettings } from '@/types/book';

const makeView = () => {
  const renderer = document.createElement('foliate-paginator');
  return { view: { renderer } as unknown as FoliateView, renderer };
};

// Swipe-to-turn left on, as a setting carried over from another platform.
const settings = {
  pageTurnStyle: 'curl',
  animated: true,
  scrolled: false,
  disableSwipe: false,
  isEink: false,
  zoomLevel: 100,
  zoomMode: 'fit-page',
} as ViewSettings;

afterEach(() => {
  platform.isMobile = false;
  platform.isMobileApp = false;
});

describe('applyPageTurnAttributes on desktop (Readest CCL)', () => {
  it('turns the paginator swipe and the captured drag off on desktop', () => {
    const { view, renderer } = makeView();
    applyPageTurnAttributes(view, settings, false, false);
    expect(renderer.hasAttribute('no-swipe')).toBe(true);
    expect(renderer.hasAttribute(NATIVE_CAPTURED_TURN_ATTRIBUTE)).toBe(false);
  });

  it('keeps swipe-to-turn on mobile when the setting allows it', () => {
    platform.isMobile = true;
    platform.isMobileApp = true;
    const { view, renderer } = makeView();
    applyPageTurnAttributes(view, { ...settings, pageTurnStyle: 'push' }, false, false);
    expect(renderer.hasAttribute('no-swipe')).toBe(false);
  });
});
