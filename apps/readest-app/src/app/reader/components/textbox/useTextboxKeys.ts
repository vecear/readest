import { useEffect, useMemo, useRef } from 'react';

import type { PageFrame } from '@/services/textbox/layout';
import type { TextboxNote } from '@/services/textbox/notes';
import { frameNearest, newBoxSpot, pxToPage } from '@/services/textbox/placement';
import { inTextboxPanel } from './panelTarget';

/** What the keyboard can do to the text boxes; each returns whether it acted. */
export interface TextboxKeyActions {
  /** Whether a box is selected (and on screen) or open for typing. */
  hasSelection: () => boolean;
  isEditing: () => boolean;
  /** Adds a box in the middle of the page on screen and opens it. */
  createAtCenter: () => boolean;
  /** Moves the selected box by screen pixels. */
  nudge: (dxPx: number, dyPx: number) => boolean;
  stepSize: (direction: 1 | -1) => boolean;
  editSelected: () => boolean;
  deleteSelected: () => boolean;
  /** Drops the selection; false when there was none. */
  clearSelection: () => boolean;
}

interface TextboxKeyDeps {
  bookKey: string;
  frames: PageFrame[];
  boxes: TextboxNote[];
  selectedId: string | null;
  editingId: string | null;
  create: (page: number, x: number, y: number) => void;
  nudge: (dx: number, dy: number) => boolean;
  stepSize: (direction: 1 | -1) => boolean;
  startEdit: (id: string) => void;
  removeSelected: () => boolean;
  deselect: () => void;
  /** Desktop selection with no tool on: a press anywhere else drops it. */
  selectable: boolean;
}

/** Keyboard actions on the text boxes, and dropping a desktop selection on a press elsewhere. */
export function useTextboxKeys(deps: TextboxKeyDeps): TextboxKeyActions {
  const ref = useRef(deps);
  ref.current = deps;

  const shownSelection = () => {
    const { boxes, selectedId, frames } = ref.current;
    const box = selectedId ? boxes.find((b) => b.id === selectedId) : null;
    const frame = box ? frames.find((f) => f.index === box.box.page) : null;
    return box && frame ? { box, frame } : null;
  };

  const actions = useMemo<TextboxKeyActions>(
    () => ({
      hasSelection: () => !!shownSelection() || !!ref.current.editingId,
      isEditing: () => !!ref.current.editingId,
      createAtCenter: () => {
        const { frames, create } = ref.current;
        const center = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
        const frame = frameNearest(frames, center);
        if (!frame) return false;
        const { x, y } = newBoxSpot();
        create(frame.index, x, y);
        return true;
      },
      nudge: (dxPx, dyPx) => {
        const shown = shownSelection();
        if (!shown || ref.current.editingId) return false;
        const { dx, dy } = pxToPage(dxPx, dyPx, shown.frame.rect);
        return ref.current.nudge(dx, dy);
      },
      stepSize: (direction) => (shownSelection() ? ref.current.stepSize(direction) : false),
      editSelected: () => {
        const shown = shownSelection();
        if (!shown || ref.current.editingId) return false;
        ref.current.startEdit(shown.box.id);
        return true;
      },
      deleteSelected: () =>
        shownSelection() && !ref.current.editingId ? ref.current.removeSelected() : false,
      clearSelection: () => {
        if (!ref.current.selectedId) return false;
        ref.current.deselect();
        return true;
      },
    }),
    [],
  );

  const { selectable, selectedId, bookKey } = deps;
  useEffect(() => {
    if (!selectable || !selectedId) return;
    const onPress = (event: Event) => {
      const target = event.target as Element | null;
      if (target?.closest?.('[data-textbox-id]') || inTextboxPanel(target)) return;
      ref.current.deselect();
    };
    // Presses on the page itself happen in its iframe and arrive as messages.
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'iframe-mousedown' && event.data.bookKey === bookKey) {
        ref.current.deselect();
      }
    };
    window.addEventListener('pointerdown', onPress, true);
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('pointerdown', onPress, true);
      window.removeEventListener('message', onMessage);
    };
  }, [selectable, selectedId, bookKey]);

  return actions;
}
