import { useCallback, useEffect, useRef, type RefObject } from 'react';

import type { InkTool } from '@/services/handwriting/model';
import { useSidebarStore } from '@/store/sidebarStore';
import { eventDispatcher } from '@/utils/event';
import type { TextboxOverlayHandle } from '../textbox/TextboxOverlay';
import type { AnnotationDomain } from './annotationKeys';
import { useDesktopPointer } from './platform';
import { useAnnotationShortcuts } from './useAnnotationShortcuts';
import { useInkSelection, type InkStrokeEditor } from './useInkSelection';

interface DesktopAnnotationOptions {
  bookKey: string;
  /** What of useHandwriting this needs. */
  hw: InkStrokeEditor & {
    visible: boolean;
    enabled: boolean;
    setEnabled: (on: boolean) => void;
    erasing: boolean;
    setErasing: (on: boolean) => void;
    selectTool: (tool: InkTool) => void;
    undo: () => void;
    redo: () => void;
    strokeSelectable?: boolean;
    strokeMovable?: boolean;
  };
  textboxRef: RefObject<TextboxOverlayHandle | null>;
  textAvailable: boolean;
  textActive: boolean;
  setTextMode: (on: boolean) => void;
  /** A text box is selected or open. */
  textSelected: boolean;
  saveDrawing: () => boolean;
}

/**
 * Desktop-only annotation editing in one book: picking a stroke with the
 * mouse in normal reading, and the keyboard shortcuts for drawing and text
 * boxes. Phones and tablets get none of it and keep tap-to-open.
 */
export function useDesktopAnnotations({
  bookKey,
  hw,
  textboxRef,
  textAvailable,
  textActive,
  setTextMode,
  textSelected,
  saveDrawing,
}: DesktopAnnotationOptions) {
  const desktop = useDesktopPointer();
  const lastDomainRef = useRef<AnnotationDomain | null>(null);
  // The eraser asked for by key as the tools open, which reset it to the pen.
  const pendingEraseRef = useRef(false);

  const ink = useInkSelection({
    bookKey,
    active: desktop && !hw.enabled && hw.strokeSelectable !== false,
    movable: !!hw.strokeMovable,
    ink: hw,
    onSelect: () => {
      lastDomainRef.current = 'ink';
      textboxRef.current?.clearSelection();
    },
  });

  useEffect(() => {
    if (textSelected) lastDomainRef.current = 'text';
  }, [textSelected]);
  useEffect(() => {
    if (hw.enabled) lastDomainRef.current = textActive ? 'text' : 'ink';
  }, [hw.enabled, textActive]);

  const openTools = (eraser: boolean) => {
    if (hw.enabled) {
      hw.setErasing(eraser);
      return;
    }
    pendingEraseRef.current = eraser;
    hw.setEnabled(true);
  };

  useAnnotationShortcuts(bookKey, {
    enabled: () => desktop && hw.visible && useSidebarStore.getState().sideBarBookKey === bookKey,
    textAvailable: () => textAvailable,
    drawing: () => hw.enabled,
    textMode: () => textActive,
    lastDomain: () => lastDomainRef.current,
    text: () => textboxRef.current,
    ink: {
      deleteSelected: ink.deleteSelected,
      nudge: ink.nudge,
      clearSelection: ink.clearSelection,
      undo: hw.undo,
      redo: hw.redo,
    },
    toggleTextMode: () => eventDispatcher.dispatch('handwriting', { action: 'text', bookKey }),
    enterTextMode: () => {
      setTextMode(true);
      openTools(false);
    },
    toggleDrawing: () => hw.setEnabled(!hw.enabled),
    selectTool: (tool) => {
      setTextMode(false);
      hw.selectTool(tool);
      openTools(false);
    },
    toggleEraser: () => {
      setTextMode(false);
      openTools(hw.enabled ? !hw.erasing : true);
    },
    saveDrawing,
    closeTools: () => hw.setEnabled(false),
  });

  /** The eraser state a session opened by key starts with (the pen otherwise). */
  const takePendingErase = useCallback(() => {
    const erase = pendingEraseRef.current;
    pendingEraseRef.current = false;
    return erase;
  }, []);

  return { desktop, ink, takePendingErase };
}
