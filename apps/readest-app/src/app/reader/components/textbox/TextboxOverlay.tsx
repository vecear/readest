import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';

import { useReaderStore } from '@/store/readerStore';
import { useBookData } from '@/store/bookDataStore';
import { pageWidthPt } from '@/services/textbox/layout';
import TextboxLayer from './TextboxLayer';
import { usePageFrames } from './usePageFrames';
import { useTextboxes, type TextboxStyle } from './useTextboxes';

export interface TextboxOverlayHandle {
  undo: () => void;
  redo: () => void;
  /** Applies a toolbar color or size to the selected box. */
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
}

/** The text boxes of a fixed-layout book, shown on their pages at all times. */
const TextboxOverlay = forwardRef<TextboxOverlayHandle, TextboxOverlayProps>(
  ({ bookKey, active, style, onSelectedStyleChange }, ref) => {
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
    const { getView } = useReaderStore();

    useImperativeHandle(ref, () => ({ undo: tb.undo, redo: tb.redo, restyle: tb.restyle }), [
      tb.undo,
      tb.redo,
      tb.restyle,
    ]);

    // Leaving the text tool (or the book) ends the edit as a tap away would.
    const commitRef = useRef(tb.commit);
    commitRef.current = tb.commit;
    const { deselect } = tb;
    useEffect(() => {
      if (active) return;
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
    useEffect(() => {
      onSelectedStyleChange?.(
        selectedColor !== undefined && selectedPt !== undefined
          ? { color: selectedColor, pt: selectedPt }
          : null,
      );
    }, [selectedColor, selectedPt, onSelectedStyleChange]);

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
      />
    );
  },
);

TextboxOverlay.displayName = 'TextboxOverlay';

export default TextboxOverlay;
