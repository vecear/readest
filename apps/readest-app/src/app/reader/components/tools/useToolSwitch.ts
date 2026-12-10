import { useCallback, useEffect, useMemo, useRef } from 'react';

import type { InkTool } from '@/services/handwriting/model';
import envConfig from '@/services/environment';
import { useReaderStore } from '@/store/readerStore';
import { saveViewSettings } from '@/helpers/settings';
import { createToolSwitch, exclusionStep, type InkPick, type ToolState } from './activeTool';

interface ToolSwitchOptions {
  bookKey: string;
  /** What of useHandwriting this drives. */
  hw: {
    enabled: boolean;
    setEnabled: (on: boolean) => void;
    erasing: boolean;
    setErasing: (on: boolean) => void;
    tool: InkTool;
    selectTool: (tool: InkTool) => void;
  };
  textActive: boolean;
  setTextMode: (on: boolean) => void;
  /** Finishes the drawing as one annotation and writes it out. */
  saveDrawing: () => boolean;
}

/**
 * The one tool switch of a book: the header buttons, the drawing dock and the
 * keyboard all go through it, so at most one annotation tool is on. The
 * reader's own quick action is set elsewhere too (its header menu, settings);
 * whichever of it and the drawing dock was turned on last stays.
 */
export function useToolSwitch({
  bookKey,
  hw,
  textActive,
  setTextMode,
  saveDrawing,
}: ToolSwitchOptions) {
  const quickAction =
    useReaderStore((state) => {
      const settings = state.viewStates?.[bookKey]?.viewSettings;
      return !!settings?.enableAnnotationQuickActions && !!settings.annotationQuickAction;
    }) === true;
  // The eraser asked for as the dock opens, which starts each session on the pen.
  const pendingEraseRef = useRef(false);

  // The env config is the app's one instance, as EnvProvider hands it out.
  const clearQuickAction = useCallback(() => {
    void saveViewSettings(envConfig, bookKey, 'annotationQuickAction', null, false, true);
  }, [bookKey]);

  const closeDrawing = useCallback(() => {
    saveDrawing();
    hw.setEnabled(false);
  }, [saveDrawing, hw]);

  const live = useRef<ToolState>({
    drawing: false,
    textMode: false,
    quickAction: false,
    ink: 'pen',
  });
  live.current = {
    drawing: hw.enabled,
    textMode: textActive,
    quickAction,
    ink: hw.erasing ? 'eraser' : hw.tool,
  };
  const actions = useRef({ hw, setTextMode, closeDrawing, clearQuickAction });
  actions.current = { hw, setTextMode, closeDrawing, clearQuickAction };

  const tools = useMemo(
    () =>
      createToolSwitch(() => live.current, {
        openDrawing: (erase) => {
          pendingEraseRef.current = erase;
          actions.current.hw.setEnabled(true);
        },
        closeDrawing: () => actions.current.closeDrawing(),
        setTextMode: (on) => actions.current.setTextMode(on),
        selectInkTool: (tool) => actions.current.hw.selectTool(tool),
        setErasing: (on) => actions.current.hw.setErasing(on),
        clearQuickAction: () => actions.current.clearQuickAction(),
      }),
    [],
  );

  // The quick action turned on from its own menu or the settings closes the
  // dock; the dock opened some other way (a tap on ink) turns it off.
  const prevRef = useRef<{ drawing: boolean; quickAction: boolean } | null>(null);
  useEffect(() => {
    const next = { drawing: hw.enabled, quickAction };
    const step = exclusionStep(prevRef.current, next);
    prevRef.current = next;
    if (step === 'closeDrawing') actions.current.closeDrawing();
    if (step === 'clearQuickAction') actions.current.clearQuickAction();
  }, [hw.enabled, quickAction]);

  /** The eraser state a session opened by the eraser key starts with (the pen otherwise). */
  const takePendingErase = useCallback(() => {
    const erase = pendingEraseRef.current;
    pendingEraseRef.current = false;
    return erase;
  }, []);

  return useMemo(() => ({ ...tools, takePendingErase }), [tools, takePendingErase]);
}

export type BookToolSwitch = ReturnType<typeof useToolSwitch>;
export type { InkPick };
