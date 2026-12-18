// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useThemeStore } from '@/store/themeStore';
import { ViewSettings } from '@/types/book';
import {
  COMPACT_MAX_SHORT_SIDE,
  DEFAULT_PROFILE_LAYOUTS,
  clearAppliedProfileLayout,
  getAppliedProfileLayout,
  getBookLayoutKind,
  getCurrentProfileLayout,
  getDisplayProfile,
  keepBaseProfileFields,
  pickProfileLayout,
  readDisplayProfile,
  resolveProfileLayout,
  setAppliedProfileLayout,
  withRememberedLayout,
  type DisplayProfileLayouts,
} from '@/utils/displayProfile';

vi.mock('@/services/environment', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/environment')>()),
  getInitializedAppService: () => mockAppService,
}));

let mockAppService: { isMobileApp: boolean } | null = { isMobileApp: false };

afterEach(() => {
  vi.unstubAllGlobals();
  mockAppService = { isMobileApp: false };
  useThemeStore.setState({ isIPhoneDuo: false });
});

const setViewport = (width: number, height: number) => {
  vi.stubGlobal('innerWidth', width);
  vi.stubGlobal('innerHeight', height);
};

describe('getDisplayProfile', () => {
  it('is desktop for any non-mobile app, whatever the window size', () => {
    expect(getDisplayProfile({ isMobileApp: false, width: 1920, height: 1080 })).toBe('desktop');
    expect(getDisplayProfile({ isMobileApp: false, width: 400, height: 800 })).toBe('desktop');
  });

  it('is compact on a narrow mobile screen in either orientation', () => {
    expect(getDisplayProfile({ isMobileApp: true, width: 412, height: 915 })).toBe('compact');
    expect(getDisplayProfile({ isMobileApp: true, width: 915, height: 412 })).toBe('compact');
  });

  it('splits the unfolded screen by orientation', () => {
    expect(getDisplayProfile({ isMobileApp: true, width: 1000, height: 800 })).toBe(
      'expanded-landscape',
    );
    expect(getDisplayProfile({ isMobileApp: true, width: 800, height: 1000 })).toBe(
      'expanded-portrait',
    );
  });

  it('puts the threshold at a short side of 600 CSS px', () => {
    expect(COMPACT_MAX_SHORT_SIDE).toBe(600);
    expect(getDisplayProfile({ isMobileApp: true, width: 599, height: 900 })).toBe('compact');
    expect(getDisplayProfile({ isMobileApp: true, width: 600, height: 900 })).toBe(
      'expanded-portrait',
    );
    expect(getDisplayProfile({ isMobileApp: true, width: 900, height: 599 })).toBe('compact');
    expect(getDisplayProfile({ isMobileApp: true, width: 900, height: 600 })).toBe(
      'expanded-landscape',
    );
  });

  it('treats a square unfolded screen as portrait', () => {
    expect(getDisplayProfile({ isMobileApp: true, width: 800, height: 800 })).toBe(
      'expanded-portrait',
    );
  });
});

describe('getBookLayoutKind', () => {
  it('maps fixed-layout books to fixed and the rest to reflow', () => {
    expect(getBookLayoutKind(true)).toBe('fixed');
    expect(getBookLayoutKind(false)).toBe('reflow');
  });
});

describe('pickProfileLayout', () => {
  it('keeps only the four remembered fields that are set', () => {
    const picked = pickProfileLayout({
      scrolled: true,
      animated: false,
      spreadMode: 'none',
      maxColumnCount: 2,
      zoomLevel: 120,
      maxInlineSize: undefined,
    } as Partial<ViewSettings>);
    expect(picked).toEqual({
      scrolled: true,
      animated: false,
      spreadMode: 'none',
      maxColumnCount: 2,
    });
    expect(pickProfileLayout({ scrolled: undefined } as Partial<ViewSettings>)).toEqual({});
  });
});

