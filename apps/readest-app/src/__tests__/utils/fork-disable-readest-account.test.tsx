// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@supabase/supabase-js';
import type { Book } from '@/types/book';
import type { SystemSettings } from '@/types/settings';

/**
 * FORK_DISABLE_READEST_ACCOUNT is on in this build (the real `@/utils/fork` is
 * used here): the app is signed out for good, never talks to Supabase or the
 * official sync endpoints, and hides the official entry points. The file sync
 * backends keep working.
 */

const sdk = vi.hoisted(() => ({
  refreshSession: vi.fn(async () => ({ data: { session: null }, error: null })),
  onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
  signOut: vi.fn(async () => ({ error: null })),
  getSession: vi.fn(async () => ({ data: { session: null }, error: null })),
  fetchSyncDevices: vi.fn(),
  claimGiftCards: vi.fn(async () => 0),
}));

vi.mock('@/utils/supabase', () => ({
  supabase: {
    auth: {
      refreshSession: sdk.refreshSession,
      onAuthStateChange: sdk.onAuthStateChange,
      signOut: sdk.signOut,
      getSession: sdk.getSession,
    },
  },
}));
vi.mock('@/libs/syncDevices', () => ({
  fetchSyncDevices: sdk.fetchSyncDevices,
  hasDeviceLimit: () => false,
}));
vi.mock('@/libs/payment/gift/client', () => ({ claimGiftCards: sdk.claimGiftCards }));
vi.mock('posthog-js', () => ({ default: { identify: vi.fn() } }));

import { FORK_DISABLE_READEST_ACCOUNT } from '@/utils/fork';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { getAccessToken, getSignedInToken, getUserID } from '@/utils/access';
import { fetchWithAuth } from '@/utils/fetch';
import { SyncClient } from '@/libs/sync';
import { ReplicaSyncClient } from '@/libs/replicaSyncClient';
import { getStorageStats } from '@/libs/storage';
import { navigateToLogin, navigateToProfile } from '@/utils/nav';
import {
  getActiveFileSyncBackends,
  getCloudSyncProviders,
  isReadestCloudEnabled,
  isReadestCloudStorageActive,
  resolveCloudSyncGate,
} from '@/services/sync/cloudSyncProvider';
import { getBookContextMenuItemIds } from '@/app/library/utils/libraryUtils';
import { getTranslators } from '@/services/translators/providers';
import { ReadestVoiceProvider } from '@/services/tts/providers/readest';

const user = {
  id: '00000000-0000-0000-0000-000000000001',
  aud: 'authenticated',
  email: 'reader@example.test',
  app_metadata: {},
  user_metadata: {},
  created_at: '2026-01-01T00:00:00Z',
} as unknown as User;

const fetchSpy = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }));

const seedPreviousSignIn = () => {
  localStorage.setItem('token', 'stored-access-token');
  localStorage.setItem('refresh_token', 'stored-refresh-token');
  localStorage.setItem('user', JSON.stringify(user));
  localStorage.setItem('sb-readest-auth-token', '{"access_token":"sdk-token"}');
  localStorage.setItem('sb-readest-auth-token-code-verifier', 'verifier');
  localStorage.setItem('unrelated-setting', 'kept');
};

const wrapper = ({ children }: { children: ReactNode }) => <AuthProvider>{children}</AuthProvider>;

