// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * With FORK_DISABLE_READEST_ACCOUNT on (the real `@/utils/fork`), the app's
 * Supabase client keeps no session and sends nothing: a session a previous
 * build stored is neither restored nor refreshed, and any auth call fails
 * locally instead of reaching the auth server or its proxy.
 */

const fetchSpy = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }));

const loadClient = async () => {
  vi.resetModules();
  vi.stubEnv('SUPABASE_URL', 'https://vbsyxfusjjqdxkjqlysc.supabase.co');
  vi.stubEnv('SUPABASE_ANON_KEY', 'anon-key');
  vi.stubGlobal('fetch', fetchSpy);
  return (await import('@/utils/supabase')).supabase;
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fetchSpy.mockClear();
  localStorage.clear();
});

describe('Supabase client with the Readest account turned off', () => {
  it('does not restore or refresh a session a previous build stored', async () => {
    localStorage.setItem(
      'sb-readest-auth-token',
      JSON.stringify({
        access_token: 'old-access',
        refresh_token: 'old-refresh',
        token_type: 'bearer',
        expires_in: 3600,
        // Expired, so a client that restored it would refresh it at startup.
        expires_at: Math.floor(Date.now() / 1000) - 60,
        user: { id: 'u1' },
      }),
    );
    const supabase = await loadClient();

    const { data } = await supabase.auth.getSession();
    expect(data.session).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('fails auth calls locally without sending a request', async () => {
    const supabase = await loadClient();

    // (A refresh would fail the same way, after the SDK's retry backoff; the app
    // never asks for one with the account off.)
    const otp = await supabase.auth.signInWithOtp({ email: 'reader@example.test' });
    expect(otp.error).toBeTruthy();

    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
