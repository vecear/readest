import type { EnvConfigType } from '@/services/environment';
import type { ViewSettings, WritingMode } from '@/types/book';
import { useReaderStore } from '@/store/readerStore';
import { saveViewSettings } from '@/helpers/settings';
import { getBookDirFromWritingMode, getBookLangCode } from '@/utils/book';
import { isCJKEnv } from '@/utils/misc';
import { MIGHT_BE_RTL_LANGS } from '@/services/constants';

// Readest CCL (FORK_WRITING_MODE_TOGGLE): the one path both the Layout panel's
// Writing Mode buttons and the View menu's Vertical Text toggle take.

/** Books the Layout panel offers Writing Mode for: CJK-like languages, or a CJK UI. */
export const mightBeVerticalBook = (language: string | string[] | undefined) =>
  MIGHT_BE_RTL_LANGS.includes(getBookLangCode(language)) || isCJKEnv();

/** Whether the text on screen runs vertically: the forced mode, else the book's own. */
export const isVerticalText = (viewSettings: Pick<ViewSettings, 'writingMode' | 'vertical'>) =>
  viewSettings.writingMode === 'vertical-rl' ||
  (!viewSettings.writingMode?.startsWith('horizontal') && !!viewSettings.vertical);

/** The mode the Vertical Text toggle switches to. */
export const getToggledWritingMode = (
  viewSettings: Pick<ViewSettings, 'writingMode' | 'vertical'>,
): WritingMode => (isVerticalText(viewSettings) ? 'horizontal-tb' : 'vertical-rl');

/**
 * Saves the book's writing mode and rebuilds the viewer in it. Any change of
 * mode can change the text's axis or the page progression, which the live
 * paginator does not re-lay out, so it always rebuilds; the rebuild reopens at
 * the position on screen (FORK_KEEP_POSITION_ON_RECREATE). The styles are left
 * for the rebuild: restyling the live view first would relocate it in a broken
 * layout.
 */
export const applyWritingMode = async (
  envConfig: EnvConfigType,
  bookKey: string,
  writingMode: WritingMode,
) => {
  const { getViewSettings, getView, recreateViewer } = useReaderStore.getState();
  const viewSettings = getViewSettings(bookKey);
  if (!viewSettings || viewSettings.writingMode === writingMode) return;
  viewSettings.vertical = writingMode.includes('vertical');
  // Writing mode is per book only: the global write is skipped.
  await saveViewSettings(envConfig, bookKey, 'writingMode', writingMode, true, false);
  const view = getView(bookKey);
  if (view) view.book.dir = getBookDirFromWritingMode(writingMode);
  recreateViewer(envConfig, bookKey);
};
