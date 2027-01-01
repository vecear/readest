// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';

import type { Book } from '@/types/book';
import type { UserPlan } from '@/types/quota';

// These tests cover the official behavior; the personal fork hides purchase
// entry points (see src/utils/fork.ts). Read through a getter so a test can
// switch the fork behavior on.
const fork = vi.hoisted(() => ({ hidePurchases: false, unlockLocal: false }));
vi.mock('@/utils/fork', () => ({
  FORK_DISABLE_READEST_ACCOUNT: false,
  FORK_DISABLE_OFFICIAL_UPDATES: true,
  FORK_SETTINGS_PER_BOOK_DEFAULT: false,
  FORK_WEB_SEARCH_TOOL: false,
  get FORK_HIDE_PURCHASES() {
    return fork.hidePurchases;
  },
  get FORK_UNLOCK_LOCAL_FEATURES() {
    return fork.unlockLocal;
  },
}));

const state = vi.hoisted(() => ({
  user: { id: 'u1' } as { id: string } | null,
  plan: 'free' as UserPlan | undefined,
  customizationPurchased: false,
}));
const queueAbsOfflineDownload = vi.hoisted(() => vi.fn(() => 'transfer-1'));
const navigateToLogin = vi.hoisted(() => vi.fn());
const navigateToProfile = vi.hoisted(() => vi.fn());

vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (text: string) => text }));
vi.mock('@/hooks/useAppRouter', () => ({ useAppRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: state.user }) }));
vi.mock('@/hooks/useQuotaStats', () => ({
  useQuotaStats: () => ({
    userProfilePlan: state.plan,
    customizationPurchased: state.customizationPurchased,
  }),
}));
vi.mock('@/services/transferManager', () => ({
  transferManager: { queueAbsOfflineDownload },
}));
vi.mock('@/utils/nav', () => ({ navigateToLogin, navigateToProfile }));

const { useAbsOfflineDownload } = await import('@/app/library/hooks/useAbsOfflineDownload');

const book = { hash: 'h1', format: 'ABS', title: 'Alice' } as Book;

beforeEach(() => {
  vi.clearAllMocks();
  state.user = { id: 'u1' };
  state.plan = 'free';
  state.customizationPurchased = false;
});

describe('useAbsOfflineDownload', () => {
  it('queues the download for a premium user', () => {
    state.plan = 'plus';
    const { result } = renderHook(() => useAbsOfflineDownload());

    expect(result.current.offlinePremiumLabel).toBeUndefined();
    result.current.handleBookOfflineDownload(book);

    expect(queueAbsOfflineDownload).toHaveBeenCalledWith(book, 1);
  });

  it('routes a free user to the upgrade page', () => {
    const { result } = renderHook(() => useAbsOfflineDownload());

    expect(result.current.offlinePremiumLabel).toBe('Premium');
    result.current.handleBookOfflineDownload(book);

    expect(queueAbsOfflineDownload).not.toHaveBeenCalled();
    expect(navigateToProfile).toHaveBeenCalled();
  });

  it('personal fork: no Premium label and no route to the plans page', () => {
    fork.hidePurchases = true;
    try {
      const { result } = renderHook(() => useAbsOfflineDownload());

      expect(result.current.offlinePremiumLabel).toBeUndefined();
      result.current.handleBookOfflineDownload(book);

      expect(queueAbsOfflineDownload).not.toHaveBeenCalled();
      expect(navigateToProfile).not.toHaveBeenCalled();
    } finally {
      fork.hidePurchases = false;
    }
  });

  // The fork unlocks ABS offline downloads for everyone (FORK_UNLOCK_LOCAL_FEATURES):
  // the files come from the user's own Audiobookshelf server.
  it.each([
    ['a free user', { id: 'u1' }, 'free' as const],
    ['a signed-out user', null, undefined],
  ])('personal fork, local features unlocked: %s queues the download with no label', (_label, user, plan) => {
    fork.hidePurchases = true;
    fork.unlockLocal = true;
    try {
      state.user = user;
      state.plan = plan;
      const { result } = renderHook(() => useAbsOfflineDownload());

      expect(result.current.offlinePremiumLabel).toBeUndefined();
      result.current.handleBookOfflineDownload(book);

      expect(queueAbsOfflineDownload).toHaveBeenCalledWith(book, 1);
      expect(navigateToProfile).not.toHaveBeenCalled();
      expect(navigateToLogin).not.toHaveBeenCalled();
    } finally {
      fork.hidePurchases = false;
      fork.unlockLocal = false;
    }
  });

  it('routes a signed-out user to sign in', () => {
    state.user = null;
    state.plan = undefined;
    const { result } = renderHook(() => useAbsOfflineDownload());

    expect(result.current.offlinePremiumLabel).toBe('Premium');
    result.current.handleBookOfflineDownload(book);

    expect(navigateToLogin).toHaveBeenCalled();
    expect(queueAbsOfflineDownload).not.toHaveBeenCalled();
  });

  it('queues every book of a bulk download for a premium user', () => {
    state.plan = 'plus';
    const other = { hash: 'h2', format: 'ABS', title: 'Bob' } as Book;
    const { result } = renderHook(() => useAbsOfflineDownload());

    result.current.handleBooksOfflineDownload([book, other]);

    expect(queueAbsOfflineDownload).toHaveBeenCalledWith(book, 1);
    expect(queueAbsOfflineDownload).toHaveBeenCalledWith(other, 1);
  });

  it('routes a free user to the upgrade page once for a bulk download', () => {
    const { result } = renderHook(() => useAbsOfflineDownload());

    result.current.handleBooksOfflineDownload([book, { ...book, hash: 'h2' }]);

    expect(queueAbsOfflineDownload).not.toHaveBeenCalled();
    expect(navigateToProfile).toHaveBeenCalledTimes(1);
  });

  it('shows no Premium label while a signed-in plan is still loading', () => {
    state.plan = undefined;
    const { result } = renderHook(() => useAbsOfflineDownload());

    expect(result.current.offlinePremiumLabel).toBeUndefined();
  });
});
