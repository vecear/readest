// @vitest-environment node
import { describe, expect, test, vi } from 'vitest';

// These tests cover the official paywall; the personal fork unlocks these gates
// with FORK_UNLOCK_LOCAL_FEATURES (see fork-unlock-local-features.test.ts).
vi.mock('@/utils/fork', () => ({
  FORK_DISABLE_READEST_ACCOUNT: false,
  FORK_DISABLE_OFFICIAL_UPDATES: true,
  FORK_SETTINGS_PER_BOOK_DEFAULT: false,
  FORK_WEB_SEARCH_TOOL: false,
  FORK_HIDE_PURCHASES: true,
  FORK_UNLOCK_LOCAL_FEATURES: false,
}));

import { TTS_CACHE_REQUIRES_PREMIUM, isTTSCacheAllowed, isTTSCacheInPlan } from '@/utils/access';

describe('isTTSCacheInPlan', () => {
  test('any paid plan can use the offline TTS audio cache', () => {
    expect(isTTSCacheInPlan('plus', false)).toBe(true);
    expect(isTTSCacheInPlan('pro', false)).toBe(true);
    // A storage-only buyer reports `purchase` without being entitled.
    expect(isTTSCacheInPlan('purchase', false)).toBe(false);
  });

  test('free plan cannot', () => {
    expect(isTTSCacheInPlan('free', false)).toBe(false);
  });
});

describe('isTTSCacheAllowed (premium paywall)', () => {
  test('downloading TTS audio for offline playback requires a paid plan', () => {
    expect(TTS_CACHE_REQUIRES_PREMIUM).toBe(true);
    expect(isTTSCacheAllowed('free', false)).toBe(false);
    expect(isTTSCacheAllowed('plus', false)).toBe(true);
    expect(isTTSCacheAllowed('pro', false)).toBe(true);
    expect(isTTSCacheAllowed('purchase', false)).toBe(false);
  });
});

// Premium is now the plan OR an outright Full Customization purchase.
describe('isTTSCacheAllowed — customization unlock', () => {
  test('entitles a free user who bought Full Customization', () => {
    expect(isTTSCacheAllowed('free', true)).toBe(true);
  });

  test('entitles a grandfathered storage buyer, who carries the flag', () => {
    expect(isTTSCacheAllowed('purchase', true)).toBe(true);
  });

  test('does not entitle a storage-only buyer after the grace period', () => {
    expect(isTTSCacheAllowed('purchase', false)).toBe(false);
  });
});
