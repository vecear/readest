import clsx from 'clsx';
import React, { useLayoutEffect, useRef, useState } from 'react';
import { RiCloseLine } from 'react-icons/ri';

import { useTranslation } from '@/hooks/useTranslation';
import { frameAt, placeTextbox, pointOnPage, type PageFrame } from '@/services/textbox/layout';
import type { TextboxNote } from '@/services/textbox/notes';
import { followPointerDrag } from '../annotationSelect/pointerDrag';

// A press that moves less than this (CSS px) is a tap, not a drag.
const DRAG_THRESHOLD = 4;
// CSS px per wheel delta unit, by WheelEvent.deltaMode (pixel, line, page).
const WHEEL_LINE_PX = 16;

interface TextboxLayerProps {
  layerRef: (el: HTMLDivElement | null) => void;
  /** The layer's own top-left in window coordinates. */
  origin: { left: number; top: number };
  /** The pages on screen. */
  frames: PageFrame[];
  boxes: TextboxNote[];
  /** The text tool is on: taps add, edit, move and delete boxes. */
  active: boolean;
  editingId: string | null;
  selectedId: string | null;
  editText: string;
  onEditTextChange: (text: string) => void;
  onCreate: (page: number, x: number, y: number) => void;
  onEdit: (id: string) => void;
  /** Ends the current edit. */
  onCommit: () => void;
  /** Moves a box; `page` is set when it was dropped on another page on screen. */
  onMove: (id: string, x: number, y: number, page?: number) => void;
  onDelete: (id: string) => void;
  onDeselect: () => void;
  /** Scrolls or pans the page under the layer by a wheel turn (CSS px). */
  onScroll?: (dx: number, dy: number) => void;
  /**
   * Desktop, no tool on: boxes take a click (select), a drag (move) and a
   * double click (edit); the rest of the page stays the reader's.
   */
  selectable?: boolean;
  onSelect?: (id: string) => void;
  /** Sets a box's width (fraction of its page) from its edge handle. */
  onResize?: (id: string, w: number) => void;
}

interface Drag {
  id: string;
  dx: number;
  dy: number;
}

interface Resize {
  id: string;
  dw: number;
}

/**
 * Typed text over fixed-layout pages, in HTML so a box can take focus and an
 * input method. Each box is placed from its page's frame on screen. With the
 * text tool off, every tap goes through to the page underneath.
 */
