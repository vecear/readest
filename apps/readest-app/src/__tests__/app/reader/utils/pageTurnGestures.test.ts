// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { isClickTurnDisabled, isSwipeTurnDisabled } from '@/app/reader/utils/pageTurnGestures';

// Readest CCL: tap/click and swipe page turns only exist on mobile. On a
// desktop (Tauri desktop app or a desktop browser) both are always off,
// whatever value the stored setting carries, so a setting written on another
// platform can never turn them back on here.
describe('page-turn gesture gates', () => {
  it('desktop never turns pages by click or swipe, whatever the setting says', () => {
    const settings = { disableClick: false, disableSwipe: false };
    expect(isClickTurnDisabled(settings, false)).toBe(true);
    expect(isSwipeTurnDisabled(settings, false)).toBe(true);
  });

  it('mobile follows the setting', () => {
    expect(isClickTurnDisabled({ disableClick: true }, true)).toBe(true);
    expect(isClickTurnDisabled({ disableClick: false }, true)).toBe(false);
    expect(isSwipeTurnDisabled({ disableSwipe: true }, true)).toBe(true);
    expect(isSwipeTurnDisabled({ disableSwipe: false }, true)).toBe(false);
  });

  it('an unknown platform (no app service yet) follows the setting', () => {
    expect(isClickTurnDisabled({ disableClick: false }, undefined)).toBe(false);
    expect(isSwipeTurnDisabled({ disableSwipe: false }, undefined)).toBe(false);
    expect(isClickTurnDisabled({ disableClick: true }, undefined)).toBe(true);
  });

  it('a missing setting counts as enabled on mobile', () => {
    expect(isClickTurnDisabled({}, true)).toBe(false);
    expect(isSwipeTurnDisabled({}, true)).toBe(false);
  });
});
