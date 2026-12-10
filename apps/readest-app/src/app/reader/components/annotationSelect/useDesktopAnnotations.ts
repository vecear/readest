import { useEffect, useRef, type RefObject } from 'react';

import { useSidebarStore } from '@/store/sidebarStore';
import { eventDispatcher } from '@/utils/event';
import type { TextboxOverlayHandle } from '../textbox/TextboxOverlay';
import { closeToolOptions, isOverlayOpen, type ToolSwitch } from '../tools/activeTool';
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
    undo: () => void;
    redo: () => void;
    strokeSelectable?: boolean;
    strokeMovable?: boolean;
  };
  textboxRef: RefObject<TextboxOverlayHandle | null>;
  textAvailable: boolean;
  textActive: boolean;
  /** The book's tool switch: the keys turn tools on and off through it. */
  tools: ToolSwitch;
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
  tools,
  textSelected,
  saveDrawing,
}: DesktopAnnotationOptions) {
  const desktop = useDesktopPointer();
  const lastDomainRef = useRef<AnnotationDomain | null>(null);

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
    enterTextMode: () => tools.open('text'),
    // A tool's key again closes it; another tool's key switches to that one.
    toggleDrawing: () => tools.toggle('ink'),
    selectTool: (tool) => tools.pick(tool),
    toggleEraser: () => tools.pick('eraser'),
    saveDrawing,
    closeTools: () => tools.close(),
    overlayOpen: () => isOverlayOpen(),
    closeToolOptions: () => closeToolOptions(),
  });

  return { desktop, ink };
}