beforeEach(() => {
  localStorage.clear();
  fetchSpy.mockClear();
  vi.stubGlobal('fetch', fetchSpy);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('the fork switch', () => {
  it('is on in this build', () => {
    expect(FORK_DISABLE_READEST_ACCOUNT).toBe(true);
  });
});

describe('AuthProvider with the Readest account turned off', () => {
  it('starts signed out even with a stored session, and never asks Supabase', () => {
    seedPreviousSignIn();
    const { result } = renderHook(() => useAuth(), { wrapper });

    expect(result.current.user).toBeNull();
    expect(result.current.token).toBeNull();
    expect(sdk.onAuthStateChange).not.toHaveBeenCalled();
    expect(sdk.refreshSession).not.toHaveBeenCalled();
    expect(sdk.getSession).not.toHaveBeenCalled();
    expect(sdk.fetchSyncDevices).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('forgets the stored session on this device and leaves other keys alone', () => {
    seedPreviousSignIn();
    renderHook(() => useAuth(), { wrapper });

    for (const key of [
      'token',
      'refresh_token',
      'user',
      'sb-readest-auth-token',
      'sb-readest-auth-token-code-verifier',
    ]) {
      expect(localStorage.getItem(key)).toBeNull();
    }
    expect(localStorage.getItem('unrelated-setting')).toBe('kept');
    // Local only: no sign-out request reaches the server.
    expect(sdk.signOut).not.toHaveBeenCalled();
  });

  it('ignores login, and logs out without any request', async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });

    act(() => result.current.login('new-token', user));
    expect(result.current.user).toBeNull();
    expect(result.current.token).toBeNull();
    expect(localStorage.getItem('token')).toBeNull();
    expect(sdk.claimGiftCards).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.logout();
    });
    expect(await result.current.refresh()).toBe(false);
    expect(sdk.refreshSession).not.toHaveBeenCalled();
    expect(sdk.signOut).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('official requests with the Readest account turned off', () => {
  beforeEach(() => seedPreviousSignIn());

  it('has no token or user id, whatever a previous build stored', async () => {
    expect(await getAccessToken()).toBeNull();
    expect(await getUserID()).toBeNull();
    expect(getSignedInToken()).toBeNull();
    expect(sdk.getSession).not.toHaveBeenCalled();
  });

  it('sends no book, progress or note sync request', async () => {
    const client = new SyncClient();
    await expect(client.pullChanges(0, 'books')).rejects.toThrow('Not authenticated');
    await expect(client.pullChanges(0, 'configs', 'hash')).rejects.toThrow('Not authenticated');
    await expect(client.pushChanges({ books: [], configs: [], notes: [] })).rejects.toThrow(
      'Not authenticated',
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('sends no settings, statistics or dictionary replica request', async () => {
    const client = new ReplicaSyncClient();
    await expect(client.push([{ kind: 'settings' } as never])).rejects.toThrow('Not authenticated');
    await expect(client.pull('settings', null)).rejects.toThrow('Not authenticated');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('sends no cloud storage or other authorized request', async () => {
    await expect(getStorageStats()).rejects.toThrow();
    await expect(fetchWithAuth('https://web.readest.com/api/user/library', {})).rejects.toThrow(
      'Not authenticated',
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('lists no Readest Voice and fetches no voice catalog', async () => {
    expect(await new ReadestVoiceProvider().getAllVoices()).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('cloud sync providers with the Readest account turned off', () => {
  const settings = (patch: Record<string, unknown>) => patch as unknown as SystemSettings;

  it('never counts Readest Cloud as on, even when it was switched on', () => {
    expect(isReadestCloudEnabled(settings({ readestCloud: { enabled: true } }))).toBe(false);
    expect(isReadestCloudStorageActive(settings({ readestCloud: { enabled: true } }))).toBe(false);
    // No third-party backend no longer falls back to Readest Cloud.
    expect(getCloudSyncProviders(settings({}))).toEqual([]);
  });

  it('keeps the file sync backends running', () => {
    const drive = settings({ googleDrive: { enabled: true }, readestCloud: { enabled: true } });
    expect(getCloudSyncProviders(drive)).toEqual(['gdrive']);
    expect(getActiveFileSyncBackends(drive)).toEqual(['gdrive']);
    expect(resolveCloudSyncGate(drive)).toEqual({
      readest: false,
      backends: ['gdrive'],
      paused: false,
    });
  });
});

describe('entry points with the Readest account turned off', () => {
  it('never navigates to the sign-in or account pages', () => {
    const router = { push: vi.fn(), replace: vi.fn() };
    navigateToLogin(router as never);
    navigateToProfile(router as never);
    navigateToProfile(router as never, 'sync');
    expect(router.push).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('offers no Share Book in the book menu', () => {
    const book = { hash: 'h', format: 'EPUB', downloadedAt: 1, uploadedAt: 1 } as unknown as Book;
    expect(getBookContextMenuItemIds(book)).not.toContain('share');
    expect(getBookContextMenuItemIds(book)).toContain('delete');
  });

  it('drops the official DeepL translator, which needs an account', () => {
    const names = getTranslators().map((t) => t.name);
    expect(names).not.toContain('deepl');
    expect(names).toContain('google');
  });
});
