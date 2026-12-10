import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';

import { useReaderStore } from '@/store/readerStore';
import { useBookData } from '@/store/bookDataStore';
import { pageWidthPt } from '@/services/textbox/layout';
import TextboxLayer from './TextboxLayer';
import { usePageFrames } from './usePageFrames';
import { useTextboxes, type TextboxStyle } from './useTextboxes';
import { useTextboxKeys, type TextboxKeyActions } from './useTextboxKeys';
import { useTextboxPaper } from './useTextboxPaper';

export interface TextboxOverlayHandle extends TextboxKeyActions {
  undo: () => void;
  redo: () => void;
  /** Applies a toolbar color, size or backing to the selected box. */
  restyle: (style: Partial<TextboxStyle>) => void;
}

interface TextboxOverlayProps {
  bookKey: string;
  /** The text tool is on. */
  active: boolean;
  /** Color and size for new boxes. */
  style: TextboxStyle;
  /** The selected box's color and size, or null with no box selected. */
  onSelectedStyleChange?: (style: TextboxStyle | null) => void;
  /** Desktop: boxes can be selected, moved and opened with no tool on. */
  selectable?: boolean;
}

/** The text boxes of a fixed-layout book, shown on their pages at all times. */
const TextboxOverlay = forwardRef<TextboxOverlayHandle, TextboxOverlayProps>(
  ({ bookKey, active, style, onSelectedStyleChange, selectable = false }, ref) => {
    const [layerEl, setLayerEl] = useState<HTMLDivElement | null>(null);
    // Sizes are in points of the page: a PDF page knows its width in points;
    // other fixed layouts (comics, fixed-layout EPUB) are taken as A4.
    const bookData = useBookData(bookKey);
    const isPDF = (bookData?.docFormat ?? bookData?.book?.format) === 'PDF';
    const { origin, frames } = usePageFrames(bookKey, layerEl, isPDF);
    const framesRef = useRef(frames);
    framesRef.current = frames;
    const widthOf = useCallback((page: number) => pageWidthPt(framesRef.current, page), []);
    const tb = useTextboxes(bookKey, style, widthOf);
    const paper = useTextboxPaper(bookKey, isPDF);
    const { getView } = useReaderStore();

    const keys = useTextboxKeys({
      bookKey,
      frames,
      boxes: tb.boxes,
      selectedId: tb.selectedId,
      editingId: tb.editingId,
      create: tb.create,
      nudge: tb.nudge,
      stepSize: tb.stepSize,
      startEdit: tb.startEdit,
      removeSelected: tb.removeSelected,
      deselect: tb.deselect,
      selectable: selectable && !active,
    });

    useImperativeHandle(
      ref,
      () => ({ ...keys, undo: tb.undo, redo: tb.redo, restyle: tb.restyle }),
      [keys, tb.undo, tb.redo, tb.restyle],
    );

    // Leaving the text tool (or the book) ends the edit as a tap away would.
    const commitRef = useRef(tb.commit);
    commitRef.current = tb.commit;
    const { deselect } = tb;
    const wasActiveRef = useRef(active);
    useEffect(() => {
      const wasActive = wasActiveRef.current;
      wasActiveRef.current = active;
      if (active || !wasActive) return;
      commitRef.current();
      deselect();
    }, [active, deselect]);
    useEffect(() => () => commitRef.current(), []);

    // A box whose page was turned away is no longer selected: a color or size
    // picked on another page must not restyle it unseen.
    const { selectedId, boxes } = tb;

    // The toolbar shows the selected box's own color and size.
    const selectedColor = tb.selectedStyle?.color;
    const selectedPt = tb.selectedStyle?.pt;
    const selectedBg = !!tb.selectedStyle?.bg;
    useEffect(() => {
      onSelectedStyleChange?.(
        selectedColor !== undefined && selectedPt !== undefined
          ? { color: selectedColor, pt: selectedPt, ...(selectedBg && { bg: true }) }
          : null,
      );
    }, [selectedColor, selectedPt, selectedBg, onSelectedStyleChange]);

    useEffect(() => {
      if (!selectedId || frames.length === 0) return;
      const selected = boxes.find((b) => b.id === selectedId);
      if (selected && !frames.some((f) => f.index === selected.box.page)) deselect();
    }, [selectedId, boxes, frames, deselect]);

    return (
      <TextboxLayer
        layerRef={setLayerEl}
        origin={origin}
        frames={frames}
        boxes={tb.boxes}
        active={active}
        editingId={tb.editingId}
        selectedId={tb.selectedId}
        editText={tb.editText}
        onEditTextChange={tb.setEditText}
        onCreate={tb.create}
        onEdit={tb.startEdit}
        onCommit={tb.commit}
        onMove={tb.move}
        onDelete={tb.remove}
        onDeselect={tb.deselect}
        onScroll={(dx, dy) => void getView(bookKey)?.pan(dx, dy)}
        selectable={selectable && !active}
        onSelect={tb.select}
        onResize={tb.resize}
        paper={paper}
      />
    );
  },
);

TextboxOverlay.displayName = 'TextboxOverlay';

export default TextboxOverlay;
