import type React from 'react';

interface PointerDragHandlers {
  onMove: (event: PointerEvent) => void;
  /** The press ended: a pointerup or pointercancel, or null when a newer press took over. */
  onEnd: (event: PointerEvent | null) => void;
}

// The press being followed, ended by the next one if its release never came.
let endCurrent: (() => void) | null = null;

/**
 * Follows one press on an element until it is released. The element holds
 * the pointer: with no tool on, the page's iframe sits under the pointer once
 * a mouse outruns what it drags, and its events never reach this window, so
 * the release would be lost and the drag never saved.
 */
export const followPointerDrag = (
  event: React.PointerEvent<Element>,
  { onMove, onEnd }: PointerDragHandlers,
) => {
  endCurrent?.();
  try {
    event.currentTarget.setPointerCapture?.(event.pointerId);
  } catch {
    // Not an active pointer (a synthetic event): the window listeners still follow it.
  }
  const stop = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    if (endCurrent === abort) endCurrent = null;
  };
  const onUp = (e: PointerEvent) => {
    stop();
    onEnd(e);
  };
  const abort = () => {
    stop();
    onEnd(null);
  };
  endCurrent = abort;
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
};
