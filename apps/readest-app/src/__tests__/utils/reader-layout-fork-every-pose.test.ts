// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ flag: true }));

vi.mock('@/utils/fork', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/fork')>()),
  get FORK_MOBILE_BARS_EVERY_POSE() {
    return h.flag;
  },
}));

import { isForcedMobileLayout, usesMobileFooter } from '@/app/reader/utils/mobileLayout';

const setViewport = (width: number, height: number) => {
  Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: height, configurable: true });
};

describe('isForcedMobileLayout with FORK_MOBILE_BARS_EVERY_POSE', () => {
  beforeEach(() => {
    h.flag = true;
  });

  it('uses the mobile bars in every pose of a mobile app at least 640 wide', () => {
    setViewport(933, 704);
    expect(isForcedMobileLayout(true)).toBe(true);
    setViewport(751, 475);
    expect(isForcedMobileLayout(true)).toBe(true);
    setViewport(704, 933);
    expect(isForcedMobileLayout(true)).toBe(true);
  });

  it('still leaves phones under 640 to the CSS breakpoint, and desktop alone', () => {
    setViewport(475, 751);
    expect(isForcedMobileLayout(true)).toBe(false);
    setViewport(933, 704);
    expect(isForcedMobileLayout(false)).toBe(false);
    expect(isForcedMobileLayout(undefined)).toBe(false);
  });

  it('is upstream with the flag off: landscape tablets get the desktop footer', () => {
    h.flag = false;
    setViewport(933, 704);
    expect(isForcedMobileLayout(true)).toBe(false);
    expect(isForcedMobileLayout(true, true)).toBe(true); // iPhone Duo
  });
});

describe('usesMobileFooter with FORK_MOBILE_BARS_EVERY_POSE', () => {
  beforeEach(() => {
    h.flag = true;
  });

  it('usesMobileFooter: narrow windows, and a mobile app at any width', () => {
    setViewport(475, 751);
    expect(usesMobileFooter(false)).toBe(true);
    setViewport(1024, 768);
    expect(usesMobileFooter(false)).toBe(false);
    setViewport(933, 704);
    expect(usesMobileFooter(true)).toBe(true);
    h.flag = false;
    expect(usesMobileFooter(true)).toBe(false);
  });
});
