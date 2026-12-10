import { useMemo } from 'react';

import { useEnv } from '@/context/EnvContext';
import { textboxPaper, type Paper } from '@/services/textbox/background';
import { useReaderStore } from '@/store/readerStore';
import { useThemeStore } from '@/store/themeStore';

/**
 * The backing of text boxes with `bg` in a book: the page color the reader
 * sees, worked out from the theme and the book's view settings.
 */
export function useTextboxPaper(bookKey: string, isPDF: boolean): Paper {
  const { appService } = useEnv();
  const viewSettings = useReaderStore((state) => state.viewStates[bookKey]?.viewSettings);
  const { themeCode, isDarkMode } = useThemeStore();
  // WebKit cannot recolor a PDF canvas, so the theme never reaches the page there.
  const themeApplies = appService?.supportsCanvasContext2DFilter !== false;
  const mono = !!viewSettings?.isEink && !viewSettings?.isColorEink;
  return useMemo(() => {
    const paper = textboxPaper({
      isPDF,
      isDarkMode,
      themeBg: themeCode.bg,
      applyThemeToPDF: themeApplies && !!viewSettings?.applyThemeToPDF,
      invertImgColorInDark: !!viewSettings?.invertImgColorInDark,
      overrideColor: !!viewSettings?.overrideColor,
      isEink: !!viewSettings?.isEink,
      isColorEink: !!viewSettings?.isColorEink,
    });
    // Black-and-white e-ink: plain paper for every box, whatever its color.
    return mono ? { ...paper, mono: true as const } : paper;
  }, [
    mono,
    isPDF,
    isDarkMode,
    themeCode.bg,
    themeApplies,
    viewSettings?.applyThemeToPDF,
    viewSettings?.invertImgColorInDark,
    viewSettings?.overrideColor,
    viewSettings?.isEink,
    viewSettings?.isColorEink,
  ]);
}
