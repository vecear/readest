import clsx from 'clsx';
import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';

import { useTranslation } from '@/hooks/useTranslation';
import {
  TEXTBOX_BG_OPACITY,
  textboxBackgroundFill,
  textboxBoxPaper,
  type Paper,
} from '@/services/textbox/background';
import { frameAt, placeTextbox, pointOnPage, type PageFrame } from '@/services/textbox/layout';
import type { TextboxNote } from '@/services/textbox/notes';
import {
  handleCursor,
  resizeTextbox,
  TEXTBOX_HANDLES,
  type TextboxGeometry,
  type TextboxHandle,
} from '@/services/textbox/resize';
import { followPointerDrag } from '../annotationSelect/pointerDrag';
import AnnotationDeleteButton from './AnnotationDeleteButton';
import { inTextboxPanel } from './panelTarget';
import { touchDeleteSpot, touchGripSpot, type LayerSize, type TouchCorner } from './touchControls';
import TextboxInputBar from './TextboxInputBar';
import { useCoarsePointer } from './useCoarsePointer';

// A press that moves less than this (CSS px) is a tap, not a drag.
const DRAG_THRESHOLD = 4;
// A finger wobbles further on a tap (Android's touch slop is 8 dp).
const TOUCH_DRAG_THRESHOLD = 10;
// On a touch screen a selected box has a grip on each corner and none on the
// sides: eight 40 px targets would cover a short box and leave nothing to
// drag. The bottom ones come last, on top where a short box's corners meet.
const TOUCH_HANDLES: readonly TouchCorner[] = ['nw', 'ne', 'sw', 'se'];
// CSS px per wheel delta unit, by WheelEvent.deltaMode (pixel, line, page).
const WHEEL_LINE_PX = 16;
// The selection frame and its grips sit this far (CSS px) outside the text.
const FRAME_PAD = 6;
// The delete button's center over a box with grips: its 40 px touch target
// clears the top right grip's 24 px one.
const DELETE_ABOVE_GRIP = -(FRAME_PAD + 34);
// The backing of a box with `bg` reaches this far past its text (in ems, at
// least BG_MIN_PAD CSS px), as a spread shadow so the text keeps its place.
const BG_PAD_EM = 0.2;
const BG_MIN_PAD = 2;
const WHITE_PAPER: Paper = { color: '#ffffff', opacity: TEXTBOX_BG_OPACITY };
// Where each grip's center sits on the frame.
const HANDLE_SPOT: Record<TextboxHandle, { left: string; top: string }> = {
  nw: { left: `-${FRAME_PAD}px`, top: `-${FRAME_PAD}px` },
  ne: { left: `calc(100% + ${FRAME_PAD}px)`, top: `-${FRAME_PAD}px` },
  sw: { left: `-${FRAME_PAD}px`, top: `calc(100% + ${FRAME_PAD}px)` },
  se: { left: `calc(100% + ${FRAME_PAD}px)`, top: `calc(100% + ${FRAME_PAD}px)` },
  n: { left: '50%', top: `-${FRAME_PAD}px` },
  s: { left: '50%', top: `calc(100% + ${FRAME_PAD}px)` },
  w: { left: `-${FRAME_PAD}px`, top: '50%' },
  e: { left: `calc(100% + ${FRAME_PAD}px)`, top: '50%' },
};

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
  /** Selects a box: a desktop click, or a finger's tap or drag with the tool on. */
  onSelect?: (id: string) => void;
  /** Sets a box's place, width and height (page fractions) from a grip. */
  onResize?: (id: string, geometry: TextboxGeometry) => void;
  /**
   * The backing of boxes with `bg` and no color or opacity of their own: the
   * page's color as shown (default white). `mono` (black-and-white e-ink)
   * keeps it for every box.
   */
  paper?: Paper;
}

interface Drag {
  id: string;
  dx: number;
  dy: number;
}

interface Resize {
  id: string;
  geometry: TextboxGeometry;
}

/**
 * Measures how tall `text` wraps at a width, set the way `boxEl` sets its
 * text: an unseen copy inside the box, so it takes the box's font. Heights
 * and widths are page fractions.
 */