const TextboxLayer: React.FC<TextboxLayerProps> = ({
  layerRef,
  origin,
  frames,
  boxes,
  active,
  editingId,
  selectedId,
  editText,
  onEditTextChange,
  onCreate,
  onEdit,
  onCommit,
  onMove,
  onDelete,
  onDeselect,
  onScroll,
  selectable = false,
  onSelect,
  onResize,
}) => {
  const _ = useTranslation();
  const [drag, setDrag] = useState<Drag | null>(null);
  const [resizing, setResizing] = useState<Resize | null>(null);
  const interactive = active || selectable;
  // Whether a box was open or selected when this tap began; the tap then only
  // closes it, the way a tap away ends an edit anywhere else.
  const busyAtPressRef = useRef(false);
  const fieldRef = useRef<HTMLTextAreaElement | null>(null);

  // The field grows with its text.
  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight}px`;
  }, [editText, editingId]);

  const onLayerPointerDown = (event: React.PointerEvent) => {
    if (event.target !== event.currentTarget) return;
    // A box selected on a page since turned away is not on screen to close.
    const selected = boxes.find((b) => b.id === selectedId);
    const selectedShown = !!selected && frames.some((f) => f.index === selected.box.page);
    busyAtPressRef.current = !!editingId || selectedShown;
  };

  const onLayerClick = (event: React.MouseEvent) => {
    if (!active || event.target !== event.currentTarget) return;
    if (busyAtPressRef.current || editingId) {
      busyAtPressRef.current = false;
      onDeselect();
      return;
    }
    const point = { x: event.clientX, y: event.clientY };
    const frame = frameAt(frames, point);
    if (!frame) return;
    const { x, y } = pointOnPage(point, frame.rect);
    onCreate(frame.index, x, y);
  };

  // The layer covers the page while the tool is on, so the wheel would stop
  // here; hand it on. A ctrl+wheel is a pinch zoom, left alone.
  const onLayerWheel = (event: React.WheelEvent) => {
    if (!active || !onScroll || event.ctrlKey) return;
    const unit =
      event.deltaMode === 1 ? WHEEL_LINE_PX : event.deltaMode === 2 ? window.innerHeight : 1;
    onScroll(event.deltaX * unit, event.deltaY * unit);
  };

  const startPress = (event: React.PointerEvent, box: TextboxNote, frame: PageFrame) => {
    event.stopPropagation();
    if (!interactive || editingId === box.id || event.button > 0) return;
    const start = { x: event.clientX, y: event.clientY };
    let dragging = false;
    const offset = (e: PointerEvent) => ({ dx: e.clientX - start.x, dy: e.clientY - start.y });
    followPointerDrag(event, {
      onMove: (e) => {
        const { dx, dy } = offset(e);
        if (!dragging && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
        dragging = true;
        setDrag({ id: box.id, dx, dy });
      },
      onEnd: (e) => {
        setDrag(null);
        if (e?.type !== 'pointerup') return;
        if (!dragging) {
          if (active) onEdit(box.id);
          else onSelect?.(box.id);
          return;
        }
        const { dx, dy } = offset(e);
        // Dropped on the facing page of a spread: the box goes to that page,
        // its corner taken from where it now is on screen.
        const target = frameAt(frames, { x: e.clientX, y: e.clientY });
        if (target && target.index !== frame.index) {
          const left = frame.rect.left + box.box.x * frame.rect.width + dx;
          const top = frame.rect.top + box.box.y * frame.rect.height + dy;
          onMove(
            box.id,
            (left - target.rect.left) / target.rect.width,
            (top - target.rect.top) / target.rect.height,
            target.index,
          );
        } else {
          onMove(box.id, box.box.x + dx / frame.rect.width, box.box.y + dy / frame.rect.height);
        }
        if (!active) onSelect?.(box.id);
      },
    });
  };

  const startResize = (event: React.PointerEvent, box: TextboxNote, frame: PageFrame) => {
    event.stopPropagation();
    event.preventDefault();
    if (event.button > 0) return;
    const startX = event.clientX;
    followPointerDrag(event, {
      onMove: (e) => setResizing({ id: box.id, dw: e.clientX - startX }),
      onEnd: (e) => {
        setResizing(null);
        const dw = e ? e.clientX - startX : 0;
        if (e?.type === 'pointerup' && dw !== 0) {
          onResize?.(box.id, box.box.w + dw / frame.rect.width);
        }
      },
    });
  };

  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div
      ref={layerRef}
      data-testid='textbox-layer'
      className='absolute inset-0 overflow-hidden'
      style={{ pointerEvents: active ? 'auto' : 'none', cursor: active ? 'text' : undefined }}
      onPointerDown={onLayerPointerDown}
      onClick={onLayerClick}
      onWheel={onLayerWheel}
    >
      {boxes.map((box) => {
        const frame = frames.find((f) => f.index === box.box.page);
        if (!frame) return null;
        const editing = editingId === box.id;
        if (!editing && !box.note.trim()) return null;
        const placed = placeTextbox(box.box, frame.rect, origin);
        const moving = drag?.id === box.id ? drag : null;
        const marked = interactive && (editing || selectedId === box.id);
        const widened = resizing?.id === box.id ? resizing.dw : 0;
        // Only a box the tool or a desktop click owns shows its outline; a
        // selectable one hints at itself under the pointer.
        const outline = active
          ? marked
            ? editing
              ? 'outline-dashed outline-1'
              : 'outline outline-1'
            : 'outline-dashed outline-1'
          : selectable
            ? marked
              ? editing
                ? 'outline-dashed outline-1'
                : 'outline outline-1'
              : 'hover:outline-dashed hover:outline-1'
            : null;
        return (
          <div
            key={box.id}
            data-testid={`textbox-${box.id}`}
            data-textbox-id={box.id}
            role='group'
            aria-label={_('Text Box')}
            className={clsx(
              'absolute rounded-sm',
              active && !editing && 'cursor-move',
              selectable && !active && !editing && 'cursor-pointer',
              outline,
            )}
            style={{
              left: placed.left + (moving?.dx ?? 0),
              top: placed.top + (moving?.dy ?? 0),
              width: Math.max(1, placed.width + widened),
              fontSize: `${placed.fontSize}px`,
              color: box.color,
              outlineColor: interactive
                ? 'color-mix(in srgb, currentColor 60%, transparent)'
                : undefined,
              lineHeight: 1.3,
              pointerEvents: interactive ? 'auto' : 'none',
              touchAction: interactive ? 'none' : undefined,
            }}
            onPointerDown={(event) => startPress(event, box, frame)}
            onDoubleClick={(event) => {
              if (!interactive || editing) return;
              event.stopPropagation();
              onEdit(box.id);
            }}
          >
            {editing ? (
              <textarea
                ref={fieldRef}
                // eslint-disable-next-line jsx-a11y/no-autofocus
                autoFocus
                rows={1}
                value={editText}
                placeholder={_('Type here')}
                spellCheck={false}
                onChange={(event) => onEditTextChange(event.target.value)}
                onBlur={onCommit}
                onKeyDown={(event) => {
                  event.stopPropagation();
                  const finish =
                    event.key === 'Escape' ||
                    (event.key === 'Enter' && (event.ctrlKey || event.metaKey));
                  if (finish && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    onCommit();
                  }
                }}
                // Transparent, so the page shows through while typing; the
                // box's dashed outline marks where the text goes.
                className='block w-full resize-none overflow-hidden border-0 bg-transparent p-0 outline-none'
                style={{
                  font: 'inherit',
                  color: 'inherit',
                  lineHeight: 'inherit',
                  caretColor: 'currentcolor',
                }}
              />
            ) : (
              <div className='whitespace-pre-wrap break-words select-none'>{box.note}</div>
            )}
            {marked && onResize && (
              <div
                data-testid={`textbox-resize-${box.id}`}
                aria-hidden='true'
                className='absolute top-1/2 h-4 w-2 -translate-y-1/2 cursor-ew-resize rounded-sm'
                style={{
                  // Below the delete button, which covers it on a one-line box.
                  top: 'max(50%, 20px)',
                  right: -5,
                  backgroundColor: 'color-mix(in srgb, currentColor 60%, transparent)',
                  touchAction: 'none',
                }}
                onPointerDown={(event) => startResize(event, box, frame)}
              />
            )}
            {(active || marked) && (
              <button
                type='button'
                aria-label={_('Delete')}
                className='bg-base-100 border-base-300 text-base-content absolute -end-2.5 -top-2.5 flex h-5 w-5 items-center justify-center rounded-full border p-0 text-xs'
                style={{ fontSize: 12 }}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  onDelete(box.id);
                }}
              >
                <RiCloseLine />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default TextboxLayer;
