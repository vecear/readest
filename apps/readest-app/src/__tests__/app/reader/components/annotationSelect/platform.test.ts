// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { isDesktopPointer } from '@/app/reader/components/annotationSelect/platform';

const env = (finePointer: boolean, width = 1280) => ({
  matchMedia: (q: string) => ({ matches: q.includes('fine') ? finePointer : false }),
  innerWidth: width,
});

describe('isDesktopPointer', () => {
  it('is true in the desktop app', () => {
    expect(isDesktopPointer({ isDesktopApp: true, isMobile: false }, env(false))).toBe(true);
  });

  it('is false on phones and tablets, mouse or not', () => {
    expect(isDesktopPointer({ isDesktopApp: false, isMobile: true }, env(true))).toBe(false);
  });

  it('treats a wide web window with a mouse as desktop', () => {
    expect(isDesktopPointer({ isDesktopApp: false, isMobile: false }, env(true))).toBe(true);
  });

  it('is false for a touch-only or narrow web window', () => {
    expect(isDesktopPointer({ isDesktopApp: false, isMobile: false }, env(false))).toBe(false);
    expect(isDesktopPointer({ isDesktopApp: false, isMobile: false }, env(true, 500))).toBe(false);
  });

  it('is false without an app service', () => {
    expect(isDesktopPointer(null, env(true))).toBe(false);
  });
});
