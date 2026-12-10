import type { ViewSettings } from '@/types/book';

/**
 * Readest CCL: tap/click and swipe page turns exist only on mobile. A desktop
 * reader (Tauri desktop app or a desktop browser) clicks and drags on the page
 * to take notes, and turns pages with the keyboard, the wheel and the on-screen
 * buttons, so both gestures are always off there, whatever the stored setting
 * says. The settings themselves only steer mobile.
 *
 * `isMobile` is the app service's flag; `undefined` (no app service yet) falls
 * back to the setting alone.
 */
export const isClickTurnDisabled = (
  viewSettings: Partial<Pick<ViewSettings, 'disableClick'>>,
  isMobile: boolean | undefined,
) => isMobile === false || !!viewSettings.disableClick;

export const isSwipeTurnDisabled = (
  viewSettings: Partial<Pick<ViewSettings, 'disableSwipe'>>,
  isMobile: boolean | undefined,
) => isMobile === false || !!viewSettings.disableSwipe;
