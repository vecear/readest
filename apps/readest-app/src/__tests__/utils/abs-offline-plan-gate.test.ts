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

import {
  ABS_OFFLINE_REQUIRES_PREMIUM,
  isAbsOfflineAllowed,
  isAbsOfflineInPlan,
} from '@/utils/access';

describe('isAbsOfflineInPlan', () => {
  test('any paid plan can download Audiobookshelf books for offline use', () => {
    expect(isAbsOfflineInPlan('plus', false)).toBe(true);
    expect(isAbsOfflineInPlan('pro', false)).toBe(true);
    // A storage-only buyer reports `purchase` without being entitled.
    expect(isAbsOfflineInPlan('purchase', false)).toBe(false);
  });

  test('free plan cannot', () => {
    expect(isAbsOfflineInPlan('free', false)).toBe(false);
  });
});

describe('isAbsOfflineAllowed (premium paywall)', () => {
  test('offline Audiobookshelf downloads require a paid plan', () => {
    expect(ABS_OFFLINE_REQUIRES_PREMIUM).toBe(true);
    expect(isAbsOfflineAllowed('free', false)).toBe(false);
    expect(isAbsOfflineAllowed('plus', false)).toBe(true);
    expect(isAbsOfflineAllowed('pro', false)).toBe(true);
    expect(isAbsOfflineAllowed('purchase', false)).toBe(false);
  });

  test('entitles a free user who bought Full Customization', () => {
    expect(isAbsOfflineAllowed('free', true)).toBe(true);
  });
});
