import { useEnv } from '@/context/EnvContext';

/** Narrower than this a web window lays out as a phone (the reader's own breakpoint). */
const MIN_DESKTOP_WIDTH = 640;

interface PlatformFlags {
  isDesktopApp?: boolean;
  isMobile?: boolean;
}

interface WindowLike {
  matchMedia?: (query: string) => { matches: boolean };
  innerWidth: number;
}

/**
 * Whether annotations can be picked with a mouse and driven from a keyboard:
 * the desktop app, or the web app in a wide window whose main pointer is
 * precise. Phones and tablets keep their tap-to-open behavior.
 */
export const isDesktopPointer = (
  appService: PlatformFlags | null | undefined,
  win: WindowLike | undefined = typeof window === 'undefined' ? undefined : window,
): boolean => {
  if (!appService || appService.isMobile) return false;
  if (appService.isDesktopApp) return true;
  if (!win) return false;
  const fine = win.matchMedia?.('(pointer: fine)').matches ?? false;
  return fine && win.innerWidth >= MIN_DESKTOP_WIDTH;
};

export const useDesktopPointer = (): boolean => {
  const { appService } = useEnv();
  return isDesktopPointer(appService);
};
