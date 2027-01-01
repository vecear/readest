// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { jwtDecode } from 'jwt-decode';

const fork = vi.hoisted(() => ({ unlockLocal: true }));

vi.mock('@/utils/fork', () => ({
  FORK_DISABLE_READEST_ACCOUNT: false,
  FORK_DISABLE_OFFICIAL_UPDATES: true,
  FORK_SETTINGS_PER_BOOK_DEFAULT: false,
  FORK_WEB_SEARCH_TOOL: false,
  FORK_HIDE_PURCHASES: true,
  get FORK_UNLOCK_LOCAL_FEATURES() {
    return fork.unlockLocal;
  },
}));

vi.mock('jwt-decode', () => ({ jwtDecode: vi.fn() }));

import {
  ABS_OFFLINE_REQUIRES_PREMIUM,
  ANKI_REQUIRES_PREMIUM,
  NEARBY_PAIRING_REQUIRES_PREMIUM,
  TTS_CACHE_REQUIRES_PREMIUM,
  getDeviceLimit,
  isAbsOfflineAllowed,
  isAnkiAllowed,
  isCustomizationAllowed,
  isCustomTTSAllowed,
  isCustomTranslatorAllowed,
  isEmailInPlan,
  isNearbyPairingAllowed,
  isSelfHosted,
  isTTSCacheAllowed,
  isTTSInPlan,
} from '@/utils/access';

const freeToken = () => {
  (jwtDecode as unknown as ReturnType<typeof vi.fn>).mockReturnValue({ plan: 'free' });
  return 'free-token';
};

// The fork unlocks the six premium features that run entirely on the device,
// on the LAN, or against the user's own services. None of them spends official
// server resources, so a free or signed-out reader gets them too.
describe('FORK_UNLOCK_LOCAL_FEATURES on', () => {
  afterEach(() => {
    fork.unlockLocal = true;
  });

  it('opens the four plan-based gates to the free plan', () => {
    expect(isTTSCacheAllowed('free', false)).toBe(true);
    expect(isAbsOfflineAllowed('free', false)).toBe(true);
    expect(isAnkiAllowed('free', false)).toBe(true);
    expect(isNearbyPairingAllowed('free', false)).toBe(true);
  });

  it('opens custom translators and custom TTS to a free account and a signed-out reader', () => {
    expect(isCustomTranslatorAllowed(freeToken())).toBe(true);
    expect(isCustomTranslatorAllowed(null)).toBe(true);
    expect(isCustomTranslatorAllowed(undefined)).toBe(true);
    expect(isCustomTTSAllowed(freeToken())).toBe(true);
    expect(isCustomTTSAllowed(null)).toBe(true);
  });

  it('keeps the upstream paywall switches as they are, for easy merging', () => {
    expect(TTS_CACHE_REQUIRES_PREMIUM).toBe(true);
    expect(ABS_OFFLINE_REQUIRES_PREMIUM).toBe(true);
    expect(ANKI_REQUIRES_PREMIUM).toBe(true);
    expect(NEARBY_PAIRING_REQUIRES_PREMIUM).toBe(true);
  });

  it('leaves the gates of official server resources locked', () => {
    expect(isSelfHosted()).toBe(false);
    expect(isCustomizationAllowed('free', false)).toBe(false);
    expect(isEmailInPlan('free', false)).toBe(false);
    expect(isTTSInPlan('free')).toBe(false);
    expect(getDeviceLimit(freeToken())).not.toBeNull();
  });
});

describe('FORK_UNLOCK_LOCAL_FEATURES off (official behavior)', () => {
  afterEach(() => {
    fork.unlockLocal = true;
  });

  it('keeps every gate closed to the free plan and a signed-out reader', () => {
    fork.unlockLocal = false;
    expect(isTTSCacheAllowed('free', false)).toBe(false);
    expect(isAbsOfflineAllowed('free', false)).toBe(false);
    expect(isAnkiAllowed('free', false)).toBe(false);
    expect(isNearbyPairingAllowed('free', false)).toBe(false);
    expect(isCustomTranslatorAllowed(freeToken())).toBe(false);
    expect(isCustomTranslatorAllowed(null)).toBe(false);
    expect(isCustomTTSAllowed(null)).toBe(false);
  });

  it('still entitles paid plans', () => {
    fork.unlockLocal = false;
    expect(isTTSCacheAllowed('plus', false)).toBe(true);
    expect(isAnkiAllowed('pro', false)).toBe(true);
    expect(isNearbyPairingAllowed('free', true)).toBe(true);
  });
});
