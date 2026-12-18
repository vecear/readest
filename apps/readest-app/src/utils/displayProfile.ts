import type { ViewSettings } from '@/types/book';
import { getInitializedAppService } from '@/services/environment';
import { FORK_DISPLAY_PROFILES } from '@/utils/fork';

/**
 * Display profiles: the screen situations a reader keeps a layout for
 * (see FORK_DISPLAY_PROFILES).
 *
 * - `desktop`: the desktop app and the web app, whatever the window size.
 * - `compact`: a phone screen, or a foldable's cover screen, either way up.
 * - `expanded-landscape`: a foldable's inner screen held wide.
 * - `expanded-portrait`: a foldable's inner screen held tall.
 */
export type DisplayProfile = 'desktop' | 'compact' | 'expanded-landscape' | 'expanded-portrait';

/** Fixed-layout books (PDF, CBZ, pre-paginated EPUB) and reflowable ones. */
export type BookLayoutKind = 'fixed' | 'reflow';

export const PROFILE_LAYOUT_KEYS = [
  'scrolled',
  'animated',
  'spreadMode',
  'maxColumnCount',
] as const;
export type ProfileLayoutKey = (typeof PROFILE_LAYOUT_KEYS)[number];
export type ProfileLayout = Partial<Pick<ViewSettings, ProfileLayoutKey>>;
export type DisplayProfileLayouts = Partial<
  Record<DisplayProfile, Partial<Record<BookLayoutKind, ProfileLayout>>>
>;

/**
 * A mobile screen whose short side is under this many CSS px is a phone or a
 * cover screen; the Z Fold's cover screen is about 412 wide, its inner
 * screen well over 700 on both sides.
 */
export const COMPACT_MAX_SHORT_SIDE = 600;

/**
 * Once a fold, unfold or turn has settled for this long, the profile is
 * checked again; the change itself is applied as soon as the window resizes.
 */
export const PROFILE_RESIZE_DEBOUNCE_MS = 200;

/**
 * Used until the reader picks something in a profile. Reflowable books have
 * none: they keep the global and per-book settings until a choice is made.
 */
export const DEFAULT_PROFILE_LAYOUTS: DisplayProfileLayouts = {
  desktop: { fixed: { scrolled: false, spreadMode: 'auto', animated: false } },
  compact: { fixed: { scrolled: true, spreadMode: 'none' } },
  'expanded-landscape': { fixed: { scrolled: false, spreadMode: 'auto', animated: true } },
  'expanded-portrait': { fixed: { scrolled: true, spreadMode: 'none' } },
};

export const getDisplayProfile = ({
  isMobileApp,
  width,
  height,
}: {
  isMobileApp: boolean;
  width: number;
  height: number;
}): DisplayProfile => {
  if (!isMobileApp) return 'desktop';
  if (Math.min(width, height) < COMPACT_MAX_SHORT_SIDE) return 'compact';
  return width > height ? 'expanded-landscape' : 'expanded-portrait';
};

export const getBookLayoutKind = (isFixedLayout: boolean): BookLayoutKind =>
  isFixedLayout ? 'fixed' : 'reflow';

/** The remembered fields of `settings` that hold a value. */
export const pickProfileLayout = (settings: Partial<ViewSettings>): ProfileLayout => {
  const layout: Record<string, unknown> = {};
  for (const key of PROFILE_LAYOUT_KEYS) {
    if (settings[key] !== undefined) layout[key] = settings[key];
  }
  return layout as ProfileLayout;
};

/** The layout in effect for a profile and book kind: defaults, then what was remembered. */
export const resolveProfileLayout = (
  layouts: DisplayProfileLayouts | undefined,
  profile: DisplayProfile,
  kind: BookLayoutKind,
): ProfileLayout => ({
  ...DEFAULT_PROFILE_LAYOUTS[profile]?.[kind],
  ...layouts?.[profile]?.[kind],
});

/** `layouts` with `layout` written into one slot. The input is not mutated. */
export const withRememberedLayout = (
  layouts: DisplayProfileLayouts | undefined,
  profile: DisplayProfile,
  kind: BookLayoutKind,
  layout: ProfileLayout,
): DisplayProfileLayouts => ({
  ...layouts,
  [profile]: {
    ...layouts?.[profile],
    [kind]: { ...layouts?.[profile]?.[kind], ...layout },
  },
});

// Whether this is an iPhone Duo. The theme store, which learns it, registers
// the check, so this module stays free of store imports.
let isIPhoneDuo: () => boolean = () => false;

export const registerIPhoneDuoCheck = (check: () => boolean) => {
  isIPhoneDuo = check;
};

/**
 * This screen's profile, or null when display profiles are off. They stay
 * off on iPhone Duo, whose poses already lay the book out (see utils/duo).
 */
export const readDisplayProfile = (): DisplayProfile | null => {
  if (!FORK_DISPLAY_PROFILES || typeof window === 'undefined') return null;
  if (isIPhoneDuo()) return null;
  return getDisplayProfile({
    isMobileApp: getInitializedAppService()?.isMobileApp === true,
    width: window.innerWidth,
    height: window.innerHeight,
  });
};

/** The layout in effect on this screen for a book; empty when profiles are off. */
export const getCurrentProfileLayout = (
  settings: { displayProfileLayouts?: DisplayProfileLayouts },
  isFixedLayout: boolean,
): ProfileLayout => {
  const profile = readDisplayProfile();
  if (!profile) return {};
  return resolveProfileLayout(
    settings.displayProfileLayouts,
    profile,
    getBookLayoutKind(isFixedLayout),
  );
};

// --- What the profile put into each open book's view settings ---------------

interface AppliedProfileLayout {
  profile: DisplayProfile;
  layout: ProfileLayout;
}

const appliedLayouts = new Map<string, AppliedProfileLayout>();

export const setAppliedProfileLayout = (
  bookKey: string,
  profile: DisplayProfile,
  layout: ProfileLayout,
) => {
  appliedLayouts.set(bookKey, { profile, layout });
};

export const getAppliedProfileLayout = (bookKey: string): AppliedProfileLayout | undefined =>
  appliedLayouts.get(bookKey);

export const clearAppliedProfileLayout = (bookKey: string) => {
  appliedLayouts.delete(bookKey);
};

/**
 * The view settings to keep in the book's config. A field still holding the
 * value the display profile put there keeps the config's own value: profile
 * layouts stay on this device, and the book config syncs to the others.
 */
export const keepBaseProfileFields = (
  bookKey: string,
  base: Partial<ViewSettings> | undefined,
  next: ViewSettings,
): ViewSettings => {
  const applied = appliedLayouts.get(bookKey)?.layout;
  if (!applied) return next;
  const kept: Record<string, unknown> = { ...next };
  for (const key of PROFILE_LAYOUT_KEYS) {
    if (applied[key] === undefined || next[key] !== applied[key]) continue;
    if (base?.[key] === undefined) delete kept[key];
    else kept[key] = base[key];
  }
  return kept as unknown as ViewSettings;
};
