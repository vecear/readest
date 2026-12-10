import { useMemo, useRef } from 'react';

import { useEnv } from '@/context/EnvContext';
import useShortcuts from '@/hooks/useShortcuts';
import { useTranslation } from '@/hooks/useTranslation';
import { exportAnnotatedPdf } from '@/services/pdfExport/exportBook';
import { useBookDataStore } from '@/store/bookDataStore';
import {
  createAnnotationKeyHandlers,
  createTextModeKeyGuard,
  type AnnotationKeyContext,
} from './annotationKeys';

/** Everything but the export, which this hook does itself. */
export type AnnotationShortcutContext = Omit<AnnotationKeyContext, 'exportPdf'>;

/**
 * Desktop keyboard shortcuts for drawing and text boxes, registered through
 * the reader's shortcut registry so they show in the shortcuts help and can be
 * rebound. They listen in the capture phase (and, for keys typed on the page,
 * on the channel dispatched before the reader's), so a key they take, an
 * arrow moving a selected box, never also turns the page.
 */
export function useAnnotationShortcuts(bookKey: string, context: AnnotationShortcutContext) {
  const _ = useTranslation();
  const { appService } = useEnv();
  const getBookData = useBookDataStore((s) => s.getBookData);
  const getConfig = useBookDataStore((s) => s.getConfig);

  const exportPdf = () => {
    const bookData = getBookData(bookKey);
    const book = bookData?.book;
    if (!appService || !book || book.format !== 'PDF') return false;
    void exportAnnotatedPdf({
      appService,
      book,
      file: bookData?.file ?? null,
      booknotes: getConfig(bookKey)?.booknotes ?? [],
      _,
    });
    return true;
  };

  const ref = useRef<AnnotationKeyContext>({ ...context, exportPdf });
  ref.current = { ...context, exportPdf };

  const { handlers, guard } = useMemo(() => {
    const live = new Proxy({} as AnnotationKeyContext, {
      get: (_target, prop) => ref.current[prop as keyof AnnotationKeyContext],
    });
    return { handlers: createAnnotationKeyHandlers(live), guard: createTextModeKeyGuard(live) };
  }, []);

  useShortcuts(handlers, [], {
    capture: true,
    iframeChannel: 'iframe-page-turn-keydown',
    onUnhandledKey: guard,
  });
}
