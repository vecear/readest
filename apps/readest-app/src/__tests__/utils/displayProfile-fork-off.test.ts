// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';

// With the fork switch off, display profiles never change a layout.
vi.mock('@/utils/fork', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/fork')>()),
  FORK_DISPLAY_PROFILES: false,
}));
vi.mock('@/services/environment', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/environment')>()),
  getInitializedAppService: () => ({ isMobileApp: true }),
}));

import type { ViewSettings } from '@/types/book';
import {
  getCurrentProfileLayout,
  keepBaseProfileFields,
  readDisplayProfile,
} from '@/utils/displayProfile';

afterEach(() => vi.unstubAllGlobals());

describe('display profiles with FORK_DISPLAY_PROFILES off', () => {
  it('reads no profile and resolves no layout', () => {
    vi.stubGlobal('innerWidth', 412);
    vi.stubGlobal('innerHeight', 915);
    expect(readDisplayProfile()).toBeNull();
    expect(
      getCurrentProfileLayout(
        { displayProfileLayouts: { compact: { reflow: { scrolled: true } } } },
        true,
      ),
    ).toEqual({});
    expect(getCurrentProfileLayout({ displayProfileLayouts: undefined }, false)).toEqual({});
  });

  it('writes view settings to the book config untouched', () => {
    const next = { scrolled: true } as ViewSettings;
    expect(keepBaseProfileFields('book-1', { scrolled: false }, next)).toBe(next);
  });
});
