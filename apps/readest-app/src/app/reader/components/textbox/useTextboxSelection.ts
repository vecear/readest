import { useCallback } from 'react';

import type { TextboxNote, TextboxPatch } from '@/services/textbox/notes';
import { fontSizeToPt, ptToFontSize, stepPt } from '@/services/textbox/style';

interface TextboxSelectionDeps {
  boxes: TextboxNote[];
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  patch: (id: string, update: TextboxPatch) => void;
  remove: (id: string) => void;
  pageWidthPt: (page: number) => number;
}

/**
 * Edits on the selected box that need no typing: what the keyboard and a
 * desktop click do to a box. Each returns whether it found a box to act on,
 * so a shortcut it doesn't apply to can fall through to its other meaning.
 */
export function useTextboxSelection({
  boxes,
  selectedId,
  setSelectedId,
  patch,
  remove,
  pageWidthPt,
}: TextboxSelectionDeps) {
  const selectedBox = useCallback(
    () => (selectedId ? (boxes.find((b) => b.id === selectedId) ?? null) : null),
    [boxes, selectedId],
  );

  const select = useCallback((id: string) => setSelectedId(id), [setSelectedId]);

  /** Moves the selected box by a fraction of its page. */
  const nudge = useCallback(
    (dx: number, dy: number): boolean => {
      const box = selectedBox();
      if (!box) return false;
      patch(box.id, { x: box.box.x + dx, y: box.box.y + dy });
      return true;
    },
    [selectedBox, patch],
  );

  /**
   * Sets a box's place, width and font size from a grip, as one change (one
   * save, one undo step); the width is held at its minimum.
   */
  const resize = useCallback(
    (id: string, geometry: Pick<TextboxPatch, 'x' | 'y' | 'w' | 'fontSize'>) => patch(id, geometry),
    [patch],
  );

  /** Steps the selected box's font size to the next offered size. */
  const stepSize = useCallback(
    (direction: 1 | -1): boolean => {
      const box = selectedBox();
      if (!box) return false;
      const widthPt = pageWidthPt(box.box.page);
      const pt = stepPt(fontSizeToPt(box.box.fontSize, widthPt), direction);
      patch(box.id, { fontSize: ptToFontSize(pt, widthPt) });
      return true;
    },
    [selectedBox, patch, pageWidthPt],
  );

  const removeSelected = useCallback((): boolean => {
    const box = selectedBox();
    if (!box) return false;
    remove(box.id);
    return true;
  }, [selectedBox, remove]);

  return { selectedBox, select, nudge, resize, stepSize, removeSelected };
}
