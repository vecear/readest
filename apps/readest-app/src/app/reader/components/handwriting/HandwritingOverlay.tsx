import React, { useEffect, useRef, useState } from 'react';

import { Insets } from '@/types/misc';
import { eventDispatcher } from '@/utils/event';
import { useTranslation } from '@/hooks/useTranslation';
import { useReaderStore } from '@/store/readerStore';
import { useBookData } from '@/store/bookDataStore';
import { useHandwriting } from '../../hooks/useHandwriting';
import HandwritingCanvas from './HandwritingCanvas';
import { HandwritingDock } from './HandwritingBars';
import TextboxOverlay, { type TextboxOverlayHandle } from '../textbox/TextboxOverlay';
import { useTextboxStyle } from '../textbox/useTextboxStyle';
import type { TextboxStyle } from '../textbox/useTextboxes';

interface HandwritingOverlayProps {
  bookKey: string;
  gridInsets: Insets;
}

/**
 * Ink layer for one open book. Always paints the page's ink; while drawing
 * (started from the header's pen button, or by tapping existing ink) it takes
 * pen input and swaps the reader's header and footer for its own bars.
 */
const HandwritingOverlay: React.FC<HandwritingOverlayProps> = ({ bookKey, gridInsets }) => {
  const _ = useTranslation();
  const hw = useHandwriting(bookKey);
  const { visible, editable, enabled, setEnabled, setErasing, hitTest } = hw;
  const { setHoveredBookKey } = useReaderStore();
  // Text boxes need a fixed page to sit on, and a pen backend that lets go of
  // the page for typing (the BOOX one owns the panel while it is up).
  const fixedLayout = !!useBookData(bookKey)?.isFixedLayout;
  const textAvailable = fixedLayout && hw.lineAvailable !== false;
  const [textMode, setTextMode] = useState(false);
  // New boxes take the saved style; the dock shows the selected box's own.
  const textStyle = useTextboxStyle();
  const [selectedTextStyle, setSelectedTextStyle] = useState<TextboxStyle | null>(null);
  const shownTextStyle = selectedTextStyle ?? textStyle.style;
  const textboxRef = useRef<TextboxOverlayHandle | null>(null);
  const textActive = enabled && textMode && textAvailable;

  useEffect(() => {
    if (!enabled) setTextMode(false);
  }, [enabled]);

  // Drawing is started from the header's instant annotation tools, which
  // leaves the reader's header and footer up; the dock takes their place, and
  // the canvas takes the tap that would hide them. Each session starts with the pen: an eraser
  // left on last time would silently wipe ink instead of drawing.
  useEffect(() => {
    if (!enabled) return;
    setHoveredBookKey(null);
    setErasing(false);
  }, [enabled, setHoveredBookKey, setErasing]);

  useEffect(() => {
    const onHandwritingEvent = (event: CustomEvent) => {
      const { action, bookKey: target } = event.detail as { action: string; bookKey: string };
      if (target !== bookKey) return;
      if (action === 'toggle') setEnabled(!enabled);
    };
    eventDispatcher.on('handwriting', onHandwritingEvent);
    return () => {
      eventDispatcher.off('handwriting', onHandwritingEvent);
    };
  }, [bookKey, enabled, setEnabled]);

  // A tap on existing ink opens it for editing instead of turning the page.
  useEffect(() => {
    if (!editable || enabled) return;
    const onTap = (event: CustomEvent) => {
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
      if (!hitTest(windowX, windowY)) return false;
      setEnabled(true);
      return true;
    };
    eventDispatcher.onSync('iframe-single-click', onTap);
    return () => {
      eventDispatcher.offSync('iframe-single-click', onTap);
    };
  }, [bookKey, editable, enabled, hitTest, setEnabled]);

  if (!visible) return null;

  return (
    <>
      <HandwritingCanvas
        layers={hw.layers}
        cellRect={hw.cellRect}
        interactive={hw.enabled && !textActive}
        overlayRef={hw.containerRef}
        attach={hw.attach}
        detach={hw.detach}
      />
      {fixedLayout && (
        <TextboxOverlay
          ref={textboxRef}
          bookKey={bookKey}
          active={textActive}
          style={textStyle.style}
          onSelectedStyleChange={setSelectedTextStyle}
        />
      )}
      {hw.enabled && (
        <HandwritingDock
          bottomInset={gridInsets.bottom}
          erasing={hw.erasing}
          onToggleErase={() => {
            setTextMode(false);
            hw.setErasing(!hw.erasing);
          }}
          onUndo={() => (textActive ? textboxRef.current?.undo() : hw.undo())}
          onRedo={() => (textActive ? textboxRef.current?.redo() : hw.redo())}
          onTurnLeft={() => hw.turnPage('left')}
          onTurnRight={() => hw.turnPage('right')}
          penColor={hw.penColor}
          penWidth={hw.penWidth}
          onSelectColor={hw.selectPenColor}
          onSelectWidth={hw.selectPenWidth}
          onSave={() => {
            if (!hw.saveDrawing()) return;
            eventDispatcher.dispatch('toast', {
              type: 'info',
              timeout: 1500,
              message: _('Drawing saved'),
            });
          }}
          onClose={() => setEnabled(false)}
          tool={hw.tool}
          onSelectTool={(tool) => {
            setTextMode(false);
            hw.selectTool(tool);
          }}
          lineAvailable={hw.lineAvailable}
          textAvailable={textAvailable}
          textActive={textActive}
          onSelectText={() => {
            hw.setErasing(false);
            setTextMode(true);
          }}
          textColor={shownTextStyle.color}
          textPt={shownTextStyle.pt}
          onSelectTextColor={(color) => {
            textStyle.setColor(color);
            textboxRef.current?.restyle({ color });
          }}
          onSelectTextPt={(pt) => {
            textStyle.setPt(pt);
            textboxRef.current?.restyle({ pt });
          }}
        />
      )}
    </>
  );
};

export default HandwritingOverlay;