describe('resolveProfileLayout', () => {
  it('uses the defaults for fixed-layout books when nothing is remembered', () => {
    expect(resolveProfileLayout(undefined, 'desktop', 'fixed')).toEqual({
      scrolled: false,
      spreadMode: 'auto',
      animated: false,
    });
    expect(resolveProfileLayout(undefined, 'compact', 'fixed')).toEqual({
      scrolled: true,
      spreadMode: 'none',
    });
    expect(resolveProfileLayout(undefined, 'expanded-landscape', 'fixed')).toEqual({
      scrolled: false,
      spreadMode: 'auto',
      animated: true,
    });
    expect(resolveProfileLayout(undefined, 'expanded-portrait', 'fixed')).toEqual({
      scrolled: true,
      spreadMode: 'none',
    });
  });

  it('has no defaults for reflowable books', () => {
    expect(DEFAULT_PROFILE_LAYOUTS.desktop?.reflow).toBeUndefined();
    for (const profile of [
      'desktop',
      'compact',
      'expanded-landscape',
      'expanded-portrait',
    ] as const)
      expect(resolveProfileLayout(undefined, profile, 'reflow')).toEqual({});
  });

  it('lets the remembered slot override the defaults field by field', () => {
    const layouts: DisplayProfileLayouts = {
      compact: { fixed: { spreadMode: 'auto' } },
      desktop: { reflow: { maxColumnCount: 1 } },
    };
    expect(resolveProfileLayout(layouts, 'compact', 'fixed')).toEqual({
      scrolled: true,
      spreadMode: 'auto',
    });
    expect(resolveProfileLayout(layouts, 'desktop', 'reflow')).toEqual({ maxColumnCount: 1 });
    expect(resolveProfileLayout(layouts, 'compact', 'reflow')).toEqual({});
  });
});

describe('withRememberedLayout', () => {
  it('writes only the given slot and leaves the input untouched', () => {
    const layouts: DisplayProfileLayouts = {
      compact: { fixed: { scrolled: true }, reflow: { maxColumnCount: 1 } },
      desktop: { fixed: { animated: false } },
    };
    const snapshot = JSON.stringify(layouts);
    const next = withRememberedLayout(layouts, 'compact', 'fixed', { spreadMode: 'auto' });
    expect(JSON.stringify(layouts)).toBe(snapshot);
    expect(next).toEqual({
      compact: { fixed: { scrolled: true, spreadMode: 'auto' }, reflow: { maxColumnCount: 1 } },
      desktop: { fixed: { animated: false } },
    });
  });

  it('creates the slot when there is none', () => {
    expect(
      withRememberedLayout(undefined, 'expanded-landscape', 'reflow', { scrolled: false }),
    ).toEqual({ 'expanded-landscape': { reflow: { scrolled: false } } });
  });
});

describe('readDisplayProfile', () => {
  it('reads the app type and the window size', () => {
    mockAppService = { isMobileApp: true };
    setViewport(412, 915);
    expect(readDisplayProfile()).toBe('compact');
    setViewport(1000, 800);
    expect(readDisplayProfile()).toBe('expanded-landscape');
    mockAppService = { isMobileApp: false };
    expect(readDisplayProfile()).toBe('desktop');
  });

  it('stays off on iPhone Duo, whose poses lay out the book themselves', () => {
    mockAppService = { isMobileApp: true };
    useThemeStore.setState({ isIPhoneDuo: true });
    expect(readDisplayProfile()).toBeNull();
    expect(getCurrentProfileLayout({ displayProfileLayouts: undefined }, true)).toEqual({});
  });

  it('resolves the layout for the current screen and book kind', () => {
    mockAppService = { isMobileApp: true };
    setViewport(412, 915);
    expect(getCurrentProfileLayout({ displayProfileLayouts: undefined }, true)).toEqual({
      scrolled: true,
      spreadMode: 'none',
    });
    expect(getCurrentProfileLayout({ displayProfileLayouts: undefined }, false)).toEqual({});
  });
});

describe('keepBaseProfileFields', () => {
  const base = { scrolled: false, spreadMode: 'auto', animated: true } as ViewSettings;

  afterEach(() => clearAppliedProfileLayout('book-1'));

  it('keeps the book config value for a field the profile put there', () => {
    setAppliedProfileLayout('book-1', 'compact', { scrolled: true, spreadMode: 'none' });
    const next = {
      scrolled: true,
      spreadMode: 'none',
      animated: false,
      zoomLevel: 120,
    } as ViewSettings;
    expect(keepBaseProfileFields('book-1', base, next)).toEqual({
      scrolled: false,
      spreadMode: 'auto',
      animated: false,
      zoomLevel: 120,
    });
    expect(next.scrolled).toBe(true);
  });

  it('writes a value that differs from what the profile put there', () => {
    setAppliedProfileLayout('book-1', 'compact', { scrolled: true });
    const next = { scrolled: false, spreadMode: 'none' } as ViewSettings;
    expect(keepBaseProfileFields('book-1', base, next)).toEqual({
      scrolled: false,
      spreadMode: 'none',
    });
  });

  it('passes the settings through for a book with no profile layout', () => {
    const next = { scrolled: true } as ViewSettings;
    expect(keepBaseProfileFields('book-2', base, next)).toBe(next);
    expect(getAppliedProfileLayout('book-2')).toBeUndefined();
  });
});
