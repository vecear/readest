// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * With FORK_DISABLE_READEST_ACCOUNT on (the real `@/utils/fork`), the sign-in,
 * account and device-link pages are never shown: a visit by URL or deep link
 * goes back to the library.
 */

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

import AuthLayout from '@/app/auth/layout';
import ProfileLayout from '@/app/user/layout';
import LinkLayout from '@/app/link/layout';

afterEach(() => {
  cleanup();
  router.replace.mockClear();
});

describe.each([
  ['/auth', AuthLayout],
  ['/user', ProfileLayout],
  ['/link', LinkLayout],
])('%s with the Readest account turned off', (_path, Layout) => {
  it('renders none of the page and goes back to the library', () => {
    render(
      <Layout>
        <p>Sign in to Readest</p>
      </Layout>,
    );
    expect(screen.queryByText('Sign in to Readest')).toBeNull();
    expect(router.replace).toHaveBeenCalledWith('/library');
  });
});
