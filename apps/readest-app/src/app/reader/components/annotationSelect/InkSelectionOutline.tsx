import clsx from 'clsx';
import React, { useState } from 'react';

import type { PageRect } from '@/services/handwriting/coords';
import { followPointerDrag } from './pointerDrag';
import AnnotationDeleteButton from '../textbox/AnnotationDeleteButton';

/** Room (CSS px) between a stroke and its selection outline. */
const PAD = 4;
// A press that moves less than this (CSS px) is a click, not a drag.
const DRAG_THRESHOLD = 3;

interface InkSelectionOutlineProps {
  /** The stroke's drawn bounds, in window pixels. */
  bounds: PageRect;
  /** The ink layer's own top-left in window pixels. */
  origin: { left: number; top: number };
  movable?: boolean;
  /** Drops the stroke moved by window pixels. */
  onMove?: (dxPx: number, dyPx: number) => void;
  /** Deletes the stroke (undoable), from a button on the outline's corner. */
  onDelete?: () => void;
}

/** The outline of a selected stroke; dragging it moves the stroke where it may move. */
const InkSelectionOutline: React.FC<InkSelectionOutlineProps> = ({
  bounds,
  origin,
  movable = false,
  onMove,
  onDelete,
}) => {
  const [offset, setOffset] = useState<{ dx: number; dy: number } | null>(null);

  const onPointerDown = (event: React.PointerEvent) => {
    event.stopPropagation();
    if (!movable || event.button > 0) return;
    event.preventDefault();
    const start = { x: event.clientX, y: event.clientY };
    let dragging = false;
    const delta = (e: PointerEvent) => ({ dx: e.clientX - start.x, dy: e.clientY - start.y });
    followPointerDrag(event, {
      onMove: (e) => {
        const d = delta(e);
        if (!dragging && Math.hypot(d.dx, d.dy) < DRAG_THRESHOLD) return;
        dragging = true;
        setOffset(d);
      },
      onEnd: (e) => {
        setOffset(null);
        if (!dragging || e?.type !== 'pointerup') return;
        const { dx, dy } = delta(e);
        onMove?.(dx, dy);
      },
    });
  };

  return (
    <div
      data-testid='ink-selection'
      data-ink-selection=''
      // Only its delete button is for assistive tech; the outline is a picture.
      aria-hidden={onDelete ? undefined : 'true'}
      className={clsx(
        'border-base-content/60 absolute rounded-sm border border-dashed',
        movable ? 'cursor-move' : 'cursor-default',
      )}
      style={{
        left: bounds.left - origin.left - PAD + (offset?.dx ?? 0),
        top: bounds.top - origin.top - PAD + (offset?.dy ?? 0),
        width: bounds.width + PAD * 2,
        height: bounds.height + PAD * 2,
        pointerEvents: 'auto',
        touchAction: 'none',
        // Shows on light, dark and sepia pages alike.
        boxShadow: '0 0 0 1px color-mix(in srgb, var(--color-base-100, #fff) 70%, transparent)',
      }}
      onPointerDown={onPointerDown}
    >
      {onDelete && <AnnotationDeleteButton top={0} right={0} onDelete={onDelete} />}
    </div>
  );
};

export default InkSelectionOutline;
