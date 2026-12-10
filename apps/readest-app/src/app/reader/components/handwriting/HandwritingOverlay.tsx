import React, { useCallback, useEffect, useRef, useState } from 'react';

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
import { useTextModeStore } from '../textbox/textModeStore';
import { useDesktopAnnotations } from '../annotationSelect/useDesktopAnnotations';
import InkSelectionOutline from '../annotationSelect/InkSelectionOutline';
import { useToolSwitch } from '../tools/useToolSwitch';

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
  const textMode = useTextModeStore((state) => !!state.modes[bookKey]);
  const optionsRequested = useTextModeStore((state) => !!state.optionsRequests[bookKey]);
  const setTextModeFor = useTextModeStore((state) => state.setTextMode);
  const requestOptions = useTextModeStore((state) => state.requestOptions);
  const setTextMode = useCallback(
    (on: boolean) => setTextModeFor(bookKey, on),
    [setTextModeFor, bookKey],
  );
  const onOptionsOpened = useCallback(
    () => requestOptions(bookKey, false),
    [requestOptions, bookKey],
  );
  // New boxes take the saved style; the dock shows the selected box's own.
  const textStyle = useTextboxStyle();
  const [selectedTextStyle, setSelectedTextStyle] = useState<TextboxStyle | null>(null);
  const shownTextStyle = selectedTextStyle ?? textStyle.style;
  const textboxRef = useRef<TextboxOverlayHandle | null>(null);
  const textActive = enabled && textMode && textAvailable;
  // A style picked for a box is kept for the next new box too.
  const { setColor, setPt, setBg, setBgColor, setBgOpacity } = textStyle;
  const rememberTextStyle = useCallback(
    ({ color, pt, bg, bgColor, bgOpacity }: Partial<TextboxStyle>) => {
      if (color !== undefined) setColor(color);
      if (pt !== undefined) setPt(pt);
      if (bg !== undefined) setBg(bg);
      if (bgColor !== undefined) setBgColor(bgColor);
      if (bgOpacity !== undefined) setBgOpacity(bgOpacity);
    },
    [setColor, setPt, setBg, setBgColor, setBgOpacity],
  );

  /** Finishes the drawing as one annotation; true when it had ink. */
  const saveDrawing = () => {
    if (!hw.saveDrawing()) return false;
    eventDispatcher.dispatch('toast', {
      type: 'info',
      timeout: 1500,
      message: _('Drawing saved'),
    });
    return true;
  };

  // At most one tool on: the header, the dock and the keys all switch here.
  const tools = useToolSwitch({ bookKey, hw, textActive, setTextMode, saveDrawing });
  const { takePendingErase } = tools;

  // Desktop: pick a stroke or box with the mouse, and the keyboard shortcuts.
  const desk = useDesktopAnnotations({
    bookKey,
    hw,
    textboxRef,
    textAvailable,
    textActive,
    tools,
    textSelected: selectedTextStyle !== null,
    saveDrawing,
  });

  useEffect(() => {
    if (!enabled) setTextMode(false);
  }, [enabled, setTextMode]);

  // Drawing is started from the header's instant annotation tools, which
  // leaves the reader's header and footer up; the dock takes their place, and
  // the canvas takes the tap that would hide them. Each session starts with the pen: an eraser
  // left on last time would silently wipe ink instead of drawing.
  useEffect(() => {
    if (!enabled) return;
    setHoveredBookKey(null);
    setErasing(takePendingErase());
  }, [enabled, setHoveredBookKey, setErasing, takePendingErase]);

  useEffect(() => {
    const onHandwritingEvent = (event: CustomEvent) => {
      const { action, bookKey: target } = event.detail as { action: string; bookKey: string };
      if (target !== bookKey) return;
      // Instant Draw: on, switched to from text mode, or off when in use.
      if (action === 'toggle') tools.toggle('ink');
      // The header's Text button: straight into text mode with its options
      // showing, or out of the tools when text mode is already on.
      if (action === 'text' && textAvailable && tools.toggle('text')) requestOptions(bookKey);
    };
    eventDispatcher.on('handwriting', onHandwritingEvent);
    return () => {
      eventDispatcher.off('handwriting', onHandwritingEvent);
    };
  }, [bookKey, textAvailable, tools, requestOptions]);

  // A tap on existing ink opens it for editing instead of turning the page.
  // On desktop a click selects the stroke instead (useDesktopAnnotations).
  const desktop = desk.desktop;
  useEffect(() => {
    if (!editable || enabled || desktop) return;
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
  }, [bookKey, editable, enabled, desktop, hitTest, setEnabled]);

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
      {desk.ink.bounds && (
        <InkSelectionOutline
          bounds={desk.ink.bounds}
          origin={hw.cellRect}
          movable={!!hw.strokeMovable}
          onMove={desk.ink.nudge}
          onDelete={desk.ink.deleteSelected}
        />
      )}
      {fixedLayout && (
        <TextboxOverlay
          ref={textboxRef}
          bookKey={bookKey}
          active={textActive}
          style={textStyle.style}
          onSelectedStyleChange={setSelectedTextStyle}
          selectable={desktop}
          stylePanel={desktop}
          onStylePicked={rememberTextStyle}
        />
      )}
      {hw.enabled && (
        <HandwritingDock
          bottomInset={gridInsets.bottom}
          erasing={hw.erasing}
          onToggleErase={() => tools.pick('eraser')}
          onUndo={() => (textActive ? textboxRef.current?.undo() : hw.undo())}
          onRedo={() => (textActive ? textboxRef.current?.redo() : hw.redo())}
          onTurnLeft={() => hw.turnPage('left')}
          onTurnRight={() => hw.turnPage('right')}
          penColor={hw.penColor}
          penWidth={hw.penWidth}
          onSelectColor={hw.selectPenColor}
          onSelectWidth={hw.selectPenWidth}
          onSave={saveDrawing}
          onClose={() => tools.close()}
          tool={hw.tool}
          onSelectTool={(tool) => tools.pick(tool)}
          lineAvailable={hw.lineAvailable}
          textAvailable={textAvailable}
          textActive={textActive}
          onSelectText={() => tools.pick('text')}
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
          textBg={!!shownTextStyle.bg}
          onSelectTextBg={(bg) => {
            textStyle.setBg(bg);
            textboxRef.current?.restyle({ bg });
          }}
          textBgColor={shownTextStyle.bgColor}
          textBgOpacity={shownTextStyle.bgOpacity}
          onSelectTextBgColor={(bgColor) => {
            textStyle.setBgColor(bgColor);
            textboxRef.current?.restyle({ bgColor });
          }}
          onSelectTextBgOpacity={(bgOpacity) => {
            textStyle.setBgOpacity(bgOpacity);
            textboxRef.current?.restyle({ bgOpacity });
          }}
          openOptions={optionsRequested && textActive}
          onOptionsOpened={onOptionsOpened}
        />
      )}
    </>
  );
};

export default HandwritingOverlay;