const textMeter = (boxEl: Element, text: string, page: { width: number; height: number }) => {
  const probe = document.createElement('div');
  probe.className = 'whitespace-pre-wrap break-words';
  probe.setAttribute('aria-hidden', 'true');
  Object.assign(probe.style, {
    position: 'absolute',
    left: '0',
    top: '0',
    visibility: 'hidden',
    pointerEvents: 'none',
  });
  // A field gives a trailing new line a line of its own; a div only does
  // with something on it.
  probe.textContent = text.endsWith('\n') ? `${text} ` : text;
  boxEl.appendChild(probe);
  return {
    height: (w: number) => {
      probe.style.width = `${Math.max(1, w * page.width)}px`;
      return probe.getBoundingClientRect().height / page.height;
    },
    dispose: () => probe.remove(),
  };
};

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
  paper = WHITE_PAPER,
}) => {
  const _ = useTranslation();
  const [drag, setDrag] = useState<Drag | null>(null);
  const [resizing, setResizing] = useState<Resize | null>(null);
  const interactive = active || selectable;
  // Whether a box was open or selected when this tap began; the tap then only
  // closes it, the way a tap away ends an edit anywhere else.
  const busyAtPressRef = useRef(false);
  const fieldRef = useRef<HTMLTextAreaElement | null>(null);
  // On a touch screen the text is typed in a bar below the page, at a size
  // that can be read; the box shows it, set as it will be saved.
  const coarse = useCoarsePointer();
  const editingShown = !!editingId && boxes.some((b) => b.id === editingId);
  // The layer clips; a finger's grip and delete button are kept inside it.
  const layerElRef = useRef<HTMLDivElement | null>(null);
  const [layerSize, setLayerSize] = useState<LayerSize | null>(null);
  const setLayer = useCallback(
    (el: HTMLDivElement | null) => {
      layerElRef.current = el;
      layerRef(el);
    },
    [layerRef],
  );
  useLayoutEffect(() => {
    const el = layerElRef.current;
    if (!el) return;
    const measure = () => {
      const width = el.clientWidth;
      const height = el.clientHeight;
      setLayerSize((prev) =>
        !width || !height
          ? null
          : prev?.width === width && prev.height === height
            ? prev
            : { width, height },
      );
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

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
    // A finger's tap first selects the box, showing its grip and delete
    // button; a tap on the selected box opens it. A mouse opens it at once.
    const finger = event.pointerType === 'touch';
    const threshold = finger ? TOUCH_DRAG_THRESHOLD : DRAG_THRESHOLD;
    const selectByFinger = () => {
      if (coarse && editingId) onCommit();
      onSelect?.(box.id);
    };
    let dragging = false;
    const offset = (e: PointerEvent) => ({ dx: e.clientX - start.x, dy: e.clientY - start.y });
    followPointerDrag(event, {
      onMove: (e) => {
        const { dx, dy } = offset(e);
        if (!dragging && Math.hypot(dx, dy) < threshold) return;
        dragging = true;
        setDrag({ id: box.id, dx, dy });
      },
      onEnd: (e) => {
        setDrag(null);
        if (e?.type !== 'pointerup') return;
        if (!dragging) {
          if (active && finger && selectedId !== box.id) selectByFinger();
          else if (active) {
            // The bar's field kept its focus (see onMouseDown below), so the
            // box typed in there has not been saved by a blur.
            if (coarse && editingId) onCommit();
            onEdit(box.id);
          } else onSelect?.(box.id);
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
        else if (finger) selectByFinger();
      },
    });
  };

  const startResize = (
    event: React.PointerEvent<HTMLElement>,
    box: TextboxNote,
    frame: PageFrame,
    handle: TextboxHandle,
  ) => {
    event.stopPropagation();
    event.preventDefault();
    if (event.button > 0) return;
    const boxEl = event.currentTarget.closest('[data-textbox-id]');
    const meter = boxEl
      ? textMeter(boxEl, editingId === box.id ? editText : box.note, frame.rect)
      : null;
    const start = {
      box: box.box,
      page: frame.rect,
      contentHeight: (w: number) => meter?.height(w) ?? 0,
    };
    const x0 = event.clientX;
    const y0 = event.clientY;
    const sized = (e: PointerEvent) => resizeTextbox(start, handle, e.clientX - x0, e.clientY - y0);
    followPointerDrag(event, {
      onMove: (e) => setResizing({ id: box.id, geometry: sized(e) }),
      onEnd: (e) => {
        // Sized while the meter is still in the box: what the drag showed.
        const moved = e?.type === 'pointerup' && (e.clientX !== x0 || e.clientY !== y0);
        const geometry = moved ? sized(e) : null;
        meter?.dispose();
        setResizing(null);
        if (geometry) onResize?.(box.id, geometry);
      },
    });
  };

  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div
      ref={setLayer}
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
        // While a grip is dragged, the box is drawn at the size it will be saved at.
        const sized = resizing?.id === box.id ? { ...box.box, ...resizing.geometry } : box.box;
        const placed = placeTextbox(sized, frame.rect, origin);
        const moving = drag?.id === box.id ? drag : null;
        const marked = interactive && (editing || selectedId === box.id);
        // A finger's grips would cover the text being typed; they come back
        // once the edit ends and the box stays selected.
        const grips = marked && !!onResize && !(coarse && editing);
        const typedInBar = coarse && editing;
        const shownAt = {
          left: placed.left + (moving?.dx ?? 0),
          top: placed.top + (moving?.dy ?? 0),
          width: Math.max(1, placed.width),
        };
        const deleteSpot = coarse
          ? touchDeleteSpot(shownAt, FRAME_PAD, layerSize)
          : { top: grips ? DELETE_ABOVE_GRIP : 0, right: grips ? -FRAME_PAD : 0 };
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
        const bgPad = Math.max(BG_MIN_PAD, placed.fontSize * BG_PAD_EM);
        // The box's own color and opacity, else the page's paper.
        const backing = box.box.bg ? textboxBackgroundFill(textboxBoxPaper(box.box, paper)) : '';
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
              left: shownAt.left,
              top: shownAt.top,
              width: shownAt.width,
              // A set height holds the box open; longer text still grows it.
              minHeight: placed.minHeight,
              fontSize: `${placed.fontSize}px`,
              color: box.color,
              outlineColor: interactive
                ? 'color-mix(in srgb, currentColor 60%, transparent)'
                : undefined,
              // The frame runs through the grips, clear of the text.
              outlineOffset: grips ? FRAME_PAD : undefined,
              lineHeight: 1.3,
              // A backing in the page's color hides the print under the text.
              ...(box.box.bg && {
                backgroundColor: backing,
                boxShadow: `0 0 0 ${bgPad}px ${backing}`,
                borderRadius: bgPad,
              }),
              pointerEvents: interactive ? 'auto' : 'none',
              touchAction: interactive ? 'none' : undefined,
            }}
            onPointerDown={(event) => startPress(event, box, frame)}
            // A tap opens the box at pointerup; the mousedown the browser
            // sends after it would take the focus off the bar's field and
            // end that edit at once.
            onMouseDown={coarse ? (event) => event.preventDefault() : undefined}
            onDoubleClick={(event) => {
              if (!interactive || editing) return;
              event.stopPropagation();
              onEdit(box.id);
            }}
          >
            {typedInBar ? (
              <div className='whitespace-pre-wrap break-words select-none'>
                {editText || <span className='opacity-50'>{_('Type here')}</span>}
              </div>
            ) : editing ? (
              <textarea
                ref={fieldRef}
                // eslint-disable-next-line jsx-a11y/no-autofocus
                autoFocus
                rows={1}
                value={editText}
                placeholder={_('Type here')}
                spellCheck={false}
                onChange={(event) => onEditTextChange(event.target.value)}
                // The floating style panel keeps the edit going (it ends it
                // itself when the focus leaves it for elsewhere).
                onBlur={(event) => {
                  if (!inTextboxPanel(event.relatedTarget)) onCommit();
                }}
                onKeyDown={(event) => {
                  event.stopPropagation();
                  const finish =
                    event.key === 'Escape' ||
                    (event.key === 'Enter' && (event.ctrlKey || event.metaKey));
                  if (finish && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    onCommit();
                    // Escape steps out of the box too, so one more closes the tool.
                    if (event.key === 'Escape') onDeselect();
                  }
                }}
                // Transparent, so the page shows through while typing; the
                // box's dashed outline marks where the text goes.
                className='block w-full resize-none overflow-hidden border-0 bg-transparent p-0 outline-none placeholder:text-current placeholder:opacity-50'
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
            {marked && (
              // On the top right corner; with grips shown, above the top
              // right one, clear of its hit area. A finger's sits outside
              // the frame, on screen, clear of the four corner grips.
              <AnnotationDeleteButton
                top={deleteSpot.top}
                right={deleteSpot.right}
                onDelete={() => onDelete(box.id)}
              />
            )}
            {grips &&
              (coarse ? TOUCH_HANDLES : TEXTBOX_HANDLES).map((handle) => (
                <div
                  key={handle}
                  data-testid={`textbox-handle-${handle}-${box.id}`}
                  aria-hidden='true'
                  // A transparent hit area around a small square in the text
                  // color: 24 px for a mouse, 40 px for a finger.
                  className={clsx(
                    'absolute z-10 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center',
                    coarse ? 'h-10 w-10' : 'h-6 w-6',
                  )}
                  style={{
                    ...(coarse
                      ? touchGripSpot(shownAt, FRAME_PAD, layerSize, handle as TouchCorner)
                      : HANDLE_SPOT[handle]),
                    cursor: handleCursor(handle),
                    touchAction: 'none',
                  }}
                  onPointerDown={(event) => startResize(event, box, frame, handle)}
                >
                  <span
                    className={clsx(
                      'block rounded-[2px] border border-white',
                      coarse ? 'h-3.5 w-3.5' : 'h-2.5 w-2.5',
                    )}
                    style={{
                      backgroundColor: 'currentColor',
                      boxShadow: '0 0 0 1px rgb(0 0 0 / 0.35)',
                    }}
                  />
                </div>
              ))}
          </div>
        );
      })}
      {coarse && editingShown && (
        <TextboxInputBar
          text={editText}
          onChange={onEditTextChange}
          onCommit={onCommit}
          onDeselect={onDeselect}
        />
      )}
    </div>
  );
};

export default TextboxLayer;
