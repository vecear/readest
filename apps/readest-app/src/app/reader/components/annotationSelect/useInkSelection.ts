import { useCallback, useEffect, useRef, useState } from 'react';

import type { PageRect } from '@/services/handwriting/coords';
import { eventDispatcher } from '@/utils/event';

/** The ink edits one-stroke selection needs (useHandwriting provides them). */
export interface InkStrokeEditor {
  strokeAt: (x: number, y: number) => string | null;
  strokeBounds: (id: string) => PageRect | null;
  removeStroke: (id: string) => boolean;
  moveStroke: (id: string, dxPx: number, dyPx: number) => boolean;
}

interface InkSelectionOptions {
  bookKey: string;
  /** Desktop with no drawing tool on: a click on a stroke selects it. */
  active: boolean;
  /** Strokes can be moved (fixed-layout pages). */
  movable: boolean;
  ink: InkStrokeEditor;
  onSelect?: () => void;
}

/**
 * One stroke picked with a mouse in normal reading. A click on ink selects
 * the topmost stroke there instead of turning the page; any other click or
 * press drops the selection and goes on as usual.
 */
export function useInkSelection({ bookKey, active, movable, ink, onSelect }: InkSelectionOptions) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const inkRef = useRef(ink);
  inkRef.current = ink;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const clear = useCallback(() => setSelectedId(null), []);

  useEffect(() => {
    if (!active) {
      setSelectedId(null);
      return;
    }
    const onClick = (event: CustomEvent) => {
      const {
        bookKey: target,
        windowX,
        windowY,
      } = (event.detail ?? {}) as {
        bookKey?: string;
        windowX?: number;
        windowY?: number;
      };
      if (target !== bookKey || windowX === undefined || windowY === undefined) return false;
      const id = inkRef.current.strokeAt(windowX, windowY);
      setSelectedId(id);
      if (!id) return false;
      onSelectRef.current?.();
      return true;
    };
    eventDispatcher.onSync('iframe-single-click', onClick);
    return () => eventDispatcher.offSync('iframe-single-click', onClick);
  }, [active, bookKey]);

  // A press outside the outline (the header, a text box) drops the selection;
  // one on the page arrives as a click above.
  useEffect(() => {
    if (!selectedId) return;
    const onPress = (event: Event) => {
      const target = event.target as Element | null;
      if (target?.closest?.('[data-ink-selection]')) return;
      setSelectedId(null);
    };
    // A press on the page drops it too; a click on a stroke selects it again.
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'iframe-mousedown' && event.data.bookKey === bookKey) {
        setSelectedId(null);
      }
    };
    window.addEventListener('pointerdown', onPress, true);
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('pointerdown', onPress, true);
      window.removeEventListener('message', onMessage);
    };
  }, [selectedId, bookKey]);

  const bounds = selectedId ? ink.strokeBounds(selectedId) : null;

  // Turned away, undone or erased: nothing left to show as selected.
  useEffect(() => {
    if (selectedId && !bounds) setSelectedId(null);
  }, [selectedId, bounds]);

  const deleteSelected = useCallback((): boolean => {
    if (!selectedId) return false;
    const removed = inkRef.current.removeStroke(selectedId);
    setSelectedId(null);
    return removed;
  }, [selectedId]);

  /** Moves the selected stroke by window pixels. */
  const nudge = useCallback(
    (dxPx: number, dyPx: number): boolean => {
      if (!selectedId || !movable) return false;
      return inkRef.current.moveStroke(selectedId, dxPx, dyPx);
    },
    [selectedId, movable],
  );

  const clearSelection = useCallback((): boolean => {
    if (!selectedId) return false;
    setSelectedId(null);
    return true;
  }, [selectedId]);

  return { selectedId, bounds, clear, clearSelection, deleteSelected, nudge };
}
